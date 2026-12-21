import { useCallback, useEffect, useRef, useState } from 'react';

export type GyroPermissionState = 'idle' | 'granted' | 'denied' | 'unsupported';

type DeviceOrientationConstructorIOS = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>;
};

export interface GyroOffset {
  /** Clamped normalized horizontal yaw offset in [-1, 1] (maps to +-12 deg in scene) */
  x: number;
  /** Clamped normalized vertical pitch offset in [-1, 1] (maps to +-8 deg in scene) */
  y: number;
}

const DEFAULT_NEUTRAL_BETA = 45; // Comfortable ~45 deg phone hold angle
const MAX_GAMMA_RANGE = 28; // Degrees of roll mapped to full +-12 deg yaw offset
const MAX_BETA_RANGE = 24; // Degrees of tilt mapped to full +-8 deg pitch offset
const LOW_PASS_ALPHA = 0.14;

/**
 * Mobile DeviceOrientation gyroscope parallax hook.
 * - Zero per-frame React state updates: writes smoothed values into `offsetRef`.
 * - Strictly invokes iOS 13+ `DeviceOrientationEvent.requestPermission()` only inside user `toggle()`.
 * - Auto-enables on non-gated mobile browsers when supported (unless reduced motion is preferred).
 * - Calibrates neutral holding angle when enabled (defaults to comfortable ~45 deg pitch).
 */
export function useGyroscope() {
  const offsetRef = useRef<GyroOffset>({ x: 0, y: 0 });
  const baselineRef = useRef<{ beta: number; gamma: number } | null>(null);
  const smoothedRef = useRef<GyroOffset>({ x: 0, y: 0 });
  const enabledRef = useRef(false);

  const [supported, setSupported] = useState(false);
  const [requiresPermission, setRequiresPermission] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [permissionState, setPermissionState] = useState<GyroPermissionState>('idle');

  useEffect(() => {
    enabledRef.current = enabled;
    if (!enabled) {
      baselineRef.current = null;
      smoothedRef.current = { x: 0, y: 0 };
      offsetRef.current.x = 0;
      offsetRef.current.y = 0;
    }
  }, [enabled]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hasAPI = typeof window.DeviceOrientationEvent !== 'undefined';
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const isTouchOrMobile =
      window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 768;

    if (!hasAPI) {
      setSupported(false);
      setPermissionState('unsupported');
      return;
    }

    const ctor = window.DeviceOrientationEvent as DeviceOrientationConstructorIOS;
    const needsPrompt = typeof ctor.requestPermission === 'function';
    setSupported(true);
    setRequiresPermission(needsPrompt);

    // Auto-enable on Android / non-gated mobile browsers when motion is allowed
    if (!needsPrompt && isTouchOrMobile && !reducedMotion) {
      setPermissionState('granted');
      setEnabled(true);
    }
  }, []);

  useEffect(() => {
    if (!enabled || !supported) return;

    const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');

    const onOrientation = (e: DeviceOrientationEvent) => {
      if (!enabledRef.current || reducedMotionQuery?.matches) {
        offsetRef.current.x = 0;
        offsetRef.current.y = 0;
        return;
      }

      const beta = typeof e.beta === 'number' && Number.isFinite(e.beta) ? e.beta : null;
      const gamma = typeof e.gamma === 'number' && Number.isFinite(e.gamma) ? e.gamma : null;
      if (beta === null || gamma === null) return;

      // Ignore flat all-zero desktop stub events
      if (beta === 0 && gamma === 0 && (e.alpha === null || e.alpha === 0)) return;

      // Calibrate baseline on first real reading so holding at ~45 deg centers camera cleanly
      if (!baselineRef.current) {
        baselineRef.current = {
          beta: beta > 15 && beta < 85 ? beta : DEFAULT_NEUTRAL_BETA,
          gamma: Math.abs(gamma) < 35 ? gamma : 0,
        };
      }

      const relGamma = gamma - baselineRef.current.gamma;
      const relBeta = beta - baselineRef.current.beta;

      const normX = Math.max(-1, Math.min(1, relGamma / MAX_GAMMA_RANGE));
      const normY = Math.max(-1, Math.min(1, -relBeta / MAX_BETA_RANGE));

      smoothedRef.current.x += (normX - smoothedRef.current.x) * LOW_PASS_ALPHA;
      smoothedRef.current.y += (normY - smoothedRef.current.y) * LOW_PASS_ALPHA;

      offsetRef.current.x = smoothedRef.current.x;
      offsetRef.current.y = smoothedRef.current.y;
    };

    window.addEventListener('deviceorientation', onOrientation, { passive: true });
    return () => {
      window.removeEventListener('deviceorientation', onOrientation);
    };
  }, [enabled, supported]);

  const resetCalibration = useCallback(() => {
    baselineRef.current = null;
    smoothedRef.current = { x: 0, y: 0 };
    offsetRef.current.x = 0;
    offsetRef.current.y = 0;
  }, []);

  const toggle = useCallback(async () => {
    if (!supported) {
      setPermissionState('unsupported');
      return;
    }

    if (enabledRef.current) {
      setEnabled(false);
      return;
    }

    const ctor = (window.DeviceOrientationEvent as DeviceOrientationConstructorIOS | undefined);
    if (ctor && typeof ctor.requestPermission === 'function') {
      try {
        // Must execute directly within user tap gesture for iOS 13+
        const res = await ctor.requestPermission();
        if (res === 'granted') {
          setPermissionState('granted');
          baselineRef.current = null;
          setEnabled(true);
        } else {
          setPermissionState('denied');
          setEnabled(false);
        }
      } catch {
        setPermissionState('denied');
        setEnabled(false);
      }
      return;
    }

    setPermissionState('granted');
    baselineRef.current = null;
    setEnabled(true);
  }, [supported]);

  return {
    supported,
    requiresPermission,
    enabled,
    permissionState,
    offsetRef,
    toggle,
    resetCalibration,
  };
}
