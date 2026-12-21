import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { DETAILED_CHAMBERS } from '../data/portfolioSections';
import { RESUME_DATA } from '../data/resume';
import {
  buildDriftChamber,
  buildIrisChamber,
  buildPedestalChamber,
  buildResearchChamber,
  buildSummitChamber,
  buildVolcanicHorizonTerrain,
  createRng,
  PedestalMode,
} from './detailedChambers';
import {
  buildProjectStageChamber,
  CORRIDOR_BOUNDS,
  CORRIDOR_EYE_Y,
  CORRIDOR_MEZZANINE_Y,
  CORRIDOR_RACK_SPACING,
} from './projectShowcaseChamber';
import {
  createBasaltPBRTextures,
  createBinaryBlockchainBlockTextures,
  createNeutralGlowTexture,
  createPedestalCircuitTexture,
  createPureCyanGlowTexture,
} from './proceduralTextures';

interface ObsidianCyanSceneProps {
  scrollProgress: number;
  pedestalMode: PedestalMode;
  cameraResetNonce: number;
  activeProjectIdx: number;
  activeArticleIdx: number;
  skillPulseNonce?: number;
  activeExperienceRole?: number | null;
  copyRippleNonce?: number;
  envelopeLaunchNonce?: number;
  mobileLookMode?: boolean;
  liteMode?: boolean;
  gyroOffsetRef?: React.MutableRefObject<{ x: number; y: number }>;
  onSelectArticle?: (idx: number) => void;
  onOpenArticle?: (idx: number) => void;
  onSelectProject?: (idx: number) => void;
  onLoadProgress?: (progress: number, stageIndex: number) => void;
  onTelemetryUpdate?: (
    chamberIdx: number,
    warpFlash: number,
    teleportFlash: number,
    isOrbiting: boolean,
    blackoutFlash?: number
  ) => void;
}

// Pre-allocated scratch math helpers (Zero GC inside render loop)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _coreWorld = new THREE.Vector3(0, -24, -12);
const _summitCenter = new THREE.Vector3(0, 1.75, 0);
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _lookDir = new THREE.Vector3();
const _lookEuler = new THREE.Euler(0, 0, 0, 'YXZ');

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getResponsiveFov(aspect: number): number {
  if (aspect < 1) {
    return THREE.MathUtils.clamp(50 / Math.pow(Math.max(aspect, 0.35), 0.45), 50, 74);
  }
  return 48;
}

type ChamberStage = 'summit' | 'iris' | 'projects' | 'research' | 'pedestal';

function sampleDetailedFlight(
  progress: number,
  rideCurve: THREE.CatmullRomCurve3,
  lastNeuronWorld: THREE.Vector3,
  coreWorld: THREE.Vector3,
  isMobileLayout: boolean,
  outPos: THREE.Vector3,
  outTarget: THREE.Vector3
): {
  chamberIdx: number;
  chamberStage: ChamberStage;
  warpIntensity: number;
  teleportFlash: number;
  blackoutFlash: number;
  portalFlyProgress: number;
  researchDiveProgress: number;
  researchEnterProgress: number;
  summitExplodeProgress: number;
  neuralRevealProgress: number;
  neuralPauseFactor: number;
  enterNeuronProgress: number;
  horizontalWarp: boolean;
  nearPlane: number;
  farPlane: number;
  frontWallFade: number;
} {
  const p = THREE.MathUtils.clamp(progress, 0, 1);

  let chamberIdx = 0;
  let minDiff = Infinity;
  for (let i = 0; i < DETAILED_CHAMBERS.length; i++) {
    const d = Math.abs(p - DETAILED_CHAMBERS[i].scrollAt);
    if (d < minDiff) {
      minDiff = d;
      chamberIdx = i;
    }
  }

  let warpIntensity = 0;
  let portalFlyProgress = 0;
  let researchDiveProgress = 0;
  const inReturnSky = p >= 0.97;
  const summitExplodeProgress = inReturnSky ? 0 : THREE.MathUtils.smoothstep(p, 0.0, 0.095);
  const frontWallFade = inReturnSky ? 0 : THREE.MathUtils.smoothstep(p, 0.02, 0.095);
  const neuralRevealProgress = inReturnSky ? 0 : THREE.MathUtils.smoothstep(p, 0.02, 0.092);

  // Smoothly pause neural simulation while About Me card is displayed [0.140 .. 0.215]
  const pauseIn = THREE.MathUtils.smoothstep(p, 0.14, 0.165);
  const pauseOut = THREE.MathUtils.smoothstep(p, 0.195, 0.218);
  const neuralPauseFactor = pauseIn * (1 - pauseOut);

  // T2->T3: Soft radial cyan glow drift from central neural node onto elevated black hole accretion disk (center 0.300)
  let neuronTeleportFlash = 0;
  if (p >= 0.272 && p <= 0.332) {
    neuronTeleportFlash =
      (p < 0.3
        ? THREE.MathUtils.smoothstep(p, 0.272, 0.3)
        : 1 - THREE.MathUtils.smoothstep(p, 0.3, 0.332)) * 0.68;
  }

  // T3->T4: Pure BLACK event-horizon dive with brief complete-black beat (0.486..0.508), then smooth fade-up into CH.04
  let blackoutFlash = 0;
  if (p >= 0.454 && p <= 0.548) {
    if (p < 0.486) {
      blackoutFlash = Math.pow(THREE.MathUtils.smoothstep(p, 0.454, 0.486), 1.15);
    } else if (p <= 0.508) {
      blackoutFlash = 1.0;
    } else {
      blackoutFlash = 1 - THREE.MathUtils.smoothstep(p, 0.508, 0.548);
    }
  }

  // T4->T5: Calm dark-teal warp crossfade curving downward from CH.04 corridor into CH.05 wave floor (center 0.675)
  let researchSubatomicFlash = 0;
  if (p >= 0.652 && p <= 0.698) {
    researchSubatomicFlash =
      p < 0.675
        ? THREE.MathUtils.smoothstep(p, 0.652, 0.675) * 0.54
        : (1 - THREE.MathUtils.smoothstep(p, 0.675, 0.698)) * 0.54;
  }

  // T5->T6: Smooth glowing floor-portal crossfade linking CH.05 center floor -> CH.06 center floor (center 0.845)
  let researchTeleportFlash = 0;
  if (p >= 0.82 && p <= 0.876) {
    researchTeleportFlash =
      p < 0.845
        ? THREE.MathUtils.smoothstep(p, 0.82, 0.845) * 0.78
        : (1 - THREE.MathUtils.smoothstep(p, 0.845, 0.876)) * 0.78;
  }

  // Soft eclipse crossfade 4: CH.06 Overhead Halo -> Stage 1 Sky Return (center 0.970)
  let skyTeleportFlash = 0;
  if (p >= 0.954 && p <= 0.986) {
    skyTeleportFlash =
      (p < 0.97
        ? THREE.MathUtils.smoothstep(p, 0.954, 0.97)
        : 1 - THREE.MathUtils.smoothstep(p, 0.97, 0.986)) * 0.42;
  }

  // Segment 1: CH.01 Genesis Blocks (0.00) -> Explode & enter inside Chosen Block (0.095)
  if (p <= 0.095) {
    const u = p / 0.095;
    const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;

    if (isMobileLayout) {
      _vA.set(-15.2, 2.75, 12.6);
      _vB.set(0.0, 1.74, 1.28);
      _vC.set(0.0, 0.92, 0.0);
      _vD.set(0.0, 1.26, 0.0);
    } else {
      _vA.set(...DETAILED_CHAMBERS[0].camPos);
      _vB.set(...DETAILED_CHAMBERS[1].camPos);
      _vC.set(...DETAILED_CHAMBERS[0].camTarget);
      _vD.set(...DETAILED_CHAMBERS[1].camTarget);
    }
    outPos.lerpVectors(_vA, _vB, eased);
    outTarget.lerpVectors(_vC, _vD, eased);

    warpIntensity = Math.sin(THREE.MathUtils.clamp((u - 0.14) / 0.48, 0, 1) * Math.PI) * 0.36;
    const microBlend = THREE.MathUtils.smoothstep(u, 0.55, 0.95);
    return {
      chamberIdx: 0,
      chamberStage: 'summit',
      warpIntensity,
      teleportFlash: 0,
      blackoutFlash: 0,
      portalFlyProgress: 0,
      researchDiveProgress: 0,
      researchEnterProgress: 1,
      summitExplodeProgress,
      neuralRevealProgress,
      neuralPauseFactor: 0,
      enterNeuronProgress: 0,
      horizontalWarp: true,
      nearPlane: THREE.MathUtils.lerp(0.1, 0.004, microBlend),
      farPlane: THREE.MathUtils.lerp(180, 42, microBlend),
      frontWallFade,
    };
  }

  // Segment 2A: Unobstructed Live Neural Network Viewing Hold (0.095 -> 0.140)
  if (p <= 0.14) {
    const u = (p - 0.095) / 0.045;
    const eased = u * u * (3 - 2 * u);
    if (isMobileLayout) {
      _vA.set(0.0, 1.74, 1.28);
      _vB.set(0.0, 1.72, 1.18);
      _vC.set(0.0, 1.26, 0.0);
      _vD.set(0.0, 1.24, 0.0);
      outPos.lerpVectors(_vA, _vB, eased);
      outTarget.lerpVectors(_vC, _vD, eased);
    } else {
      _vA.set(...DETAILED_CHAMBERS[1].camPos);
      _vB.set(0, 1.76, 0.45);
      outPos.lerpVectors(_vA, _vB, eased);
      outTarget.set(0, 1.75, 0);
    }

    return {
      chamberIdx: 1,
      chamberStage: 'summit',
      warpIntensity: 0,
      teleportFlash: 0,
      blackoutFlash: 0,
      portalFlyProgress: 0,
      researchDiveProgress: 0,
      researchEnterProgress: 1,
      summitExplodeProgress: 1,
      neuralRevealProgress: 1,
      neuralPauseFactor,
      enterNeuronProgress: 0,
      horizontalWarp: true,
      nearPlane: 0.004,
      farPlane: 42,
      frontWallFade: 1,
    };
  }

  // Segment 2B: Sweep into About Me framing + card hold (0.140 -> 0.215)
  if (p <= 0.215) {
    const u = (p - 0.14) / 0.075;
    const orbitIn = THREE.MathUtils.smoothstep(u, 0.0, 0.24);
    if (isMobileLayout) {
      _vA.set(0.0, 1.72, 1.18);
      _vB.set(0.0, 1.7, 1.14);
      _vC.set(0.0, 1.24, 0.0);
      _vD.set(0.0, 1.2, 0.0);
    } else {
      _vA.set(0, 1.76, 0.45);
      _vB.set(-0.19, 1.8, 0.3);
      _vC.set(0, 1.75, 0);
      _vD.set(0.14, 1.74, 0.04);
    }
    outPos.lerpVectors(_vA, _vB, orbitIn);
    outTarget.lerpVectors(_vC, _vD, orbitIn);

    return {
      chamberIdx: 1,
      chamberStage: 'summit',
      warpIntensity: 0,
      teleportFlash: 0,
      blackoutFlash: 0,
      portalFlyProgress: 0,
      researchDiveProgress: 0,
      researchEnterProgress: 1,
      summitExplodeProgress: 1,
      neuralRevealProgress: 1,
      neuralPauseFactor,
      enterNeuronProgress: 0,
      horizontalWarp: true,
      nearPlane: 0.004,
      farPlane: 40,
      frontWallFade: 1,
    };
  }

  // Segment 2C: Neural Spline Ride inside Chosen Block -> Neuron Portal (0.215 -> 0.300)
  if (p < 0.3) {
    const u = THREE.MathUtils.clamp((p - 0.215) / (0.3 - 0.215), 0, 1);
    const rideT = u * u * (3 - 2 * u);
    const clampedT = THREE.MathUtils.clamp(rideT, 0, 1);
    rideCurve.getPointAt(clampedT, outPos);

    if (isMobileLayout && u < 0.32) {
      const mobileEntryBlend = THREE.MathUtils.smoothstep(u, 0.0, 0.32);
      _vA.set(0.0, 1.7, 1.14);
      outPos.lerpVectors(_vA, outPos, mobileEntryBlend);
    }

    if (clampedT < 0.88) {
      rideCurve.getPointAt(Math.min(1, clampedT + 0.08), _vD);
    } else {
      const endBlend = (clampedT - 0.88) / 0.12;
      rideCurve.getPointAt(1.0, _vC);
      _vA.copy(lastNeuronWorld).add(_vB.set(0.045, 0, 0));
      _vD.lerpVectors(_vC, _vA, endBlend);
    }

    const lookPan = THREE.MathUtils.smoothstep(u, 0.0, 0.26);
    if (isMobileLayout) {
      _vC.set(0.0, 1.2, 0.0);
    } else {
      _vC.set(0.14, 1.74, 0.04);
    }
    outTarget.lerpVectors(_vC, _vD, lookPan);

    const nearEase = THREE.MathUtils.smoothstep(u, 0.05, 0.35);
    return {
      chamberIdx: 1,
      chamberStage: 'summit',
      warpIntensity: 0,
      teleportFlash: neuronTeleportFlash,
      blackoutFlash: 0,
      portalFlyProgress: 0,
      researchDiveProgress: 0,
      researchEnterProgress: 1,
      summitExplodeProgress: 1,
      neuralRevealProgress: 1,
      neuralPauseFactor: 0,
      enterNeuronProgress: u,
      horizontalWarp: true,
      nearPlane: THREE.MathUtils.lerp(0.04, 0.025, nearEase),
      farPlane: THREE.MathUtils.lerp(40, 20, nearEase),
      frontWallFade: 1,
    };
  }

  // Segment 3A: Emerge & glide smoothly onto elevated CH.03 Iris Reactor (0.300 -> 0.375)
  if (p <= DETAILED_CHAMBERS[2].scrollAt) {
    const u = (p - 0.3) / (DETAILED_CHAMBERS[2].scrollAt - 0.3);
    const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    if (isMobileLayout) {
      _vA.set(0.0, -16.8, 8.8);
      _vB.set(0.0, -17.3, 7.6);
      _vC.set(0.0, -25.2, -12.0);
      _vD.set(0.0, -27.2, -12.0);
    } else {
      _vA.set(-4.5, -16.8, 2.2);
      _vB.set(...DETAILED_CHAMBERS[2].camPos);
      _vC.set(-3.9, -24.0, -12.0);
      _vD.set(...DETAILED_CHAMBERS[2].camTarget);
    }
    outPos.lerpVectors(_vA, _vB, eased);
    outTarget.lerpVectors(_vC, _vD, eased);

    return {
      chamberIdx: 2,
      chamberStage: 'iris',
      warpIntensity: 0,
      teleportFlash: neuronTeleportFlash,
      blackoutFlash: 0,
      portalFlyProgress: 0,
      researchDiveProgress: 0,
      researchEnterProgress: 1,
      summitExplodeProgress: 1,
      neuralRevealProgress: 0,
      neuralPauseFactor: 0,
      enterNeuronProgress: 1,
      horizontalWarp: false,
      nearPlane: 0.1,
      farPlane: 180,
      frontWallFade: 1,
    };
  }

  // Segment 3B: Hold elevated cinematic CH.03 viewpoint while Experience card displays (0.375 -> 0.435)
  if (p < 0.435) {
    const t = (p - 0.375) / (0.435 - 0.375);
    const eased = t * t * (3 - 2 * t);
    portalFlyProgress = eased * 0.08;

    if (isMobileLayout) {
      _vA.set(0.0, -17.3, 7.6);
      _vB.set(0.0, -17.6, 7.0);
      _vC.set(0.0, -27.2, -12.0);
      _vD.set(0.0, -26.9, -12.0);
    } else {
      _vA.set(...DETAILED_CHAMBERS[2].camPos);
      _vB.set(-4.15, -19.1, -0.35);
      _vC.set(...DETAILED_CHAMBERS[2].camTarget);
      _vD.set(-3.8, -24.0, -12.0);
    }
    outPos.lerpVectors(_vA, _vB, eased);
    outTarget.lerpVectors(_vC, _vD, eased);

    return {
      chamberIdx: 2,
      chamberStage: 'iris',
      warpIntensity: 0,
      teleportFlash: 0,
      blackoutFlash,
      portalFlyProgress,
      researchDiveProgress: 0,
      researchEnterProgress: 1,
      summitExplodeProgress: 1,
      neuralRevealProgress: 0,
      neuralPauseFactor: 0,
      enterNeuronProgress: 1,
      horizontalWarp: false,
      nearPlane: 0.1,
      farPlane: 180,
      frontWallFade: 1,
    };
  }

  // Segment 3C: Deliberate orbit-then-dive straight into the pure black event horizon (0.435 -> 0.500)
  if (p < 0.5) {
    const t = (p - 0.435) / (0.5 - 0.435);
    const eased = t * t * (3 - 2 * t);
    portalFlyProgress = 0.08 + eased * 0.92;

    if (isMobileLayout) {
      _vA.set(0.0, -17.6, 7.0);
      _vC.set(0.0, -26.9, -12.0);
    } else {
      _vA.set(-4.15, -19.1, -0.35);
      _vC.set(-3.8, -24.0, -12.0);
    }

    const startDx = _vA.x - coreWorld.x;
    const startDz = _vA.z - coreWorld.z;
    const startRadius = Math.hypot(startDx, startDz);
    const startAngle = Math.atan2(startDx, startDz);
    const startDy = _vA.y - coreWorld.y;

    // Gentle orbital curve then deliberate plunge straight into the dark singularity center
    const orbitAngle = startAngle + THREE.MathUtils.smoothstep(t, 0.0, 0.72) * Math.PI * 0.85;
    const radius = THREE.MathUtils.lerp(startRadius, 0.15, Math.pow(eased, 1.35));
    const curDy = THREE.MathUtils.lerp(startDy, 0.0, Math.pow(eased, 1.25));

    outPos.set(
      coreWorld.x + Math.sin(orbitAngle) * radius,
      coreWorld.y + curDy,
      coreWorld.z + Math.cos(orbitAngle) * radius
    );

    const lookBlend = THREE.MathUtils.smoothstep(t, 0.0, 0.35);
    outTarget.lerpVectors(_vC, coreWorld, lookBlend);

    return {
      chamberIdx: 2,
      chamberStage: 'iris',
      warpIntensity: 0,
      teleportFlash: 0,
      blackoutFlash,
      portalFlyProgress,
      researchDiveProgress: 0,
      researchEnterProgress: 1,
      summitExplodeProgress: 1,
      neuralRevealProgress: 0,
      neuralPauseFactor: 0,
      enterNeuronProgress: 1,
      horizontalWarp: false,
      nearPlane: 0.05,
      farPlane: 180,
      frontWallFade: 1,
    };
  }

  // Segment 4A: High-to-low first-person mezzanine descent into CH.04 GPU Server Hall (0.500 -> 0.565)
  if (p <= DETAILED_CHAMBERS[3].scrollAt) {
    const u = THREE.MathUtils.clamp((p - 0.5) / (DETAILED_CHAMBERS[3].scrollAt - 0.5), 0, 1);
    const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    const eyeY = -48 + CORRIDOR_EYE_Y;
    const mezzY = -48 + CORRIDOR_MEZZANINE_Y;
    if (isMobileLayout) {
      _vA.set(0.0, mezzY, 5.2);
      _vB.set(1.05, eyeY + 0.15, 2.35);
      _vC.set(0.0, mezzY + Math.sin(-0.32) * 12.0, 5.2 - Math.cos(-0.32) * 12.0);
      _vD.set(-0.95, eyeY - 0.72, -8.5);
    } else {
      _vA.set(0.15, mezzY, 4.8);
      _vB.set(1.85, eyeY, 0.25);
      _vC.set(0.15, mezzY + Math.sin(-0.32) * 12.0, 4.8 - Math.cos(-0.32) * 12.0);
      _vD.set(-0.85, eyeY, -11.5);
    }
    outPos.lerpVectors(_vA, _vB, eased);
    outTarget.lerpVectors(_vC, _vD, eased);

    return {
      chamberIdx: 3,
      chamberStage: 'projects',
      warpIntensity: 0,
      teleportFlash: 0,
      blackoutFlash,
      portalFlyProgress: 1,
      researchDiveProgress: 0,
      researchEnterProgress: 1,
      summitExplodeProgress: 1,
      neuralRevealProgress: 0,
      neuralPauseFactor: 0,
      enterNeuronProgress: 1,
      horizontalWarp: false,
      nearPlane: 0.1,
      farPlane: 180,
      frontWallFade: 1,
    };
  }

  // Segment 4B: Hold CH.04 Server Hall at eye level (1.75m above floor, level pitch 0.0) strictly inside corridor bounds (0.565 -> 0.625)
  if (p < 0.625) {
    const t = (p - 0.565) / (0.625 - 0.565);
    const eased = t * t * (3 - 2 * t);
    const stageSlide = eased * 0.08;
    const eyeY = -48 + CORRIDOR_EYE_Y;

    if (isMobileLayout) {
      _vA.set(1.05, eyeY + 0.15, 2.35);
      _vB.set(0.98, eyeY + 0.12, 1.9);
      _vC.set(-0.95, eyeY - 0.72, -8.5);
      _vD.set(-0.95, eyeY - 0.72, -9.1);
    } else {
      _vA.set(1.85, eyeY, 0.25);
      _vB.set(1.78, eyeY, -0.25);
      _vC.set(-0.85, eyeY, -11.5);
      _vD.set(-0.82, eyeY, -12.0);
    }
    outPos.lerpVectors(_vA, _vB, eased);
    outTarget.lerpVectors(_vC, _vD, eased);

    return {
      chamberIdx: 3,
      chamberStage: 'projects',
      warpIntensity: 0,
      teleportFlash: 0,
      blackoutFlash: 0,
      portalFlyProgress: 1,
      researchDiveProgress: stageSlide,
      researchEnterProgress: 1,
      summitExplodeProgress: 1,
      neuralRevealProgress: 0,
      neuralPauseFactor: 0,
      enterNeuronProgress: 1,
      horizontalWarp: false,
      nearPlane: 0.1,
      farPlane: 180,
      frontWallFade: 1,
    };
  }

  // Segment 4C: Glide down the enclosed GPU Server Hall strictly inside back wall into CH.05 (0.625 -> 0.675)
  if (p < 0.675) {
    const t = (p - 0.625) / (0.675 - 0.625);
    const eased = t * t * t;
    const eyeY = -48 + CORRIDOR_EYE_Y;

    _vA.set(1.78, eyeY, -0.25);
    _vB.set(0.0, eyeY - 0.15, -36.5);
    outPos.lerpVectors(_vA, _vB, eased);

    _vC.set(-0.82, eyeY, -12.0);
    _vD.set(0.0, eyeY - 0.18, -40.5);
    outTarget.lerpVectors(_vC, _vD, THREE.MathUtils.smoothstep(t, 0.0, 0.72));

    return {
      chamberIdx: 3,
      chamberStage: 'projects',
      warpIntensity: Math.sin(t * Math.PI) * 0.38,
      teleportFlash: researchSubatomicFlash,
      blackoutFlash: 0,
      portalFlyProgress: 1,
      researchDiveProgress: 0.08 + eased * 0.92,
      researchEnterProgress: 0,
      summitExplodeProgress: 1,
      neuralRevealProgress: 0,
      neuralPauseFactor: 0,
      enterNeuronProgress: 1,
      horizontalWarp: true,
      nearPlane: 0.08,
      farPlane: 180,
      frontWallFade: 1,
    };
  }

  // Segment 5A: Subatomic Z-axis rush straight into the centered Quantum Knowledge atom field (NO top-down drop) (0.675 -> 0.735)
  if (p <= DETAILED_CHAMBERS[4].scrollAt) {
    const u = (p - 0.675) / (DETAILED_CHAMBERS[4].scrollAt - 0.675);
    const eased = 1 - Math.pow(1 - u, 2.8);
    if (isMobileLayout) {
      _vA.set(0.0, -83.1, 10.6);
      _vB.set(0.0, -83.35, 6.2);
      _vC.set(0.0, -86.2, -12.0);
      _vD.set(0.0, -88.85, -12.0);
    } else {
      _vA.set(0.0, -85.2, 4.4);
      _vB.set(...DETAILED_CHAMBERS[4].camPos); // [0.0, -85.2, -3.1]
      _vC.set(0.0, -85.8, -12.0);
      _vD.set(...DETAILED_CHAMBERS[4].camTarget); // [0.0, -86.0, -12.0]
    }
    outPos.lerpVectors(_vA, _vB, eased);
    outTarget.lerpVectors(_vC, _vD, THREE.MathUtils.smoothstep(u, 0.08, 0.92));

    return {
      chamberIdx: 4,
      chamberStage: 'research',
      warpIntensity: Math.sin((1 - u) * Math.PI * 0.5) * 0.24,
      teleportFlash: researchSubatomicFlash,
      blackoutFlash: 0,
      portalFlyProgress: 1,
      researchDiveProgress: 0,
      researchEnterProgress: u,
      summitExplodeProgress: 1,
      neuralRevealProgress: 0,
      neuralPauseFactor: 0,
      enterNeuronProgress: 1,
      horizontalWarp: true,
      nearPlane: 0.06 + 0.04 * eased,
      farPlane: 180,
      frontWallFade: 1,
    };
  }

  // Segment 5B: Hold CH.05 Quantum Knowledge framed cleanly while interactive HUD shows (0.735 -> 0.790)
  if (p < 0.79) {
    const t = (p - 0.735) / (0.79 - 0.735);
    const eased = t * t * (3 - 2 * t);
    researchDiveProgress = eased * 0.08;

    if (isMobileLayout) {
      _vA.set(0.0, -83.35, 6.2);
      _vB.set(0.0, -83.4, 5.85);
      _vC.set(0.0, -88.85, -12.0);
      _vD.set(0.0, -88.75, -12.0);
    } else {
      _vA.set(...DETAILED_CHAMBERS[4].camPos);
      _vB.set(0.0, -85.25, -3.4);
      _vC.set(...DETAILED_CHAMBERS[4].camTarget);
      _vD.set(0.0, -86.0, -12.0);
    }
    outPos.lerpVectors(_vA, _vB, eased);
    outTarget.lerpVectors(_vC, _vD, eased);

    return {
      chamberIdx: 4,
      chamberStage: 'research',
      warpIntensity: 0,
      teleportFlash: 0,
      blackoutFlash: 0,
      portalFlyProgress: 1,
      researchDiveProgress,
      researchEnterProgress: 1,
      summitExplodeProgress: 1,
      neuralRevealProgress: 0,
      neuralPauseFactor: 0,
      enterNeuronProgress: 1,
      horizontalWarp: false,
      nearPlane: 0.1,
      farPlane: 180,
      frontWallFade: 1,
    };
  }

  // Segment 5C: Smooth plunge straight down into CH.05 center glowing floor portal (0.790 -> 0.845)
  if (p < 0.845) {
    const t = (p - 0.79) / (0.845 - 0.79);
    const eased = t * t * (3 - 2 * t);
    const inv = 1 - eased;
    researchDiveProgress = 0.08 + eased * 0.92;

    const portalX = isMobileLayout ? 0.0 : -0.35;
    const portalY = -88.21;
    const portalZ = -10.95;

    if (isMobileLayout) {
      _vA.set(0.0, -83.4, 5.85);
      _vMid.set(0.0, -84.1, -9.8);
      _vC.set(0.0, -88.75, -12.0);
    } else {
      _vA.set(0.0, -85.25, -3.4);
      _vMid.set(portalX, -85.3, -10.2);
      _vC.set(0.0, -86.0, -12.0);
    }
    _vB.set(portalX, portalY - 0.38, portalZ);
    outPos
      .set(0, 0, 0)
      .addScaledVector(_vA, inv * inv)
      .addScaledVector(_vMid, 2 * inv * eased)
      .addScaledVector(_vB, eased * eased);

    // Tilt smoothly down to look directly through the exact center of CH.05's concentric floor rings
    _vD.set(portalX, portalY - 3.6, portalZ - 0.02);
    outTarget.lerpVectors(_vC, _vD, THREE.MathUtils.smoothstep(t, 0.08, 0.88));

    return {
      chamberIdx: 4,
      chamberStage: 'research',
      warpIntensity: Math.sin(t * Math.PI) * 0.36,
      teleportFlash: researchTeleportFlash,
      blackoutFlash: 0,
      portalFlyProgress: 1,
      researchDiveProgress,
      researchEnterProgress: 1,
      summitExplodeProgress: 1,
      neuralRevealProgress: 0,
      neuralPauseFactor: 0,
      enterNeuronProgress: 1,
      horizontalWarp: false,
      nearPlane: 0.06,
      farPlane: 180,
      frontWallFade: 1,
    };
  }

  // Segment 6A: Rise smoothly UP OUT OF CH.06 center floor portal & arc into Contact hero view (0.845 -> 0.945)
  if (p <= 0.945) {
    const enterT = THREE.MathUtils.clamp((p - 0.845) / (0.902 - 0.845), 0, 1);
    const eased = enterT < 0.5 ? 4 * enterT * enterT * enterT : 1 - Math.pow(-2 * enterT + 2, 3) / 2;
    const inv = 1 - eased;

    const floorCenterX = 0.0;
    const floorCenterY = -115.67;
    const floorCenterZ = -12.0;

    _vA.set(floorCenterX, floorCenterY - 0.08, floorCenterZ);
    if (isMobileLayout) {
      _vMid.set(0.0, -110.2, -9.0);
      _vB.set(0.0, -108.6, 6.4);
      _vC.set(floorCenterX, floorCenterY + 3.4, floorCenterZ - 0.04);
      _vD.set(0.0, -117.6, -12.0);
    } else {
      _vMid.set(0.65, -110.8, -8.2);
      _vB.set(...DETAILED_CHAMBERS[5].camPos); // [3.05, -110.95, 0.65]
      _vC.set(floorCenterX, floorCenterY + 3.4, floorCenterZ - 0.04);
      _vD.set(...DETAILED_CHAMBERS[5].camTarget); // [2.35, -112.95, -12.0]
    }
    outPos
      .set(0, 0, 0)
      .addScaledVector(_vA, inv * inv)
      .addScaledVector(_vMid, 2 * inv * eased)
      .addScaledVector(_vB, eased * eased);

    outTarget.lerpVectors(_vC, _vD, THREE.MathUtils.smoothstep(enterT, 0.06, 0.92));

    return {
      chamberIdx: 5,
      chamberStage: 'pedestal',
      warpIntensity: Math.sin((1 - enterT) * Math.PI * 0.5) * 0.24,
      teleportFlash: researchTeleportFlash,
      blackoutFlash: 0,
      portalFlyProgress: 1,
      researchDiveProgress: 1,
      researchEnterProgress: 1,
      summitExplodeProgress: 1,
      neuralRevealProgress: 0,
      neuralPauseFactor: 0,
      enterNeuronProgress: 1,
      horizontalWarp: false,
      nearPlane: 0.06 + 0.04 * eased,
      farPlane: 180,
      frontWallFade: 1,
    };
  }

  // Segment 6B: Rise upward through CH.06 overhead Cyan Halo Portal (y=-111.05, z=-12) (0.945 -> 0.970)
  if (p < 0.97) {
    const t = (p - 0.945) / (0.97 - 0.945);
    const eased = t * t * (3 - 2 * t);
    const inv = 1 - eased;

    if (isMobileLayout) {
      _vA.set(0.0, -108.6, 6.4);
      _vMid.set(0.0, -110.2, -6.2);
      _vC.set(0.0, -117.6, -12.0);
    } else {
      _vA.set(...DETAILED_CHAMBERS[5].camPos);
      _vMid.set(1.2, -111.6, -9.2);
      _vC.set(...DETAILED_CHAMBERS[5].camTarget);
    }
    _vB.set(0.0, -109.2, -12.0);
    outPos
      .set(0, 0, 0)
      .addScaledVector(_vA, inv * inv)
      .addScaledVector(_vMid, 2 * inv * eased)
      .addScaledVector(_vB, eased * eased);

    _vD.set(0.0, -104.0, -12.0);
    outTarget.lerpVectors(_vC, _vD, THREE.MathUtils.smoothstep(t, 0.08, 0.72));

    return {
      chamberIdx: 5,
      chamberStage: 'pedestal',
      warpIntensity: Math.sin(t * Math.PI) * 0.44,
      teleportFlash: skyTeleportFlash,
      blackoutFlash: 0,
      portalFlyProgress: 1,
      researchDiveProgress: 1,
      researchEnterProgress: 1,
      summitExplodeProgress: 1,
      neuralRevealProgress: 0,
      neuralPauseFactor: 0,
      enterNeuronProgress: 1,
      horizontalWarp: false,
      nearPlane: 0.1,
      farPlane: 180,
      frontWallFade: 1,
    };
  }

  // Segment 6C (Loop Return): Teleport into high starry sky & descend cleanly onto Stage 1 CH.01 (0.970 -> 1.00)
  const t = THREE.MathUtils.clamp((p - 0.97) / (0.995 - 0.97), 0, 1);
  const eased = 1 - Math.pow(1 - t, 3);

  _vA.set(0.0, 22.5, 25.0);
  if (isMobileLayout) {
    _vB.set(-15.2, 2.75, 12.6);
    _vD.set(0.0, 0.92, 0.0);
  } else {
    _vB.set(...DETAILED_CHAMBERS[0].camPos);
    _vD.set(...DETAILED_CHAMBERS[0].camTarget);
  }
  outPos.lerpVectors(_vA, _vB, eased);

  _vC.set(0.0, 2.8, 0.0);
  outTarget.lerpVectors(_vC, _vD, eased);

  return {
    chamberIdx: 0,
    chamberStage: 'summit',
    warpIntensity: Math.sin(THREE.MathUtils.clamp((1 - t) * 0.85, 0, 1) * Math.PI) * 0.22,
    teleportFlash: skyTeleportFlash,
    blackoutFlash: 0,
    portalFlyProgress: 0,
    researchDiveProgress: 0,
    researchEnterProgress: 1,
    summitExplodeProgress: 0,
    neuralRevealProgress: 0,
    neuralPauseFactor: 0,
    enterNeuronProgress: 0,
    horizontalWarp: true,
    nearPlane: 0.1,
    farPlane: 180,
    frontWallFade: 0,
  };
}

export const ObsidianCyanScene: React.FC<ObsidianCyanSceneProps> = ({
  scrollProgress,
  pedestalMode,
  cameraResetNonce,
  activeProjectIdx,
  activeArticleIdx,
  skillPulseNonce = 0,
  activeExperienceRole = null,
  copyRippleNonce = 0,
  envelopeLaunchNonce = 0,
  mobileLookMode = false,
  liteMode = false,
  gyroOffsetRef,
  onSelectArticle,
  onOpenArticle,
  onSelectProject,
  onLoadProgress,
  onTelemetryUpdate,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  const scrollRef = useRef(scrollProgress);
  const pedestalModeRef = useRef<PedestalMode>(pedestalMode);
  const activeProjectRef = useRef(activeProjectIdx);
  const activeArticleRef = useRef(activeArticleIdx);
  const skillPulseNonceRef = useRef(skillPulseNonce);
  const activeExperienceRoleRef = useRef<number | null>(activeExperienceRole);
  const copyRippleNonceRef = useRef(copyRippleNonce);
  const envelopeLaunchNonceRef = useRef(envelopeLaunchNonce);
  const mobileLookModeRef = useRef(mobileLookMode);
  const domCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const orbitControlsRef = useRef<OrbitControls | null>(null);
  const userOrbitingRef = useRef(false);
  const orbitScrollAnchorRef = useRef(scrollProgress);
  const isMobileRef = useRef(typeof window !== 'undefined' ? window.innerWidth < 768 : false);
  const isPortraitRef = useRef(
    typeof window !== 'undefined'
      ? window.innerWidth / Math.max(1, window.innerHeight) < 0.85
      : false
  );
  const telemetryCbRef = useRef(onTelemetryUpdate);
  const selectArticleCbRef = useRef(onSelectArticle);
  const openArticleCbRef = useRef(onOpenArticle);
  const selectProjectCbRef = useRef(onSelectProject);
  const loadProgressCbRef = useRef(onLoadProgress);

  useEffect(() => {
    telemetryCbRef.current = onTelemetryUpdate;
  }, [onTelemetryUpdate]);

  useEffect(() => {
    loadProgressCbRef.current = onLoadProgress;
  }, [onLoadProgress]);

  useEffect(() => {
    activeProjectRef.current = activeProjectIdx;
  }, [activeProjectIdx]);

  useEffect(() => {
    activeArticleRef.current = activeArticleIdx;
  }, [activeArticleIdx]);

  useEffect(() => {
    skillPulseNonceRef.current = skillPulseNonce;
  }, [skillPulseNonce]);

  useEffect(() => {
    activeExperienceRoleRef.current = activeExperienceRole;
  }, [activeExperienceRole]);

  useEffect(() => {
    copyRippleNonceRef.current = copyRippleNonce;
  }, [copyRippleNonce]);

  useEffect(() => {
    envelopeLaunchNonceRef.current = envelopeLaunchNonce;
  }, [envelopeLaunchNonce]);

  useEffect(() => {
    selectArticleCbRef.current = onSelectArticle;
  }, [onSelectArticle]);

  useEffect(() => {
    selectProjectCbRef.current = onSelectProject;
  }, [onSelectProject]);

  useEffect(() => {
    openArticleCbRef.current = onOpenArticle;
  }, [onOpenArticle]);

  useEffect(() => {
    scrollRef.current = scrollProgress;
    if (
      !mobileLookModeRef.current &&
      userOrbitingRef.current &&
      Math.abs(scrollProgress - orbitScrollAnchorRef.current) > 0.03
    ) {
      userOrbitingRef.current = false;
    }
  }, [scrollProgress]);

  useEffect(() => {
    pedestalModeRef.current = pedestalMode;
  }, [pedestalMode]);

  useEffect(() => {
    mobileLookModeRef.current = mobileLookMode;
    if (domCanvasRef.current) {
      domCanvasRef.current.style.touchAction = mobileLookMode ? 'none' : 'pan-y';
    }
    if (orbitControlsRef.current) {
      orbitControlsRef.current.enabled = mobileLookMode;
    }
    if (!mobileLookMode) {
      userOrbitingRef.current = false;
    }
  }, [mobileLookMode]);

  useEffect(() => {
    if (cameraResetNonce > 0) {
      userOrbitingRef.current = false;
    }
  }, [cameraResetNonce]);

  // In 2D Lite / Fallback mode, keep chapter telemetry synced smoothly from scroll with zero GPU work
  useEffect(() => {
    if (!liteMode && !webglError) return;
    loadProgressCbRef.current?.(100, 4);
    const p = scrollProgress;
    let ch = 0;
    if (p >= 0.845 && p < 0.97) ch = 5;
    else if (p >= 0.675) ch = 4;
    else if (p >= 0.495) ch = 3;
    else if (p >= 0.3) ch = 2;
    else if (p >= 0.095) ch = 1;
    telemetryCbRef.current?.(ch, 0, 0, false);
  }, [liteMode, scrollProgress, webglError]);

  useEffect(() => {
    if (liteMode) return;
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    const cleanupFns: (() => void)[] = [];
    const yieldFrame = () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });

    void (async () => {
      const initialWidth = container.clientWidth || window.innerWidth;
      const mobileLowDetail =
        initialWidth < 768 || window.matchMedia('(pointer: coarse)').matches;

      loadProgressCbRef.current?.(6, 0);
      const isSoftwareGl = detectSoftwareWebGL();
      let renderer: THREE.WebGLRenderer;

      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          alpha: false,
          precision: 'highp',
        });
      } catch {
        setWebglError(true);
        loadProgressCbRef.current?.(100, 4);
        return;
      }

      if (disposed) {
        renderer.dispose();
        return;
      }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    let lastW = width;
    let lastH = height;
    isMobileRef.current = width < 768;
    isPortraitRef.current = width / Math.max(1, height) < 0.85;

    renderer.setSize(width, height);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;

    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.cursor = 'grab';

    // Deep Graphite Environment (#121417) + lighter atmospheric fog so volcanic ridge silhouettes show clearly
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x121417);
    scene.fog = new THREE.FogExp2(0x121417, 0.0115);

    // Studio Reflection Map for crisp metallic basalt & clear quartz bevels (CH.01..03/05..06)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    roomEnv.dispose();

    // Procedural Industrial Data-Center Environment Map (bright cool-white overhead strips) for CH.04
    const serverRoomScene = new THREE.Scene();
    serverRoomScene.background = new THREE.Color(0x162230);
    const envWallMat = new THREE.MeshBasicMaterial({ color: 0x162230, side: THREE.BackSide });
    serverRoomScene.add(new THREE.Mesh(new THREE.BoxGeometry(14, 7.5, 36), envWallMat));
    const envFloorMat = new THREE.MeshBasicMaterial({ color: 0x0e141c });
    const envFloor = new THREE.Mesh(new THREE.PlaneGeometry(14, 36), envFloorMat);
    envFloor.rotation.x = -Math.PI / 2;
    envFloor.position.y = -3.6;
    serverRoomScene.add(envFloor);
    // Bright cool-white ceiling strip softboxes (#e8f3ff) producing crisp metallic & tile reflections
    const envStripWhiteMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.9, 3.1, 3.4) });
    const envStripGeo = new THREE.PlaneGeometry(0.55, 5.4);
    for (let s = -2; s <= 2; s++) {
      const strip = new THREE.Mesh(envStripGeo, envStripWhiteMat);
      strip.rotation.x = Math.PI / 2;
      strip.position.set(0, 3.6, s * 6.4);
      serverRoomScene.add(strip);
    }
    // Cool-slate side bounce panels representing dense continuous steel rack banks
    const envRackBounceMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.45, 0.56, 0.68) });
    const envSideStripGeo = new THREE.PlaneGeometry(24, 3.8);
    [-6.8, 6.8].forEach((sx) => {
      const panel = new THREE.Mesh(envSideStripGeo, envRackBounceMat);
      panel.position.set(sx, 0.0, 0);
      panel.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
      serverRoomScene.add(panel);
    });
    // Whisper-thin cyan accent strip low on one side for subtle realistic bevel glint
    const envCyanAccentMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.0, 0.72, 0.84) });
    const envAccentStrip = new THREE.Mesh(new THREE.PlaneGeometry(22, 0.14), envCyanAccentMat);
    envAccentStrip.position.set(-5.78, -0.6, 0);
    envAccentStrip.rotation.y = Math.PI / 2;
    serverRoomScene.add(envAccentStrip);

    const serverRoomEnvTarget = pmremGenerator.fromScene(serverRoomScene, 0.02);
    envWallMat.dispose();
    envFloorMat.dispose();
    envStripWhiteMat.dispose();
    envRackBounceMat.dispose();
    envCyanAccentMat.dispose();
    serverRoomScene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });

    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.42;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      getResponsiveFov(width / Math.max(1, height)),
      width / Math.max(1, height),
      0.1,
      180
    );
    if (isMobileRef.current) {
      camera.position.set(-12.8, 2.35, 10.4);
    } else {
      camera.position.set(...DETAILED_CHAMBERS[0].camPos);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.055;
    controls.enableZoom = false; // Page scroll drives chamber transitions cleanly
    controls.enablePan = false;
    controls.rotateSpeed = isMobileRef.current ? 0.55 : 0.65;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.ROTATE,
    };
    if (isMobileRef.current) {
      controls.target.set(0.0, 1.55, 0.0);
    } else {
      controls.target.set(...DETAILED_CHAMBERS[0].camTarget);
    }

    // Allow native vertical touch swipes to scroll unless mobileLookMode is enabled
    domCanvasRef.current = renderer.domElement;
    orbitControlsRef.current = controls;
    renderer.domElement.style.touchAction = mobileLookModeRef.current ? 'none' : 'pan-y';

    controls.addEventListener('start', () => {
      userOrbitingRef.current = true;
      orbitScrollAnchorRef.current = scrollRef.current;
    });

    // Pure Cyan + Crisp White Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x00ffff, 0x1a2028, 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 0.92);
    keyLight.position.set(16, 22, 18);
    scene.add(keyLight);

    const cyanRim = new THREE.DirectionalLight(0x00ffff, 1.35);
    cyanRim.position.set(-12, -4, -18);
    scene.add(cyanRim);

    const horizonRim = new THREE.DirectionalLight(0xd8ffff, 0.78);
    horizonRim.position.set(0, 7, -62);
    scene.add(horizonRim);

    // High, far, side-angled Sun Light positioned on the camera side to sculpt rock & chain textures
    const cameraSunLight = new THREE.DirectionalLight(0xf6f9ff, 1.24);
    cameraSunLight.position.set(22, 28, 26);
    scene.add(cameraSunLight);
    scene.add(cameraSunLight.target);

    // Cyan box-cluster bounce light spilling onto basalt columns and surrounding volcanic ground
    const boxGlowLight = new THREE.PointLight(0x00ffff, 6.8, 19, 1.4);
    boxGlowLight.position.set(0, 1.4, 0);
    scene.add(boxGlowLight);

    // Procedural PBR & Holographic Textures
    cleanupFns.push(() => {
      domCanvasRef.current = null;
      orbitControlsRef.current = null;
      controls.dispose();
      envTarget.dispose();
      serverRoomEnvTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    });

    loadProgressCbRef.current?.(18, 0);
    await yieldFrame();
    if (disposed) return;

    const maxAniso = isSoftwareGl ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const texSize = isSoftwareGl ? 256 : 512;
    const circuitSize = isSoftwareGl ? 512 : 1024;
    const glowTex = createPureCyanGlowTexture();
    const neutralGlowTex = createNeutralGlowTexture();
    const basaltMaps = createBasaltPBRTextures(maxAniso, 1, 2.6, texSize);
    const terrainBasaltMaps = createBasaltPBRTextures(maxAniso, 16, 16, texSize);
    const circuitTex = createPedestalCircuitTexture(maxAniso, circuitSize);
    const binaryTexA = createBinaryBlockchainBlockTextures(maxAniso, 1, texSize);
    const binaryTexB = createBinaryBlockchainBlockTextures(maxAniso, 2, texSize);

    cleanupFns.push(() => {
      glowTex.dispose();
      neutralGlowTex.dispose();
      basaltMaps.map.dispose();
      basaltMaps.bumpMap.dispose();
      basaltMaps.roughnessMap.dispose();
      terrainBasaltMaps.map.dispose();
      terrainBasaltMaps.bumpMap.dispose();
      terrainBasaltMaps.roughnessMap.dispose();
      circuitTex.dispose();
      binaryTexA.map.dispose();
      binaryTexA.emissiveMap.dispose();
      binaryTexB.map.dispose();
      binaryTexB.emissiveMap.dispose();
    });

    loadProgressCbRef.current?.(38, 1);
    await yieldFrame();
    if (disposed) return;

    // -------------------------------------------------------------------------
    // Build Sculpted Mars/Volcanic Horizon Terrain & All 4 Chambers
    // -------------------------------------------------------------------------
    const volcanicTerrain = buildVolcanicHorizonTerrain(terrainBasaltMaps, mobileLowDetail);
    scene.add(volcanicTerrain.root);

    const summitChamber = buildSummitChamber(
      basaltMaps,
      glowTex,
      binaryTexA,
      binaryTexB,
      mobileLowDetail
    );
    scene.add(summitChamber.root);

    // Neural Network lives physically INSIDE the Chosen 0/1 Block via chosenAnchor!
    const driftChamber = buildDriftChamber(glowTex, mobileLowDetail);
    summitChamber.chosenAnchor.add(driftChamber.root);

    cleanupFns.push(() => {
      volcanicTerrain.dispose();
      summitChamber.dispose();
      driftChamber.dispose();
    });

    // Transform local neuron ride waypoints into a unified sweeping CatmullRomCurve3 starting right at the hold pose
    const worldWaypoints = driftChamber.rideWaypoints.map(
      (lp) => new THREE.Vector3(lp.x * 0.026, 1.75 + lp.y * 0.026, lp.z * 0.026)
    );
    const firstNeuronWorld = worldWaypoints[0];
    const lastNeuronWorld = worldWaypoints[worldWaypoints.length - 1];
    const rideCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-0.19, 1.8, 0.3),
        new THREE.Vector3(
          firstNeuronWorld.x - 0.045,
          firstNeuronWorld.y + 0.015,
          firstNeuronWorld.z + 0.14
        ),
        ...worldWaypoints,
      ],
      false,
      'centripetal',
      0.45
    );

    loadProgressCbRef.current?.(60, 2);
    await yieldFrame();
    if (disposed) return;

    const irisChamber = buildIrisChamber(
      -24,
      -12,
      basaltMaps.map,
      glowTex,
      neutralGlowTex,
      RESUME_DATA.keySkills,
      isSoftwareGl
    );
    scene.add(irisChamber.root);

    const projectStageChamber = buildProjectStageChamber(
      -48,
      -12,
      glowTex,
      basaltMaps,
      circuitTex,
      mobileLowDetail
    );
    scene.add(projectStageChamber.root);

    const researchChamber = buildResearchChamber(-86, -12, glowTex, mobileLowDetail);
    scene.add(researchChamber.root);

    cleanupFns.push(() => {
      irisChamber.dispose();
      projectStageChamber.dispose();
      researchChamber.dispose();
    });

    loadProgressCbRef.current?.(82, 3);
    await yieldFrame();
    if (disposed) return;

    const pedestalChamber = buildPedestalChamber(
      -114,
      -12,
      circuitTex,
      glowTex,
      mobileLowDetail
    );
    scene.add(pedestalChamber.root);
    cleanupFns.push(() => {
      pedestalChamber.dispose();
    });

    // -------------------------------------------------------------------------
    // Hyperspace Warp Streak Tunnel & Drifting Atmospheric Motes
    // -------------------------------------------------------------------------
    const rng = createRng(8088);
    const streakCount = mobileLowDetail ? 70 : 130;
    const streakGeo = new THREE.CylinderGeometry(0.016, 0.016, 1.8, 6);
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0x00ffff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const warpStreaks = new THREE.InstancedMesh(streakGeo, streakMat, streakCount);
    warpStreaks.frustumCulled = false;
    warpStreaks.visible = false;

    const streakData = Array.from({ length: streakCount }, () => {
      const a = rng() * Math.PI * 2;
      const r = 1.6 + rng() * 5.6;
      return {
        radialX: Math.cos(a) * r,
        radialY: Math.sin(a) * r,
        offset: rng() * 24,
        speed: 14 + rng() * 18,
      };
    });
    scene.add(warpStreaks);

    // Lower-chamber drifting dust motes spanning CH.03 -> CH.06 (y: -14 down to -138)
    const moteCount = mobileLowDetail ? 220 : 520;
    const moteGeo = new THREE.BufferGeometry();
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (rng() - 0.5) * 76;
      motePos[i * 3 + 1] = -14 - rng() * 124;
      motePos[i * 3 + 2] = 36 - rng() * 88;
    }
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xffffff,
      map: neutralGlowTex,
      size: 0.14,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

    // Dedicated Celestial Night Sky Starfield placed strictly above volcanic mountain rim (never on ground)
    const skyStarCount = mobileLowDetail ? 180 : 320;
    const skyStarGeo = new THREE.BufferGeometry();
    const skyStarPos = new Float32Array(skyStarCount * 3);
    for (let i = 0; i < skyStarCount; i++) {
      const r = 84 + rng() * 52;
      const theta = rng() * Math.PI * 2;
      const cosPhi = 0.24 + rng() * 0.76; // Elevation >= ~14° -> y >= +20 above mountain peaks
      const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
      skyStarPos[i * 3] = r * sinPhi * Math.cos(theta);
      skyStarPos[i * 3 + 1] = r * cosPhi;
      skyStarPos[i * 3 + 2] = r * sinPhi * Math.sin(theta);
    }
    skyStarGeo.setAttribute('position', new THREE.BufferAttribute(skyStarPos, 3));
    const skyStarMat = new THREE.PointsMaterial({
      color: 0xe8faff,
      map: neutralGlowTex,
      size: 0.92,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const skyStars = new THREE.Points(skyStarGeo, skyStarMat);
    scene.add(skyStars);

    // Pre-compile scene shaders once up front using native hardware MSAA forward rendering
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // -------------------------------------------------------------------------
    // Pointer Parallax, CH.05 Quantum Picking & Resize
    // -------------------------------------------------------------------------
    const pointerTarget = new THREE.Vector2(0, 0);
    const pointerSmooth = new THREE.Vector2(0, 0);
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const raycaster = new THREE.Raycaster();
    const pickMouse = new THREE.Vector2();
    const researchPickTargets = researchChamber.getPickTargets();
    const irisPickTargets = irisChamber.getPickTargets();
    const projectPickTargets = projectStageChamber.getPickTargets();
    let hoveredQuantumState: number | null = null;
    let hoveredIrisSkill: number | null = null;
    let hoveredProjectNode: number | null = null;
    let lastHoverCheckMs = 0;
    let isPointerDragging = false;
    let downClientX = 0;
    let downClientY = 0;

    const pickQuantumStateAt = (clientX: number, clientY: number): number | null => {
      if (!researchChamber.root.visible) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pickMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pickMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pickMouse, camera);
      const hits = raycaster.intersectObjects(researchPickTargets, false);
      if (hits.length === 0) return null;
      const idx = hits[0].object.userData.quantumStateIndex;
      return typeof idx === 'number' ? idx : null;
    };

    const pickIrisSkillAt = (clientX: number, clientY: number): number | null => {
      if (!irisChamber.root.visible) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pickMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pickMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pickMouse, camera);
      const hits = raycaster.intersectObjects(irisPickTargets, false);
      if (hits.length === 0) return null;
      const idx = hits[0].object.userData.skillIndex;
      return typeof idx === 'number' ? idx : null;
    };

    const pickProjectNodeAt = (clientX: number, clientY: number): number | null => {
      if (!projectStageChamber.root.visible) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pickMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pickMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pickMouse, camera);
      const hits = raycaster.intersectObjects(projectPickTargets, false);
      if (hits.length === 0) return null;
      const idx = hits[0].object.userData.nodeIndex;
      return typeof idx === 'number' ? idx : null;
    };

    const onWindowPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      pointerTarget.x = THREE.MathUtils.clamp((e.clientX / w) * 2 - 1, -1, 1);
      pointerTarget.y = THREE.MathUtils.clamp(-(e.clientY / h) * 2 + 1, -1, 1);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const now = performance.now();
      if (researchChamber.root.visible) {
        hoveredIrisSkill = null;
        if (now - lastHoverCheckMs > 32) {
          lastHoverCheckMs = now;
          hoveredQuantumState = pickQuantumStateAt(e.clientX, e.clientY);
          if (!isPointerDragging) {
            renderer.domElement.style.cursor = hoveredQuantumState !== null ? 'pointer' : 'grab';
          }
        }
      } else if (irisChamber.root.visible) {
        hoveredQuantumState = null;
        hoveredProjectNode = null;
        if (now - lastHoverCheckMs > 40) {
          lastHoverCheckMs = now;
          hoveredIrisSkill = pickIrisSkillAt(e.clientX, e.clientY);
          if (!isPointerDragging) {
            renderer.domElement.style.cursor = hoveredIrisSkill !== null ? 'pointer' : 'grab';
          }
        }
      } else if (projectStageChamber.root.visible) {
        hoveredQuantumState = null;
        hoveredIrisSkill = null;
        if (now - lastHoverCheckMs > 40) {
          lastHoverCheckMs = now;
          hoveredProjectNode = pickProjectNodeAt(e.clientX, e.clientY);
          if (!isPointerDragging) {
            renderer.domElement.style.cursor = hoveredProjectNode !== null ? 'pointer' : 'grab';
          }
        }
      } else {
        if (hoveredQuantumState !== null) hoveredQuantumState = null;
        if (hoveredIrisSkill !== null) hoveredIrisSkill = null;
        if (hoveredProjectNode !== null) hoveredProjectNode = null;
        if (!isPointerDragging) {
          renderer.domElement.style.cursor = 'grab';
        }
      }
    };

    const onCapturePointerDown = (e: PointerEvent) => {
      downClientX = e.clientX;
      downClientY = e.clientY;
      isPointerDragging = true;
      // Keep free OrbitControls strictly disabled inside CH.04 server hall so camera can never clip outside walls
      if (projectStageChamber.root.visible) {
        controls.enabled = false;
        renderer.domElement.style.cursor = hoveredProjectNode !== null ? 'pointer' : 'default';
      } else if (e.pointerType === 'touch') {
        controls.enabled = mobileLookModeRef.current;
      } else {
        controls.enabled = true;
        renderer.domElement.style.cursor = 'grabbing';
      }
    };

    const onCanvasPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - downClientX;
      const dy = e.clientY - downClientY;
      const maxTapSq = e.pointerType === 'touch' ? 225 : 49;
      if (dx * dx + dy * dy > maxTapSq) return;

      if (researchChamber.root.visible) {
        const picked = pickQuantumStateAt(e.clientX, e.clientY);
        if (picked === null) return;
        if (picked !== activeArticleRef.current) {
          selectArticleCbRef.current?.(picked);
        } else {
          openArticleCbRef.current?.(picked);
        }
      } else if (projectStageChamber.root.visible) {
        const pickedNode = pickProjectNodeAt(e.clientX, e.clientY);
        if (pickedNode !== null) {
          selectProjectCbRef.current?.(pickedNode);
        }
      }
    };

    const onPointerUp = () => {
      isPointerDragging = false;
      const canClick =
        (researchChamber.root.visible && hoveredQuantumState !== null) ||
        (projectStageChamber.root.visible && hoveredProjectNode !== null);
      renderer.domElement.style.cursor = canClick ? 'pointer' : 'grab';
    };

    const onPointerLeave = () => {
      hoveredQuantumState = null;
      hoveredProjectNode = null;
      isPointerDragging = false;
      renderer.domElement.style.cursor = 'grab';
    };

    const onDocumentMouseLeave = () => {
      pointerTarget.set(0, 0);
    };

    let contextLost = false;
    let frameId = 0;

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      // Ignore mobile browser URL bar show/hide height shifts during vertical scroll
      if (Math.abs(w - lastW) < 2 && Math.abs(h - lastH) < 96) {
        return;
      }
      lastW = w;
      lastH = h;
      const aspect = w / Math.max(1, h);
      isMobileRef.current = w < 768;
      isPortraitRef.current = aspect < 0.85;
      controls.rotateSpeed = isMobileRef.current ? 0.55 : 0.65;
      camera.aspect = aspect;
      camera.fov = getResponsiveFov(aspect);
      camera.updateProjectionMatrix();
      const pr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      renderer.setSize(w, h);
      renderer.setPixelRatio(pr);
      if (corridorComposer) {
        corridorComposer.setSize(w, h);
        corridorComposer.setPixelRatio(pr);
        corridorBloomPass?.resolution.set(w, h);
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };

    const onContextRestored = () => {
      contextLost = false;
      if (!frameId && !disposed) {
        clock.getDelta();
        tick();
      }
    };

    window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', onDocumentMouseLeave);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onCapturePointerDown, { capture: true });
    renderer.domElement.addEventListener('pointerup', onCanvasPointerUp);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);
    window.addEventListener('resize', onResize);

    // -------------------------------------------------------------------------
    // Main Animation Loop
    // -------------------------------------------------------------------------
    let lastChamberIdx = -1;
    let lastWarp = -1;
    let lastTeleportFlash = -1;
    let lastBlackoutFlash = -1;
    let lastOrbit = false;
    let prevStage: ChamberStage =
      scrollRef.current >= 0.845 && scrollRef.current < 0.97
        ? 'pedestal'
        : scrollRef.current >= 0.675 && scrollRef.current < 0.845
          ? 'research'
          : scrollRef.current >= 0.5 && scrollRef.current < 0.675
            ? 'projects'
            : scrollRef.current >= 0.3 && scrollRef.current < 0.5
              ? 'iris'
              : 'summit';
    let smoothScroll = scrollRef.current;
    let smoothCorridorDolly = 0;
    let projectsEntryAnim = 1.0;
    let wasInProjectsEntryOrHold = false;
    let ch1CounterOrbitAngle = 0;
    let ch1CounterOrbitRate = 0;
    const clock = new THREE.Clock();

    // Selective bloom composer active in CH.04 on GPU devices only (skipped on software WebGL per Three.js guideline)
    let corridorComposer: EffectComposer | null = null;
    let corridorBloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      corridorComposer = new EffectComposer(renderer);
      corridorComposer.setPixelRatio(
        Math.min(window.devicePixelRatio || 1, 1.5)
      );
      corridorComposer.setSize(width, height);
      corridorComposer.addPass(new RenderPass(scene, camera));
      corridorBloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.14, // subtle selective bloom — keeps corridor floor & NODE 05 crisp without glare blowout
        0.28, // tight crisp radius
        0.94 // high threshold so only razor-sharp cyan LEDs catch bloom
      );
      corridorComposer.addPass(corridorBloomPass);
      corridorComposer.addPass(new OutputPass());
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const onVisibilityChange = () => {
      if (!document.hidden && !disposed) {
        clock.getDelta();
        if (!frameId) {
          tick();
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const tick = () => {
      frameId = 0;
      if (disposed || document.hidden || contextLost) return;

      const delta = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.elapsedTime;

      // Damped scroll interpolation + instant wrap handoff only when looping bottom -> top
      const wrappedToStart = smoothScroll > 0.9 && scrollRef.current < 0.08;
      if (wrappedToStart) {
        smoothScroll = scrollRef.current;
      } else {
        smoothScroll = THREE.MathUtils.damp(smoothScroll, scrollRef.current, 3.1, delta);
      }

      const isReducedMotionNow = reducedMotionQuery.matches;
      const gyroX =
        !isReducedMotionNow && !isPointerDragging && !userOrbitingRef.current
          ? gyroOffsetRef?.current.x ?? 0
          : 0;
      const gyroY =
        !isReducedMotionNow && !isPointerDragging && !userOrbitingRef.current
          ? gyroOffsetRef?.current.y ?? 0
          : 0;
      const targetParallaxX = THREE.MathUtils.clamp(pointerTarget.x + gyroX, -1, 1);
      const targetParallaxY = THREE.MathUtils.clamp(pointerTarget.y + gyroY, -1, 1);

      const pAlpha = 1 - Math.exp(-6.5 * delta);
      pointerSmooth.x = THREE.MathUtils.lerp(pointerSmooth.x, targetParallaxX, pAlpha);
      pointerSmooth.y = THREE.MathUtils.lerp(pointerSmooth.y, targetParallaxY, pAlpha);

      irisChamber.getCoreWorldPosition(_coreWorld);

      const {
        chamberIdx,
        chamberStage,
        warpIntensity,
        teleportFlash,
        blackoutFlash,
        portalFlyProgress,
        researchDiveProgress,
        researchEnterProgress,
        summitExplodeProgress,
        neuralRevealProgress,
        neuralPauseFactor,
        enterNeuronProgress,
        horizontalWarp,
        nearPlane,
        farPlane,
        frontWallFade,
      } = sampleDetailedFlight(
        smoothScroll,
        rideCurve,
        lastNeuronWorld,
        _coreWorld,
        isMobileRef.current || isPortraitRef.current,
        _camGoalPos,
        _camGoalTarget
      );

      if (
        chamberIdx !== lastChamberIdx ||
        Math.abs(warpIntensity - lastWarp) > 0.035 ||
        Math.abs(teleportFlash - lastTeleportFlash) > 0.025 ||
        Math.abs(blackoutFlash - lastBlackoutFlash) > 0.02 ||
        userOrbitingRef.current !== lastOrbit
      ) {
        lastChamberIdx = chamberIdx;
        lastWarp = warpIntensity;
        lastTeleportFlash = teleportFlash;
        lastBlackoutFlash = blackoutFlash;
        lastOrbit = userOrbitingRef.current;
        telemetryCbRef.current?.(
          chamberIdx,
          warpIntensity,
          teleportFlash,
          userOrbitingRef.current,
          blackoutFlash
        );
      }

      const isProjectsStage = chamberStage === 'projects';
      const isResearchStage = chamberStage === 'research';
      const crossedTeleport = chamberStage !== prevStage;
      prevStage = chamberStage;

      // High-to-low first-person mezzanine entry transition + active node corridor dolly
      const inCorridorHold = isProjectsStage && smoothScroll >= 0.495 && smoothScroll < 0.625;
      const desiredDollyZ = inCorridorHold ? -Math.max(0, Math.min(4, activeProjectRef.current)) * CORRIDOR_RACK_SPACING : 0;
      smoothCorridorDolly = crossedTeleport
        ? desiredDollyZ
        : THREE.MathUtils.damp(smoothCorridorDolly, desiredDollyZ, 3.6, delta);

      const isReducedMotion = reducedMotionQuery.matches;
      if (inCorridorHold && !wasInProjectsEntryOrHold) {
        projectsEntryAnim = isReducedMotion ? 1.0 : 0.0;
      }
      if (inCorridorHold) {
        projectsEntryAnim = isReducedMotion ? 1.0 : Math.min(1.0, projectsEntryAnim + delta / 1.9);
      }
      wasInProjectsEntryOrHold = inCorridorHold;

      const scrollProjectsEntry = THREE.MathUtils.clamp(
        (smoothScroll - 0.5) / (DETAILED_CHAMBERS[3].scrollAt - 0.5),
        0,
        1
      );
      const rawEntryProgress = isReducedMotion
        ? 1.0
        : inCorridorHold
          ? Math.min(scrollProjectsEntry, projectsEntryAnim)
          : 1.0;
      const easedEntry =
        rawEntryProgress < 0.5
          ? 4 * rawEntryProgress * rawEntryProgress * rawEntryProgress
          : 1 - Math.pow(-2 * rawEntryProgress + 2, 3) / 2;
      const bladeRevealAllowed = isReducedMotion || !inCorridorHold || rawEntryProgress >= 0.75;

      if (isProjectsStage) {
        // Strictly lock out free OrbitControls inside the enclosed GPU hall (clamped parallax look-around only)
        controls.enabled = false;
        userOrbitingRef.current = false;

        const eyeWorldY = -48 + CORRIDOR_EYE_Y;
        const mezzWorldY = -48 + CORRIDOR_MEZZANINE_Y;
        const hallMinX = CORRIDOR_BOUNDS.minX;
        const hallMaxX = CORRIDOR_BOUNDS.maxX;
        const hallMinY = -48 + CORRIDOR_BOUNDS.minY;
        const hallMaxY = -48 + CORRIDOR_BOUNDS.maxY;
        const hallMinZ = -12 + CORRIDOR_BOUNDS.minZ;
        const hallMaxZ = -12 + CORRIDOR_BOUNDS.maxZ;

        // Smoothly hand off to mouse parallax only after camera settles out of the vertical drop
        const parallaxWeight = isReducedMotion
          ? 0
          : inCorridorHold
            ? THREE.MathUtils.smoothstep(rawEntryProgress, 0.78, 1.0)
            : 1.0;

        let targetBaseX: number;
        let targetBaseY: number;
        let targetBaseZ: number;
        let goalTargetX: number;
        let goalTargetY: number;
        let goalTargetZ: number;

        if (inCorridorHold) {
          const isPortraitLayout = isMobileRef.current || isPortraitRef.current;
          const startX = isPortraitLayout ? 0.0 : 0.15;
          const endX = isPortraitLayout ? 1.05 : 1.85;
          const startZ = isPortraitLayout ? 5.2 : 4.8;
          const holdDriftZ =
            smoothScroll > DETAILED_CHAMBERS[3].scrollAt
              ? THREE.MathUtils.clamp((smoothScroll - DETAILED_CHAMBERS[3].scrollAt) / (0.625 - DETAILED_CHAMBERS[3].scrollAt), 0, 1) * -0.45
              : 0;
          const endZ = (isPortraitLayout ? 2.35 : 0.25) + smoothCorridorDolly + holdDriftZ;

          targetBaseX = THREE.MathUtils.clamp(
            THREE.MathUtils.lerp(startX, endX, easedEntry) + pointerSmooth.x * 0.22 * parallaxWeight,
            hallMinX,
            hallMaxX
          );
          targetBaseY = THREE.MathUtils.clamp(
            THREE.MathUtils.lerp(mezzWorldY, eyeWorldY + (isPortraitLayout ? 0.15 : 0), easedEntry) + pointerSmooth.y * 0.12 * parallaxWeight,
            hallMinY,
            hallMaxY
          );
          targetBaseZ = THREE.MathUtils.clamp(
            THREE.MathUtils.lerp(startZ, endZ, easedEntry),
            hallMinZ,
            hallMaxZ
          );

          // Exact pitch: -0.32 rad angled down at mezzanine -> level/upper-half framed at eye level + clamped ±12° yaw / ±8° pitch parallax
          const basePitch = THREE.MathUtils.lerp(-0.32, isPortraitLayout ? -0.07 : 0.0, easedEntry);
          const heroYaw = isPortraitLayout ? 0.18 : 0.226;
          const totalPitch = THREE.MathUtils.clamp(
            basePitch + pointerSmooth.y * 0.14 * parallaxWeight,
            -0.45,
            0.18
          );
          const totalYaw =
            heroYaw * easedEntry +
            THREE.MathUtils.clamp(-pointerSmooth.x * 0.209 * parallaxWeight, -0.209, 0.209);

          const cosP = Math.cos(totalPitch);
          const lookDist = 12.0;
          goalTargetX = targetBaseX - Math.sin(totalYaw) * cosP * lookDist;
          goalTargetY = targetBaseY + Math.sin(totalPitch) * lookDist;
          goalTargetZ = targetBaseZ - Math.cos(totalYaw) * cosP * lookDist;
        } else {
          // Segment 4C exit glide forward into CH.05 — strictly clamped inside hall bounds
          targetBaseX = THREE.MathUtils.clamp(
            _camGoalPos.x + pointerSmooth.x * 0.18 * parallaxWeight,
            hallMinX,
            hallMaxX
          );
          targetBaseY = THREE.MathUtils.clamp(
            _camGoalPos.y + pointerSmooth.y * 0.1 * parallaxWeight,
            hallMinY,
            hallMaxY
          );
          targetBaseZ = THREE.MathUtils.clamp(_camGoalPos.z, hallMinZ, hallMaxZ);

          const yaw = THREE.MathUtils.clamp(-pointerSmooth.x * 0.24 * parallaxWeight, -0.24, 0.24);
          const pitch = THREE.MathUtils.clamp(pointerSmooth.y * 0.12 * parallaxWeight, -0.12, 0.12);
          _lookEuler.set(pitch, yaw, 0, 'YXZ');
          _lookDir.subVectors(_camGoalTarget, _vA.set(targetBaseX, targetBaseY, targetBaseZ));
          const lookDist = Math.max(1.0, _lookDir.length());
          _lookDir.normalize().applyEuler(_lookEuler);

          goalTargetX = targetBaseX + _lookDir.x * lookDist;
          goalTargetY = targetBaseY + _lookDir.y * lookDist;
          goalTargetZ = targetBaseZ + _lookDir.z * lookDist;
        }

        if (crossedTeleport) {
          camera.near = nearPlane;
          camera.far = farPlane;
          camera.updateProjectionMatrix();
          camera.position.set(targetBaseX, targetBaseY, targetBaseZ);
          controls.target.set(goalTargetX, goalTargetY, goalTargetZ);
        } else {
          const posDamp = inCorridorHold && rawEntryProgress < 0.99 ? 8.0 : 4.2;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, targetBaseX, posDamp, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, targetBaseY, posDamp, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, targetBaseZ, posDamp, delta);
          // Hard room-bound safety clamp every single frame
          camera.position.x = THREE.MathUtils.clamp(camera.position.x, hallMinX, hallMaxX);
          camera.position.y = THREE.MathUtils.clamp(camera.position.y, hallMinY, hallMaxY);
          camera.position.z = THREE.MathUtils.clamp(camera.position.z, hallMinZ, hallMaxZ);

          const tgtDamp = inCorridorHold && rawEntryProgress < 0.99 ? 8.5 : 5.2;
          controls.target.x = THREE.MathUtils.damp(controls.target.x, goalTargetX, tgtDamp, delta);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, goalTargetY, tgtDamp, delta);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, goalTargetZ, tgtDamp, delta);
        }
        camera.lookAt(controls.target);
      } else {
        controls.enabled = mobileLookModeRef.current || !isMobileRef.current;
        if (crossedTeleport) {
          camera.near = nearPlane;
          camera.far = farPlane;
          camera.updateProjectionMatrix();
          camera.position.copy(_camGoalPos);
          controls.target.copy(_camGoalTarget);
          userOrbitingRef.current = false;
        } else {
          const nextNear = THREE.MathUtils.damp(camera.near, nearPlane, 8, delta);
          const nextFar = THREE.MathUtils.damp(camera.far, farPlane, 8, delta);
          if (Math.abs(nextNear - camera.near) > 0.0001 || Math.abs(nextFar - camera.far) > 0.1) {
            camera.near = nextNear;
            camera.far = nextFar;
            camera.updateProjectionMatrix();
          }

          // Smooth CH.01 counter-rotation opposite monolith Y spin (+0.024 rad/s -> -0.024 rad/s)
          const ch1AutoWeight =
            chamberStage === 'summit' &&
            smoothScroll < 0.045 &&
            !isReducedMotion &&
            !userOrbitingRef.current &&
            !mobileLookModeRef.current
              ? 1 - THREE.MathUtils.smoothstep(smoothScroll, 0.0, 0.045)
              : 0;
          ch1CounterOrbitRate = THREE.MathUtils.damp(
            ch1CounterOrbitRate,
            -0.024 * ch1AutoWeight,
            3.0,
            delta
          );
          if (ch1AutoWeight > 0.001) {
            ch1CounterOrbitAngle += ch1CounterOrbitRate * delta;
          } else if (smoothScroll >= 0.045) {
            // Smoothly recenter offset once scrolling into the cube so T1->T2 glide aligns dead-on
            ch1CounterOrbitAngle = THREE.MathUtils.damp(ch1CounterOrbitAngle, 0, 4.0, delta);
          }

          if (!userOrbitingRef.current) {
            if (Math.abs(ch1CounterOrbitAngle) > 0.0001 && chamberStage === 'summit' && smoothScroll < 0.095) {
              const ox = _camGoalPos.x - _camGoalTarget.x;
              const oz = _camGoalPos.z - _camGoalTarget.z;
              const cosA = Math.cos(ch1CounterOrbitAngle);
              const sinA = Math.sin(ch1CounterOrbitAngle);
              _camGoalPos.x = _camGoalTarget.x + ox * cosA + oz * sinA;
              _camGoalPos.z = _camGoalTarget.z - ox * sinA + oz * cosA;
            }

            const camDist = _camGoalPos.distanceTo(_camGoalTarget);
            const parallaxScale =
              enterNeuronProgress > 0.05 ||
              portalFlyProgress > 0.12 ||
              researchDiveProgress > 0.12
                ? 0
                : Math.min(1.0, camDist * 0.09);
            const inTransitionDive =
              enterNeuronProgress > 0.05 ||
              portalFlyProgress > 0.12 ||
              researchDiveProgress > 0.12;
            const gyroActiveScale =
              !isReducedMotion &&
              !userOrbitingRef.current &&
              !inTransitionDive &&
              (gyroOffsetRef?.current.x || gyroOffsetRef?.current.y)
                ? 1.0
                : 0.0;
            // Clamped angular parallax (max +-12 deg yaw, +-8 deg pitch on gyro/mobile)
            if (gyroActiveScale > 0 && camDist > 0.2) {
              const yawRad = THREE.MathUtils.clamp(-pointerSmooth.x * 0.209, -0.209, 0.209);
              const pitchRad = THREE.MathUtils.clamp(pointerSmooth.y * 0.14, -0.14, 0.14);
              _vA.subVectors(_camGoalPos, _camGoalTarget);
              _lookEuler.set(pitchRad, yawRad, 0, 'YXZ');
              _vA.applyEuler(_lookEuler);
              _camGoalPos.copy(_camGoalTarget).add(_vA);
            } else {
              _camGoalPos.x += pointerSmooth.x * 0.55 * parallaxScale;
              _camGoalPos.y += pointerSmooth.y * 0.32 * parallaxScale;
            }

            const damp = enterNeuronProgress > 0.05 ? 3.8 : 3.4;
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, damp, delta);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, damp, delta);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, damp, delta);

            controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, damp, delta);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, damp, delta);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, damp, delta);
          }
        }
        controls.update();
      }

      // Position Sunlight near the camera side, higher like a sun, and a bit far & sideways to sculpt textures
      _vA.subVectors(camera.position, controls.target);
      if (_vA.lengthSq() < 0.001) _vA.set(0, 2, 12);
      _vA.normalize();
      _vB.crossVectors(camera.up, _vA);
      if (_vB.lengthSq() > 0.0001) _vB.normalize();
      cameraSunLight.target.position.copy(controls.target);
      cameraSunLight.position
        .copy(controls.target)
        .addScaledVector(_vA, 24)
        .addScaledVector(_vB, -22)
        .addScaledVector(camera.up, 28);
      cameraSunLight.target.updateMatrixWorld();

      // Overlapping crossfade visibility windows eliminate abrupt pop-ins across every chapter seam
      const isSummit = chamberStage === 'summit' || (smoothScroll >= 0.27 && smoothScroll <= 0.328);
      const insideChosenBlock =
        chamberStage === 'summit' &&
        neuralRevealProgress > 0.92 &&
        camera.position.distanceTo(_summitCenter) < (isMobileRef.current ? 1.55 : 0.95);
      controls.maxPolarAngle =
        isMobileRef.current && chamberStage === 'summit' && !insideChosenBlock && neuralRevealProgress < 0.15
          ? Math.PI * 0.485
          : Math.PI;
      volcanicTerrain.root.visible = isSummit && !insideChosenBlock;
      summitChamber.root.visible = isSummit;
      if (summitChamber.root.visible) {
        summitChamber.update(
          elapsed,
          pointerSmooth.x,
          pointerSmooth.y,
          summitExplodeProgress,
          frontWallFade,
          isReducedMotion
        );
        driftChamber.update(
          delta,
          pointerSmooth.x,
          pointerSmooth.y,
          neuralRevealProgress,
          neuralPauseFactor,
          enterNeuronProgress,
          skillPulseNonceRef.current,
          isReducedMotion
        );
      }

      irisChamber.root.visible = chamberStage === 'iris' || (smoothScroll >= 0.272 && smoothScroll <= 0.312);
      if (irisChamber.root.visible) {
        const expIn = THREE.MathUtils.smoothstep(smoothScroll, 0.352, 0.374);
        const expOut = THREE.MathUtils.smoothstep(smoothScroll, 0.415, 0.438);
        const expDrawerFactor = expIn * (1 - expOut);
        irisChamber.update(
          elapsed,
          pointerSmooth.x,
          pointerSmooth.y,
          portalFlyProgress,
          expDrawerFactor,
          hoveredIrisSkill,
          camera.position,
          activeExperienceRoleRef.current
        );
      }

      (scene.background as THREE.Color).setHex(
        isProjectsStage ? 0x0e161f : isResearchStage ? 0x04070c : 0x121417
      );
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.setHex(
          isProjectsStage ? 0x0e161f : isResearchStage ? 0x04070c : 0x121417
        );
        scene.fog.density = isProjectsStage ? 0.022 : isResearchStage ? 0.016 : 0.0115;
      }
      const targetEnv = isProjectsStage ? serverRoomEnvTarget.texture : envTarget.texture;
      if (scene.environment !== targetEnv) {
        scene.environment = targetEnv;
      }
      scene.environmentIntensity = isProjectsStage ? 1.05 : isResearchStage ? 0.12 : 0.42;

      // Smooth CH.04 exposure ramp (reveals LEDs/floor from black on T3->T4; calms exit flare on T4->T5)
      const corridorFadeIn = THREE.MathUtils.smoothstep(smoothScroll, 0.506, 0.548);
      const corridorExitDim = THREE.MathUtils.smoothstep(smoothScroll, 0.625, 0.672);
      const corridorFloorMix = isProjectsStage
        ? THREE.MathUtils.lerp(0.18, 1.0, THREE.MathUtils.smoothstep(smoothScroll, 0.505, 0.532)) *
          (1 - corridorExitDim * 0.82)
        : 1.0;
      renderer.toneMappingExposure = isProjectsStage
        ? THREE.MathUtils.lerp(0.24, 1.35, corridorFadeIn) * (1 - corridorExitDim * 0.36)
        : 0.94;
      if (isProjectsStage) {
        hemiLight.color.setHex(0x6b8ba4);
        hemiLight.groundColor.setHex(0x1b242e);
        hemiLight.intensity = 1.35 * THREE.MathUtils.lerp(0.25, 1.0, corridorFadeIn);
        keyLight.color.setHex(0xcfe4f5);
        keyLight.intensity = 0.9 * THREE.MathUtils.lerp(0.25, 1.0, corridorFadeIn);
        keyLight.position.set(2.5, -40, 8);
        cameraSunLight.intensity = 0.25;
        cyanRim.intensity = 0.22;
        horizonRim.intensity = 0.42;
      } else {
        hemiLight.color.setHex(0x00ffff);
        hemiLight.groundColor.setHex(0x1a2028);
        hemiLight.intensity = 0.65;
        keyLight.color.setHex(0xffffff);
        keyLight.position.set(16, 22, 18);
        keyLight.intensity = isResearchStage ? 0.25 : 0.92;
        cameraSunLight.intensity = isResearchStage ? 0.28 : 1.24;
        cyanRim.intensity = 1.35;
        horizonRim.intensity = 0.78;
      }

      projectStageChamber.root.visible =
        isProjectsStage || (smoothScroll >= 0.655 && smoothScroll <= 0.688);
      if (projectStageChamber.root.visible) {
        projectStageChamber.update(
          elapsed,
          delta,
          pointerSmooth.x,
          pointerSmooth.y,
          activeProjectRef.current,
          isReducedMotion,
          bladeRevealAllowed,
          corridorFloorMix
        );
      }

      researchChamber.root.visible =
        isResearchStage ||
        (smoothScroll >= 0.655 && smoothScroll <= 0.685) ||
        (smoothScroll >= 0.822 && smoothScroll <= 0.862);
      if (researchChamber.root.visible) {
        researchChamber.update(
          elapsed,
          pointerSmooth.x,
          pointerSmooth.y,
          researchDiveProgress,
          activeArticleRef.current,
          hoveredQuantumState,
          reducedMotionQuery.matches,
          isMobileRef.current || isPortraitRef.current,
          researchEnterProgress
        );
      }

      const pedestalVisible =
        chamberStage === 'pedestal' || (smoothScroll >= 0.822 && smoothScroll <= 0.86);
      pedestalChamber.root.visible = pedestalVisible;
      if (pedestalChamber.root.visible) {
        const pedestalEnterProgress = THREE.MathUtils.smoothstep(smoothScroll, 0.822, 0.905);
        pedestalChamber.update(
          elapsed,
          delta,
          pedestalModeRef.current,
          pointerSmooth.x,
          pointerSmooth.y,
          copyRippleNonceRef.current,
          envelopeLaunchNonceRef.current,
          isReducedMotion,
          pedestalEnterProgress
        );
      }

      boxGlowLight.intensity =
        isSummit && !insideChosenBlock ? 6.8 * (1 - summitExplodeProgress * 0.65) : 0;

      skyStars.visible = isSummit && !insideChosenBlock;
      if (skyStars.visible) {
        skyStarMat.opacity = 0.82 + Math.sin(elapsed * 1.45) * 0.12;
        skyStars.rotation.y = elapsed * 0.004;
      }
      motes.visible = !isSummit || smoothScroll >= 0.97;

      // Animate Hyperspace Warp Streaks (Z-tunnel for CH.01->02, downward-curving stream for CH.04->05, Y-shaft for CH.05->06)
      warpStreaks.visible = warpIntensity > 0.02;
      if (warpStreaks.visible) {
        streakMat.opacity = warpIntensity * 0.86;
        const stretch = 0.4 + warpIntensity * 3.8;
        const t45Curve = THREE.MathUtils.smoothstep(smoothScroll, 0.635, 0.705);
        for (let i = 0; i < streakCount; i++) {
          const s = streakData[i];
          const travel = ((elapsed * s.speed + s.offset) % 24) - 12;
          if (horizontalWarp) {
            const curvePitch = Math.PI / 2 - t45Curve * 0.62;
            const curveDropY = t45Curve * (travel * 0.35 - 1.2);
            _dummy.position.set(
              camera.position.x + s.radialX,
              camera.position.y + s.radialY + curveDropY,
              camera.position.z + travel - 8
            );
            _dummy.rotation.set(curvePitch, 0, 0);
          } else {
            _dummy.position.set(
              camera.position.x + s.radialX,
              camera.position.y + travel - 4,
              camera.position.z + s.radialY
            );
            _dummy.rotation.set(0, 0, 0);
          }
          _dummy.scale.set(1, stretch, 1);
          _dummy.updateMatrix();
          warpStreaks.setMatrixAt(i, _dummy.matrix);
        }
        warpStreaks.instanceMatrix.needsUpdate = true;
      }

      motes.rotation.y = Math.sin(elapsed * 0.06) * 0.025;

      if (isProjectsStage && corridorComposer && !isSoftwareGl) {
        corridorComposer.render();
      } else {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    cleanupFns.push(() => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      corridorComposer?.dispose();
      corridorBloomPass?.dispose();

      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pointermove', onWindowPointerMove);
      document.documentElement.removeEventListener('mouseleave', onDocumentMouseLeave);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onCapturePointerDown, { capture: true });
      renderer.domElement.removeEventListener('pointerup', onCanvasPointerUp);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('resize', onResize);

      streakGeo.dispose();
      streakMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      skyStarGeo.dispose();
      skyStarMat.dispose();
    });

    tick();
    loadProgressCbRef.current?.(100, 4);
    })();

    return () => {
      disposed = true;
      for (let i = cleanupFns.length - 1; i >= 0; i--) {
        cleanupFns[i]();
      }
    };
  }, [liteMode]);

  if (liteMode || webglError) {
    const chIdx =
      scrollProgress >= 0.845 && scrollProgress < 0.97
        ? 5
        : scrollProgress >= 0.675
          ? 4
          : scrollProgress >= 0.495
            ? 3
            : scrollProgress >= 0.3
              ? 2
              : scrollProgress >= 0.095
                ? 1
                : 0;
    const glowY = chIdx === 2 ? '36%' : chIdx === 1 ? '28%' : chIdx === 4 ? '38%' : '48%';
    const glowSize = chIdx === 2 ? '52vw 40vh' : chIdx === 3 ? '60vw 44vh' : '58vw 46vh';

    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 overflow-hidden bg-[#090d12] transition-colors duration-700"
      >
        <div
          className="absolute inset-0 transition-all duration-700"
          style={{
            background: `radial-gradient(${glowSize} at 50% ${glowY}, rgba(0, 210, 232, 0.14) 0%, rgba(10, 24, 34, 0.08) 46%, rgba(9, 13, 18, 0) 80%)`,
          }}
        />
        <div
          className="absolute inset-0 opacity-22"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(110, 175, 198, 0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(110, 175, 198, 0.09) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center opacity-22">
          <svg
            viewBox="0 0 420 420"
            className="h-[min(78vw,460px)] w-[min(78vw,460px)] text-[#62c6d8]"
            fill="none"
          >
            <circle cx="210" cy="210" r="168" stroke="currentColor" strokeOpacity="0.32" strokeWidth="1" />
            <circle cx="210" cy="210" r="118" stroke="currentColor" strokeOpacity="0.45" strokeDasharray="6 8" strokeWidth="1" />
            {chIdx === 0 && (
              <polygon points="210,96 312,154 312,266 210,324 108,266 108,154" stroke="currentColor" strokeWidth="1.2" />
            )}
            {chIdx === 1 && (
              <>
                <line x1="110" y1="150" x2="210" y2="210" stroke="currentColor" strokeOpacity="0.5" />
                <line x1="310" y1="150" x2="210" y2="210" stroke="currentColor" strokeOpacity="0.5" />
                <line x1="110" y1="270" x2="210" y2="210" stroke="currentColor" strokeOpacity="0.5" />
                <line x1="310" y1="270" x2="210" y2="210" stroke="currentColor" strokeOpacity="0.5" />
                <circle cx="210" cy="210" r="22" stroke="currentColor" strokeWidth="1.4" />
              </>
            )}
            {chIdx === 2 && (
              <>
                <ellipse cx="210" cy="210" rx="150" ry="52" stroke="currentColor" strokeWidth="1.3" transform="rotate(-14 210 210)" />
                <circle cx="210" cy="210" r="46" fill="#05080d" stroke="currentColor" strokeWidth="1.6" />
              </>
            )}
            {chIdx === 3 && (
              <polygon points="150,90 270,90 330,150 330,270 270,330 150,330 90,270 90,150" stroke="currentColor" strokeWidth="1.2" />
            )}
            {chIdx === 4 && (
              <>
                <ellipse cx="210" cy="210" rx="142" ry="44" stroke="currentColor" strokeWidth="1" transform="rotate(24 210 210)" />
                <ellipse cx="210" cy="210" rx="142" ry="44" stroke="currentColor" strokeWidth="1" transform="rotate(-36 210 210)" />
                <circle cx="210" cy="210" r="14" fill="currentColor" fillOpacity="0.35" />
              </>
            )}
            {chIdx === 5 && (
              <circle cx="210" cy="210" r="64" stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.4" />
            )}
          </svg>
        </div>
      </div>
    );
  }

  return <div ref={mountRef} className="fixed inset-0 z-0 touch-pan-y" />;
};
