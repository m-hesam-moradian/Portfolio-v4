/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  Briefcase,
  Compass,
  Download,
  GripHorizontal,
  Layers,
  Network,
  Radio,
  Rotate3d,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ArticleReaderModal } from './components/ArticleReaderModal';
import { HologramInspectorModal, ScrollCardKind } from './components/HologramInspectorModal';
import { DeFlagIcon, LanguageSwitch, UkFlagIcon } from './components/LanguageSwitch';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProjectShowcaseSlider } from './components/ProjectShowcaseSlider';
import { PWAInstallButton } from './components/PWAInstallButton';
import { QuantumBootLoader } from './components/QuantumBootLoader';
import { DETAILED_CHAMBERS } from './data/portfolioSections';
import { getLocalizedResume, LocaleCode } from './data/resume';
import { useGyroscope } from './hooks/useGyroscope';
import { PedestalMode } from './three/detailedChambers';
import { ObsidianCyanScene } from './three/ObsidianCyanScene';
import { ambientAudio } from './utils/ambientAudio';
import { ScrambleText } from './utils/scrambleText';

const CHAMBER_ICONS = [Box, Network, Briefcase, Layers, BookOpen, Radio] as const;

const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

interface ScrollCardState {
  activeCard: ScrollCardKind | null;
  revealAmount: number;
  enterT: number;
  exitT: number;
}

function getProjectsHudReveal(progress: number): number {
  // CH.04 // PROJECTS — DIGITAL INFRASTRUCTURE (0.520 -> 0.628)
  if (progress < 0.52 || progress > 0.628) return 0;
  const enterT = smoothstep(0.52, 0.552, progress);
  const exitT = smoothstep(0.604, 0.628, progress);
  return enterT * (1 - exitT);
}

function getScrollCardState(progress: number): ScrollCardState {
  // CH.02 // ABOUT ME (0.140 -> 0.215)
  if (progress >= 0.14 && progress <= 0.215) {
    const enterT = smoothstep(0.14, 0.162, progress);
    const exitT = smoothstep(0.194, 0.215, progress);
    return {
      activeCard: 'about',
      revealAmount: enterT * (1 - exitT),
      enterT,
      exitT,
    };
  }

  // CH.03 // EXPERIENCE ONLY (0.352 -> 0.438)
  if (progress >= 0.352 && progress <= 0.438) {
    const enterT = smoothstep(0.352, 0.374, progress);
    const exitT = smoothstep(0.415, 0.438, progress);
    return {
      activeCard: 'experience',
      revealAmount: enterT * (1 - exitT),
      enterT,
      exitT,
    };
  }

  // CH.05 // QUANTUM KNOWLEDGE & ARTICLES (0.708 -> 0.795)
  if (progress >= 0.708 && progress <= 0.795) {
    const enterT = smoothstep(0.708, 0.733, progress);
    const exitT = smoothstep(0.772, 0.795, progress);
    return {
      activeCard: 'research',
      revealAmount: enterT * (1 - exitT),
      enterT,
      exitT,
    };
  }

  // CH.06 // CONTACT (0.872 -> 0.945)
  if (progress >= 0.872 && progress <= 0.945) {
    const enterT = smoothstep(0.872, 0.896, progress);
    const exitT = smoothstep(0.925, 0.945, progress);
    return {
      activeCard: 'contact',
      revealAmount: enterT * (1 - exitT),
      enterT,
      exitT,
    };
  }

  return { activeCard: null, revealAmount: 0, enterT: 0, exitT: 0 };
}

export default function App() {
  const [scrollProgress, setScrollProgress] = useState(0);
  const [activeChamberIdx, setActiveChamberIdx] = useState(0);
  const [warpIntensity, setWarpIntensity] = useState(0);
  const [teleportFlash, setTeleportFlash] = useState(0);
  const [blackoutFlash, setBlackoutFlash] = useState(0);
  const [isOrbiting, setIsOrbiting] = useState(false);
  const [pedestalMode, setPedestalMode] = useState<PedestalMode>('email');
  const [cameraResetNonce, setCameraResetNonce] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const gyro = useGyroscope();
  const [hudHidden, setHudHidden] = useState(false);
  const [utilsOpen, setUtilsOpen] = useState(false);
  const [liteMode, setLiteMode] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('portfolio_lite_mode');
      if (saved === '1') return true;
      if (saved === '0') return false;
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const lowMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
      const lowCores = navigator.hardwareConcurrency;
      return Boolean(reduced || (typeof lowMem === 'number' && lowMem <= 2) || (typeof lowCores === 'number' && lowCores <= 2));
    } catch {
      return false;
    }
  });
  const [mobileLookMode, setMobileLookMode] = useState(false);
  const [lookHintHighlighted, setLookHintHighlighted] = useState(false);
  const [showSwipeNotif, setShowSwipeNotif] = useState(false);
  const swipeHintTimerRef = useRef<number | null>(null);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadStageIdx, setLoadStageIdx] = useState(0);
  const [loaderDone, setLoaderDone] = useState(false);
  const [locale, setLocale] = useState<LocaleCode>(() => {
    try {
      const saved = window.localStorage.getItem('portfolio_lang');
      return saved === 'de' ? 'de' : 'en';
    } catch {
      return 'en';
    }
  });
  const lastLoopWrapRef = useRef(0);
  const jumpAnimRef = useRef<number | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [cvModalOpen, setCvModalOpen] = useState(false);
  const [activeProjectIdx, setActiveProjectIdx] = useState(0);
  const [activeArticleIdx, setActiveArticleIdx] = useState(0);
  const [readingArticleIdx, setReadingArticleIdx] = useState<number | null>(null);
  const [skillPulseNonce, setSkillPulseNonce] = useState(0);
  const [activeExperienceRole, setActiveExperienceRole] = useState<number | null>(null);
  const [hoveredExperienceRole, setHoveredExperienceRole] = useState<number | null>(null);
  const [copyRippleNonce, setCopyRippleNonce] = useState(0);
  const [envelopeLaunchNonce, setEnvelopeLaunchNonce] = useState(0);

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      window.localStorage.setItem('portfolio_lang', locale);
    } catch {
      // Ignore storage access restrictions
    }
  }, [locale]);

  const handleChangeLocale = useCallback((nextLocale: LocaleCode) => {
    setLocale((prev) => {
      if (prev !== nextLocale) ambientAudio.playPulse();
      return nextLocale;
    });
  }, []);

  const handleToggleLiteMode = useCallback(() => {
    ambientAudio.playPulse();
    setLiteMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('portfolio_lite_mode', next ? '1' : '0');
      } catch {
        // Ignore storage restrictions
      }
      if (next) {
        setMobileLookMode(false);
      }
      return next;
    });
  }, []);

  const cancelJumpAnimation = useCallback(() => {
    if (jumpAnimRef.current !== null) {
      cancelAnimationFrame(jumpAnimRef.current);
      jumpAnimRef.current = null;
    }
  }, []);

  useEffect(() => {
    let raf = 0;
    const syncScroll = () => {
      raf = 0;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));

      // Seamless infinite loop: once sky descent lands right at Stage 1 (>= 0.995), wrap back to top
      if (progress >= 0.995 && Date.now() - lastLoopWrapRef.current > 700) {
        lastLoopWrapRef.current = Date.now();
        cancelJumpAnimation();
        window.scrollTo({ top: 1, behavior: 'auto' });
        setScrollProgress(1 / maxScroll);
        return;
      }

      setScrollProgress(progress);
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(syncScroll);
    };

    const onUserInterrupt = () => {
      cancelJumpAnimation();
    };

    syncScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', syncScroll, { passive: true });
    window.addEventListener('wheel', onUserInterrupt, { passive: true });
    window.addEventListener('touchstart', onUserInterrupt, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', syncScroll);
      window.removeEventListener('wheel', onUserInterrupt);
      window.removeEventListener('touchstart', onUserInterrupt);
      if (raf) cancelAnimationFrame(raf);
      cancelJumpAnimation();
    };
  }, [cancelJumpAnimation]);

  useEffect(() => {
    ambientAudio.start(false);
    const unlockAudio = () => {
      ambientAudio.resumeFromGesture();
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    window.addEventListener('wheel', unlockAudio, { passive: true });
    window.addEventListener('touchstart', unlockAudio, { passive: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCvModalOpen(false);
        setUtilsOpen(false);
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setHudHidden((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      window.removeEventListener('wheel', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
      window.removeEventListener('keydown', onKeyDown);
      ambientAudio.dispose();
    };
  }, []);

  const handleTelemetryUpdate = useCallback(
    (chamberIdx: number, warp: number, teleport: number, orbiting: boolean, blackout = 0) => {
      setActiveChamberIdx((prev) => {
        if (prev !== chamberIdx) ambientAudio.playPulse();
        return chamberIdx;
      });
      setWarpIntensity(warp);
      setTeleportFlash(teleport);
      setBlackoutFlash(blackout);
      setIsOrbiting(orbiting);
    },
    []
  );

  // Smooth cubic-eased scroll glide when clicking capsule chapter buttons (01..05)
  const handleJumpChamber = useCallback(
    (idx: number) => {
      const ch = DETAILED_CHAMBERS[idx];
      if (!ch) return;
      ambientAudio.playPulse();
      cancelJumpAnimation();

      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const startY = window.scrollY;
      const targetY = ch.scrollAt * maxScroll;
      const distance = Math.abs(targetY - startY);
      const fraction = distance / maxScroll;
      const durationMs = Math.max(1600, Math.min(3500, 1450 + fraction * 2250));
      const startTime = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / durationMs);
        const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        window.scrollTo({ top: startY + (targetY - startY) * eased, behavior: 'auto' });
        if (t < 1) {
          jumpAnimRef.current = requestAnimationFrame(step);
        } else {
          jumpAnimRef.current = null;
        }
      };

      setMobileLookMode(false);
      setLookHintHighlighted(false);
      setShowSwipeNotif(false);
      setCameraResetNonce((n) => n + 1);
      jumpAnimRef.current = requestAnimationFrame(step);
    },
    [cancelJumpAnimation]
  );

  // Smooth ~1.2s eased fly-back to CH.01 top (instant when prefers-reduced-motion is active)
  const handleReturnToTop = useCallback(() => {
    ambientAudio.playPulse();
    cancelJumpAnimation();
    setMobileLookMode(false);
    setLookHintHighlighted(false);
    setShowSwipeNotif(false);
    setCameraResetNonce((n) => n + 1);

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    const startY = window.scrollY;
    if (startY <= 2) return;
    const durationMs = 1200;
    const startTime = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      window.scrollTo({ top: startY * (1 - eased), behavior: 'auto' });
      if (t < 1) {
        jumpAnimRef.current = requestAnimationFrame(step);
      } else {
        jumpAnimRef.current = null;
      }
    };
    jumpAnimRef.current = requestAnimationFrame(step);
  }, [cancelJumpAnimation]);

  // Accessible keyboard chapter stepping (ArrowUp/ArrowDown, PageUp/PageDown)
  useEffect(() => {
    const onChapterKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (cvModalOpen || readingArticleIdx !== null) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.getAttribute('role') === 'slider')
      ) {
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        const nextIdx = Math.min(DETAILED_CHAMBERS.length - 1, activeChamberIdx + 1);
        if (nextIdx !== activeChamberIdx) {
          e.preventDefault();
          handleJumpChamber(nextIdx);
        }
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        const prevIdx = Math.max(0, activeChamberIdx - 1);
        if (prevIdx !== activeChamberIdx) {
          e.preventDefault();
          handleJumpChamber(prevIdx);
        }
      }
    };
    window.addEventListener('keydown', onChapterKey);
    return () => window.removeEventListener('keydown', onChapterKey);
  }, [activeChamberIdx, cvModalOpen, handleJumpChamber, readingArticleIdx]);

  // Detect horizontal touch swipe attempts on mobile to illuminate Look-Around button & explain scroll vs 3D look
  useEffect(() => {
    let startX = 0;
    let startY = 0;
    let tracking = false;
    let triggeredThisGesture = false;

    const clearTimer = () => {
      if (swipeHintTimerRef.current !== null) {
        window.clearTimeout(swipeHintTimerRef.current);
        swipeHintTimerRef.current = null;
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (
        !loaderDone ||
        mobileLookMode ||
        cvModalOpen ||
        readingArticleIdx !== null ||
        window.innerWidth >= 768 ||
        e.touches.length !== 1
      ) {
        tracking = false;
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        target.closest(
          'button, a, input, textarea, select, [role="slider"], [role="dialog"], [data-project-carousel="true"], [data-quantum-hud="true"], [data-scroll-card="true"]'
        )
      ) {
        tracking = false;
        return;
      }
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      tracking = true;
      triggeredThisGesture = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!tracking || triggeredThisGesture || e.touches.length !== 1) return;
      const dx = Math.abs(e.touches[0].clientX - startX);
      const dy = Math.abs(e.touches[0].clientY - startY);
      if (dx > 28 && dx > dy * 1.55) {
        triggeredThisGesture = true;
        tracking = false;
        setLookHintHighlighted(true);
        setShowSwipeNotif(true);
        clearTimer();
        swipeHintTimerRef.current = window.setTimeout(() => {
          setShowSwipeNotif(false);
          setLookHintHighlighted(false);
        }, 5500);
      } else if (dy > 24 && dy > dx * 1.4) {
        // Native vertical scroll gesture — stop tracking this touch
        tracking = false;
      }
    };

    const onTouchEnd = () => {
      tracking = false;
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      clearTimer();
    };
  }, [cvModalOpen, loaderDone, mobileLookMode, readingArticleIdx]);

  const handleToggleMobileLook = useCallback(() => {
    ambientAudio.playPulse();
    if (swipeHintTimerRef.current !== null) {
      window.clearTimeout(swipeHintTimerRef.current);
      swipeHintTimerRef.current = null;
    }
    setShowSwipeNotif(false);
    setLookHintHighlighted(false);
    setMobileLookMode((prev) => {
      if (prev) {
        setCameraResetNonce((n) => n + 1);
      }
      return !prev;
    });
  }, []);

  const scrubToClientY = useCallback(
    (clientY: number) => {
      const rail = railRef.current;
      if (!rail) return;
      const rect = rail.getBoundingClientRect();
      if (rect.height <= 0) return;
      cancelJumpAnimation();
      const ratio = Math.min(0.992, Math.max(0, (clientY - rect.top) / rect.height));
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo({ top: ratio * maxScroll, behavior: 'auto' });
      setScrollProgress(ratio);
    },
    [cancelJumpAnimation]
  );

  const handleToggleSound = useCallback(() => {
    const next = ambientAudio.toggle();
    setSoundEnabled(next);
  }, []);

  const resume = useMemo(() => getLocalizedResume(locale), [locale]);

  useEffect(() => {
    const syncFromHash = () => {
      const match = window.location.hash.match(/^#\/knowledge\/([^/?#]+)/i);
      if (!match) return;
      const articles = getLocalizedResume('en').research;
      const idx = articles.findIndex((a) => a.id.toLowerCase() === match[1].toLowerCase());
      if (idx >= 0) {
        setActiveArticleIdx(idx);
        setReadingArticleIdx(idx);
      }
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  const handleSelectArticle = useCallback((idx: number) => {
    ambientAudio.playPulse();
    setActiveArticleIdx(idx);
  }, []);

  const handleOpenArticleReader = useCallback((idx: number) => {
    ambientAudio.playPulse();
    setActiveArticleIdx(idx);
    setReadingArticleIdx(idx);
    const article = getLocalizedResume('en').research[idx];
    if (article && window.location.hash !== `#/knowledge/${article.id}`) {
      window.history.replaceState(null, '', `#/knowledge/${article.id}`);
    }
  }, []);

  const handleCloseArticleReader = useCallback(() => {
    ambientAudio.playPulse();
    setReadingArticleIdx(null);
    if (window.location.hash.startsWith('#/knowledge/')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  const handleSelectProject = useCallback((idx: number) => {
    ambientAudio.playPulse();
    setActiveProjectIdx(idx);
  }, []);

  const handleLoadProgress = useCallback((pct: number, stageIdx: number) => {
    setLoadProgress(pct);
    setLoadStageIdx(stageIdx);
  }, []);

  const handleLoaderComplete = useCallback(() => {
    setLoaderDone(true);
  }, []);

  const activeChamber = resume.chambers[activeChamberIdx] ?? resume.chambers[0];
  const cardState = getScrollCardState(scrollProgress);
  const projectsReveal = getProjectsHudReveal(scrollProgress);
  const genesisCvOpacity = scrollProgress < 0.042 ? 1 - smoothstep(0.014, 0.042, scrollProgress) : 0;

  return (
    <div className="relative bg-[#121417] text-[#FFFFFF]">
      {!loaderDone && (
        <QuantumBootLoader
          loadProgress={loadProgress}
          loadStageIdx={loadStageIdx}
          locale={locale}
          onComplete={handleLoaderComplete}
        />
      )}

      {/* Full-Viewport Obsidian & Pure Cyan 3D Engine (auto-falls back to calm 2D stage in Lite/non-WebGL mode) */}
      <ObsidianCyanScene
        scrollProgress={scrollProgress}
        pedestalMode={pedestalMode}
        cameraResetNonce={cameraResetNonce}
        activeProjectIdx={activeProjectIdx}
        activeArticleIdx={activeArticleIdx}
        skillPulseNonce={skillPulseNonce}
        activeExperienceRole={hoveredExperienceRole ?? activeExperienceRole}
        copyRippleNonce={copyRippleNonce}
        envelopeLaunchNonce={envelopeLaunchNonce}
        mobileLookMode={mobileLookMode}
        liteMode={liteMode}
        gyroOffsetRef={gyro.offsetRef}
        onSelectArticle={handleSelectArticle}
        onOpenArticle={handleOpenArticleReader}
        onSelectProject={handleSelectProject}
        onLoadProgress={handleLoadProgress}
        onTelemetryUpdate={handleTelemetryUpdate}
      />

      {/* Sleek Mobile-Only 2px Glowing Cyan Top Progress Hairline */}
      {!hudHidden && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-0 inset-x-0 z-50 h-[2px] bg-[#00FFFF]/15 md:hidden"
        >
          <div
            className="h-full bg-[#00FFFF] shadow-[0_0_10px_#00FFFF]"
            style={{ width: `${Math.min(100, Math.max(0, scrollProgress * 100)).toFixed(2)}%` }}
          />
        </div>
      )}

      {/* Subtle Obsidian-Teal Warp Edge Veil */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10 bg-[#052a33]"
        style={{ opacity: warpIntensity * 0.045, transition: 'opacity 90ms linear' }}
      />

      {/* Soft Cool-Cyan Warp Crossfade Veil (smooth, glare-free transitions across chapters) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-40"
        style={{
          opacity: teleportFlash,
          background:
            'radial-gradient(circle at center, rgba(14, 118, 138, 0.56) 0%, rgba(6, 26, 38, 0.84) 55%, rgba(4, 8, 14, 0.95) 100%)',
        }}
      />

      {/* Pure Black Event-Horizon Dive Veil (T3 -> T4 black hole swallow & fade-up into CH.04) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-40 bg-[#000000]"
        style={{ opacity: blackoutFlash }}
      />

      {/* Minimal Edge HUD Overlay */}
      {!hudHidden && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-5 md:p-7">
          {/* Top Row: Clean Chapter Stamp Left, Crisp Identity & Flag Language Toggle Right */}
          <div className="flex items-start justify-between gap-2 sm:gap-6 pr-2 sm:pr-10 md:pr-12">
            <div className="space-y-0.5 min-w-0 flex-1">
              <p className="font-mono-hud text-[11px] sm:text-xs font-medium tracking-wider sm:tracking-widest text-[#FFFFFF] truncate">
                <ScrambleText text={activeChamber.hudTitle} durationMs={350} />
              </p>
              <p className="font-mono-hud text-[9.5px] sm:text-[10px] tracking-wider text-[#00FFFF] truncate">
                <ScrambleText text={activeChamber.sectionTag} durationMs={350} />
              </p>
            </div>

            <div className="relative flex flex-col items-end gap-1.5 sm:gap-2 shrink-0">
              <div className="flex items-center gap-2">
                {/* Consolidated Single Controls Button (Language, Audio, 3D/2D Mode, Reset, Install) */}
                <button
                  type="button"
                  aria-expanded={utilsOpen}
                  aria-label={locale === 'de' ? 'Einstellungen' : 'Controls'}
                  onClick={() => {
                    ambientAudio.playPulse();
                    setUtilsOpen((prev) => !prev);
                  }}
                  className={`pointer-events-auto inline-flex min-h-[36px] items-center gap-2 rounded-full border px-3 py-1.5 font-mono-hud text-[10px] tracking-[0.14em] transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#00FFFF] ${
                    utilsOpen
                      ? 'border-[#00FFFF]/80 bg-[#07202b]/92 text-[#E8FFFF] shadow-[0_0_18px_rgba(0,229,255,0.22)]'
                      : 'border-white/15 bg-[#090F16]/82 text-[#CBD9E5] hover:border-[#00FFFF]/55 hover:text-[#FFFFFF] backdrop-blur-[8px]'
                  }`}
                >
                  {utilsOpen ? (
                    <X className="h-3.5 w-3.5 text-[#00FFFF]" />
                  ) : (
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[#00FFFF]" />
                  )}
                  <span className="hidden sm:inline">
                    {locale === 'de' ? 'MENÜ' : 'CONTROLS'}
                  </span>
                </button>
              </div>

              {/* Consolidated Secondary Utilities Drawer */}
              {utilsOpen && (
                <div
                  role="dialog"
                  aria-label={locale === 'de' ? 'Ansicht und Optionen' : 'View and utilities'}
                  className="pointer-events-auto absolute top-[44px] right-0 z-50 w-[238px] rounded-2xl border border-[#00FFFF]/28 bg-[#070D14]/95 p-3.5 backdrop-blur-[14px] shadow-[0_18px_48px_rgba(0,0,0,0.85)] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                    <span className="font-mono-hud text-[9.5px] tracking-[0.16em] text-[#9BB0C2]">
                      {locale === 'de' ? 'SPRACHE' : 'LANGUAGE'}
                    </span>
                    <LanguageSwitch locale={locale} onChange={handleChangeLocale} />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-hud text-[9.5px] tracking-[0.16em] text-[#9BB0C2]">
                      {locale === 'de' ? 'AUDIO' : 'SOUND'}
                    </span>
                    <button
                      type="button"
                      onClick={handleToggleSound}
                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-white/15 bg-[#0C1620] px-2.5 py-1 font-mono-hud text-[9.5px] tracking-wider text-[#E0EFF8] hover:border-[#00FFFF]/60 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {soundEnabled ? (
                        <Volume2 className="h-3.5 w-3.5 text-[#00FFFF]" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5 text-[#8A929A]" />
                      )}
                      <span>{soundEnabled ? resume.ui.audioOn : resume.ui.audioOff}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-hud text-[9.5px] tracking-[0.16em] text-[#9BB0C2]">
                      {locale === 'de' ? 'GRAFIK' : 'GRAPHICS'}
                    </span>
                    <button
                      type="button"
                      aria-pressed={liteMode}
                      onClick={handleToggleLiteMode}
                      className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono-hud text-[9.5px] tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                        liteMode
                          ? 'border-[#00FFFF]/65 bg-[#082530] text-[#D8FFFF]'
                          : 'border-white/15 bg-[#0C1620] text-[#E0EFF8] hover:border-[#00FFFF]/60'
                      }`}
                    >
                      <Sparkles className="h-3 w-3 text-[#00FFFF]" />
                      <span>{liteMode ? '2D LITE' : '3D FULL'}</span>
                    </button>
                  </div>

                  {gyro.supported && !liteMode && (
                    <div className="flex items-center justify-between gap-2 md:hidden">
                      <span className="font-mono-hud text-[9.5px] tracking-[0.16em] text-[#9BB0C2]">
                        {locale === 'de' ? 'GYRO' : 'GYRO'}
                      </span>
                      <button
                        type="button"
                        aria-pressed={gyro.enabled}
                        onClick={() => {
                          ambientAudio.playPulse();
                          void gyro.toggle();
                        }}
                        className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 py-1 font-mono-hud text-[9.5px] tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                          gyro.enabled
                            ? 'border-[#00FFFF]/80 bg-[#082c38] text-[#E6FFFF] shadow-[0_0_12px_rgba(0,255,255,0.28)]'
                            : 'border-white/15 bg-[#0C1620] text-[#CBD9E5] hover:border-[#00FFFF]/60'
                        }`}
                      >
                        <Rotate3d className="h-3.5 w-3.5 text-[#00FFFF]" />
                        <span>
                          {gyro.permissionState === 'denied'
                            ? locale === 'de'
                              ? 'BLOCKIERT'
                              : 'BLOCKED'
                            : gyro.enabled
                              ? locale === 'de'
                                ? 'AN'
                                : 'ACTIVE'
                              : locale === 'de'
                                ? 'AUS'
                                : 'OFF'}
                        </span>
                      </button>
                    </div>
                  )}

                  {isOrbiting && !mobileLookMode && !liteMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setCameraResetNonce((n) => n + 1);
                        setUtilsOpen(false);
                      }}
                      className="w-full min-h-[34px] rounded-full border border-[#00FFFF]/40 bg-[#0A1822] px-3 py-1 font-mono-hud text-[9.5px] tracking-[0.14em] text-[#D8FFFF] hover:border-[#00FFFF] transition-colors cursor-pointer"
                    >
                      {resume.ui.resetView}
                    </button>
                  )}

                  <div className="flex justify-end pt-0.5 empty:hidden">
                    <PWAInstallButton locale={locale} />
                  </div>
                </div>
              )}

              {/* Mobile-Only 3D Look-Around & GYRO Controls */}
              {!liteMode && (
                <div className="relative flex flex-col items-end gap-1.5 md:hidden">
                  <div className="flex items-center gap-1.5">
                    {gyro.supported && (
                      <button
                        type="button"
                        aria-pressed={gyro.enabled}
                        aria-label={gyro.enabled ? 'Disable gyroscope parallax' : 'Enable gyroscope parallax'}
                        onClick={() => {
                          ambientAudio.playPulse();
                          void gyro.toggle();
                        }}
                        className={`pointer-events-auto inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-2.5 py-1 font-mono-hud text-[9.5px] font-medium tracking-[0.14em] transition-all duration-200 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#00FFFF] ${
                          gyro.enabled
                            ? 'border border-[#00FFFF]/85 bg-[#072632]/95 text-[#D8FFFF] shadow-[0_0_14px_rgba(0,255,255,0.32)]'
                            : 'border border-white/14 bg-[#0D1218]/92 text-[#A8BCC9] hover:border-[#00FFFF]/60'
                        }`}
                      >
                        <Rotate3d className="w-3.5 h-3.5 text-[#00FFFF]" />
                        <span>{gyro.enabled ? 'GYRO' : 'GYRO OFF'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      aria-pressed={mobileLookMode}
                      onClick={handleToggleMobileLook}
                      className={`pointer-events-auto inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 py-1 font-mono-hud text-[9.5px] font-medium tracking-[0.16em] transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00FFFF] ${
                        mobileLookMode
                          ? 'bg-gradient-to-b from-[#3BFFFF] via-[#00E4F2] to-[#00A8BD] text-[#04131B] shadow-[0_0_18px_rgba(0,255,255,0.65),inset_2px_2px_4px_rgba(0,48,60,0.35),inset_-2px_-2px_4px_rgba(255,255,255,0.55)]'
                          : lookHintHighlighted
                            ? 'border border-[#00FFFF] bg-[#06242E] text-[#00FFFF] shadow-[0_0_22px_rgba(0,255,255,0.8)] animate-pulse'
                            : 'border border-white/14 bg-[#0D1218]/92 text-[#A8BCC9] shadow-[6px_8px_18px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-[#00FFFF]/60 hover:text-[#E6FFFF]'
                      }`}
                    >
                      <Compass
                        className={`w-3.5 h-3.5 ${mobileLookMode ? 'text-[#04131B]' : 'text-[#00FFFF]'}`}
                        strokeWidth={2.2}
                      />
                      <span>
                        {mobileLookMode
                          ? locale === 'de'
                            ? 'UMSCHAU AN'
                            : 'LOOK ON'
                          : locale === 'de'
                            ? 'UMSCHAU'
                            : 'LOOK 3D'}
                      </span>
                    </button>
                  </div>

                  {/* Horizontal-Swipe Guidance Notification Pointing Up at the Lit-Up Look Button */}
                  {showSwipeNotif && !mobileLookMode && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="pointer-events-auto relative mt-2.5 w-[248px] rounded-xl border border-[#00FFFF]/75 bg-[#07121A]/96 p-3 text-left shadow-[0_12px_32px_rgba(0,0,0,0.88),0_0_24px_rgba(0,255,255,0.28)]"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute -top-1.5 right-6 h-3 w-3 rotate-45 border-l border-t border-[#00FFFF]/75 bg-[#07121A]"
                      />
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <p className="font-mono-hud text-[9.5px] font-semibold tracking-[0.18em] text-[#00FFFF]">
                            {locale === 'de' ? 'VERTIKAL SCROLLEN' : 'SCROLL DOWN TO MOVE'}
                          </p>
                          <p className="text-[11px] leading-snug text-[#DCEAF2]">
                            {locale === 'de'
                              ? 'Scrolle nach unten, um die Kapitel zu wechseln — oder tippe oben auf „UMSCHAU“, um dich frei umzusehen.'
                              : 'You need to scroll down to move through the world — unless you want to look around, tap this button above.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={resume.ui.closeModal}
                          onClick={() => {
                            setShowSwipeNotif(false);
                            setLookHintHighlighted(false);
                          }}
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#8A929A] hover:text-[#FFFFFF] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Elegant Cosmic Horizon Scroll Prompt at Top-Center Sky */}
          {scrollProgress < 0.032 && !mobileLookMode && (
            <div
              aria-hidden="true"
              style={{ opacity: genesisCvOpacity }}
              className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-[max(106px,calc(env(safe-area-inset-top)+98px))] sm:top-7 flex items-center gap-2.5 sm:gap-3"
            >
              <span className="hidden sm:block h-[1px] w-10 bg-gradient-to-r from-transparent to-[#00FFFF]/55" />
              <div className="inline-flex items-center gap-2.5 rounded-full border border-[#00FFFF]/25 bg-[#070D14]/88 px-3.5 py-1.5 shadow-[0_6px_24px_rgba(0,0,0,0.55),0_0_20px_rgba(0,255,255,0.12)]">
                <span className="relative flex h-4 w-2.5 items-center justify-center rounded-full border border-[#00FFFF]/75">
                  <span className="scroll-bead-drop h-1.5 w-[2px] rounded-full bg-[#00FFFF] shadow-[0_0_6px_#00FFFF]" />
                </span>
                <span className="font-mono-hud text-[9px] sm:text-[10px] font-medium tracking-[0.22em] sm:tracking-[0.26em] text-[#E6FFFF] whitespace-nowrap drop-shadow-[0_0_10px_rgba(0,255,255,0.4)]">
                  {resume.ui.scrollToExplore}
                </span>
              </div>
              <span className="hidden sm:block h-[1px] w-10 bg-gradient-to-l from-transparent to-[#00FFFF]/55" />
            </div>
          )}

          {/* Mobile Active 3D Look Mode Banner (one-tap return to scroll mode) */}
          {mobileLookMode && (
            <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[max(74px,calc(env(safe-area-inset-bottom)+66px))] md:hidden">
              <button
                type="button"
                onClick={handleToggleMobileLook}
                className="pointer-events-auto inline-flex min-h-[38px] items-center gap-2 rounded-full border border-[#00FFFF]/80 bg-[#051822]/92 px-4 py-1.5 font-mono-hud text-[10px] font-medium tracking-[0.16em] text-[#D8FFFF] shadow-[0_10px_28px_rgba(0,0,0,0.8),0_0_18px_rgba(0,255,255,0.3)] cursor-pointer whitespace-nowrap"
              >
                <Compass className="h-3.5 w-3.5 text-[#00FFFF]" strokeWidth={2.2} />
                <span>
                  {locale === 'de'
                    ? '3D-ANSICHT · TIPPEN ZUM SCROLLEN'
                    : 'DRAG TO LOOK · TAP TO SCROLL'}
                </span>
              </button>
            </div>
          )}

          {/* CH.01 Hero Identity Lockup + Compact Rounded Download CV Pill */}
          {genesisCvOpacity > 0.02 && !mobileLookMode && (
            <div
              style={{ opacity: genesisCvOpacity }}
              className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[max(104px,calc(env(safe-area-inset-bottom)+94px))] sm:bottom-[110px] flex flex-col items-center justify-center gap-2.5 sm:gap-3 px-3 text-center"
            >
              <div className="pointer-events-auto space-y-1 drop-shadow-[0_2px_14px_rgba(0,0,0,0.92)]">
                <h1 className="font-display-hud text-[19px] sm:text-[23px] font-semibold tracking-tight text-[#FFFFFF] leading-tight whitespace-nowrap">
                  {resume.identity.name}
                </h1>
                <p className="font-mono-hud text-[9.5px] sm:text-[11px] tracking-[0.14em] text-[#A8F3FF] uppercase whitespace-nowrap">
                  {locale === 'de'
                    ? 'Fullstack KI-Entwickler · PyTorch / XAI / Next.js'
                    : 'Fullstack AI Developer · PyTorch / XAI / Next.js'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  ambientAudio.playPulse();
                  setCvModalOpen(true);
                }}
                className="group pointer-events-auto relative inline-flex items-center justify-center rounded-full p-[1.5px] overflow-hidden bg-[#00FFFF]/25 shadow-[0_8px_24px_rgba(0,0,0,0.78),0_0_20px_rgba(0,255,255,0.22)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(0,0,0,0.88),0_0_32px_rgba(0,255,255,0.44)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00FFFF]"
              >
                {/* Rotating Conic Cyan Laser Border */}
                <span
                  aria-hidden="true"
                  className="cv-border-spin pointer-events-none absolute left-1/2 top-1/2 h-[240px] w-[240px] rounded-full"
                  style={{
                    background:
                      'conic-gradient(from 0deg, transparent 0deg, transparent 215deg, rgba(0,255,255,0.45) 265deg, #00FFFF 305deg, #D8FFFF 335deg, rgba(0,255,255,0.35) 352deg, transparent 360deg)',
                  }}
                />

                {/* Compact Inner Obsidian-Cyan Pill */}
                <span className="relative z-10 inline-flex items-center gap-2 overflow-hidden rounded-full bg-[#081018]/96 px-3.5 py-1.5 whitespace-nowrap shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                  {/* Subtle Internal Light Sweep */}
                  <span
                    aria-hidden="true"
                    className="cv-shimmer-bar pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-transparent via-[#00FFFF]/18 to-transparent"
                  />

                  <span className="relative z-10 flex h-5 w-5 sm:h-6 sm:w-6 shrink-0 items-center justify-center rounded-full bg-[#00FFFF] text-[#050C16] shadow-[0_0_12px_rgba(0,255,255,0.6)] transition-transform duration-300 group-hover:scale-110">
                    <Download className="w-3 h-3 stroke-[2.4]" />
                  </span>

                  <span className="relative z-10 font-display-hud text-[11px] sm:text-xs font-medium tracking-wide text-[#FFFFFF] whitespace-nowrap shrink-0 leading-none group-hover:text-[#D8FFFF] transition-colors">
                    {resume.ui.downloadCv}
                  </span>

                  <span className="relative z-10 inline-flex items-center justify-center rounded-full border border-[#00FFFF]/40 bg-[#00FFFF]/10 px-2 py-0.5 font-mono-hud text-[8.5px] leading-none tracking-wider text-[#00FFFF] whitespace-nowrap shrink-0">
                    EN&nbsp;/&nbsp;DE
                  </span>
                </span>
              </button>
            </div>
          )}

          {/* Bottom Row: Clean Centered Chapter Dock + Subtle Progress Readout */}
          <div className="relative flex items-center justify-end gap-2">
            {/* Centered Minimal Dark Neumorphic Pill Dock (01..06 Icon Switcher) */}
            <nav
              aria-label="Chapter Navigation"
              className="pointer-events-auto select-none absolute left-1/2 -translate-x-1/2 bottom-0 inline-flex items-center gap-1 min-[400px]:gap-1.5 sm:gap-2 rounded-full border border-white/[0.07] bg-[#0D1218]/92 px-1.5 min-[400px]:px-2 py-1 min-[400px]:py-1.5 shadow-[8px_10px_22px_rgba(0,0,0,0.84),-3px_-3px_10px_rgba(255,255,255,0.045),inset_0_1px_0_rgba(255,255,255,0.06)]"
            >
              {DETAILED_CHAMBERS.map((ch, idx) => {
                const isActive = idx === activeChamberIdx;
                const Icon = CHAMBER_ICONS[idx] ?? Box;
                const localizedCh = resume.chambers[idx] ?? ch;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => handleJumpChamber(idx)}
                    aria-label={`${localizedCh.hudTitle} (${localizedCh.sectionTag})`}
                    title={localizedCh.hudTitle}
                    className={`relative flex h-8 w-8 min-[400px]:h-9 min-[400px]:w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00FFFF] ${
                      isActive
                        ? 'bg-gradient-to-b from-[#3BFFFF] via-[#00E4F2] to-[#00A8BD] text-[#04131B] shadow-[0_2px_10px_rgba(0,255,255,0.38),inset_2px_2px_5px_rgba(0,48,60,0.38),inset_-2px_-2px_5px_rgba(255,255,255,0.55)]'
                        : 'text-[#7C8B99] hover:text-[#D8F8FF]'
                    }`}
                  >
                    <Icon
                      className="w-[15px] h-[15px] sm:w-[17px] sm:h-[17px]"
                      strokeWidth={isActive ? 2.25 : 1.75}
                    />
                  </button>
                );
              })}
            </nav>

            <span className="font-mono-hud text-[9.5px] sm:text-[10px] text-[#7FCBD6]/80 w-8 sm:w-9 text-right shrink-0 tabular-nums">
              {String(Math.round(scrollProgress * 100)).padStart(3, '0')}%
            </span>
          </div>
        </div>
      )}

      {/* Full-Height Right-Edge Vertical Progress Scrubber (Desktop only; mobile uses sleek 2px top cyan hairline) */}
      {!hudHidden && (
        <div className="hidden md:flex fixed right-4 top-[88px] bottom-16 z-30 items-center select-none">
          <div
            ref={railRef}
            role="slider"
            tabIndex={0}
            aria-label="Scroll progress scrubber"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(scrollProgress * 100)}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setIsScrubbing(true);
              scrubToClientY(e.clientY);
            }}
            onPointerMove={(e) => {
              if (!isScrubbing) return;
              scrubToClientY(e.clientY);
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setIsScrubbing(false);
            }}
            onPointerCancel={() => setIsScrubbing(false)}
            onKeyDown={(e) => {
              const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
              if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
                e.preventDefault();
                window.scrollBy({ top: maxScroll * 0.05, behavior: 'auto' });
              } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
                e.preventDefault();
                window.scrollBy({ top: -maxScroll * 0.05, behavior: 'auto' });
              }
            }}
            className="pointer-events-auto touch-none relative h-full w-8 flex justify-center cursor-ns-resize focus-visible:outline-2 focus-visible:outline-[#00FFFF]"
          >
            {/* Full-Height Track */}
            <div className="relative h-full w-[3px] rounded-full bg-[#8A929A]/25 overflow-hidden">
              <div
                className="w-full rounded-full bg-[#00FFFF] shadow-[0_0_10px_#00FFFF]"
                style={{ height: `${(scrollProgress * 100).toFixed(2)}%` }}
              />
            </div>

            {/* Subtle Chapter Tick Dots along Rail (01..05) */}
            {DETAILED_CHAMBERS.map((ch) => (
              <span
                key={ch.id}
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2 h-1.5 w-1.5 rounded-full bg-[#00FFFF]/55"
                style={{ top: `${ch.scrollAt * 100}%` }}
              />
            ))}

            {/* Visible Interactive Thumb Button for Touch / Pointer Drag Scrolling */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full border transition-transform ${
                isScrubbing
                  ? 'scale-115 border-[#FFFFFF] bg-[#00FFFF] text-[#060A0F] shadow-[0_0_20px_rgba(0,255,255,0.85)]'
                  : 'border-[#00FFFF] bg-[#0A131C]/95 text-[#00FFFF] shadow-[0_0_12px_rgba(0,255,255,0.45)]'
              }`}
              style={{ top: `${Math.min(100, Math.max(0, scrollProgress * 100)).toFixed(2)}%` }}
            >
              <GripHorizontal className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>
      )}

      {/* Compact Scroll-Driven Holographic Resume Cards (CH.02, CH.03, CH.05, CH.06) */}
      <HologramInspectorModal
        resume={resume}
        activeCard={cardState.activeCard}
        revealAmount={cardState.revealAmount}
        enterT={cardState.enterT}
        exitT={cardState.exitT}
        pedestalMode={pedestalMode}
        onSelectPedestalMode={(m) => {
          ambientAudio.playPulse();
          setPedestalMode(m);
        }}
        activeArticleIdx={activeArticleIdx}
        onSelectArticle={handleSelectArticle}
        onReadArticle={handleOpenArticleReader}
        onSkillTagHover={() => setSkillPulseNonce((n) => n + 1)}
        activeRoleIdx={hoveredExperienceRole ?? activeExperienceRole}
        onSelectRole={(idx) => {
          ambientAudio.playPulse();
          setActiveExperienceRole(idx);
        }}
        onHoverRole={setHoveredExperienceRole}
        onCopyAddress={() => {
          ambientAudio.playPulse();
          setCopyRippleNonce((n) => n + 1);
        }}
        onEnvelopeLaunch={() => {
          ambientAudio.playPulse();
          setEnvelopeLaunchNonce((n) => n + 1);
        }}
        onReturnToTop={handleReturnToTop}
      />

      {/* CH.04 // Project Showcase Interactive GPU Server Corridor */}
      <ProjectShowcaseSlider
        resume={resume}
        visible={!hudHidden && projectsReveal > 0.015}
        revealAmount={projectsReveal}
        activeProjectIdx={activeProjectIdx}
        onSelectProject={handleSelectProject}
        onJumpToContact={() => handleJumpChamber(5)}
      />

      {/* CH.05 // Quantum Knowledge Full Article Reader Modal */}
      <ArticleReaderModal
        resume={resume}
        articleIdx={readingArticleIdx}
        onSelectArticle={handleOpenArticleReader}
        onClose={handleCloseArticleReader}
      />

      <OfflineIndicator locale={locale} />

      {/* Touch Darker + Subtle 5-10% Blurred Backdrop & Frosted ~30% Blurred Transparent Neutral Card */}
      {cvModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cv-modal-title"
          onClick={() => setCvModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] bg-black/52 md:bg-black/28 md:backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cv-modal-pop relative w-full max-w-[490px] max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl border border-white/18 bg-[#0C1218]/94 md:bg-[#121417]/48 p-5 sm:p-6 md:backdrop-blur-[18px] shadow-[0_24px_64px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.12)]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/12 pb-3.5">
              <div className="space-y-1">
                <p className="font-mono-hud text-[10px] tracking-[0.2em] text-[#00FFFF]">
                  {resume.ui.cvModalTag}
                </p>
                <h2 id="cv-modal-title" className="font-display-hud text-xl sm:text-2xl font-medium text-[#FFFFFF]">
                  {resume.ui.cvModalTitle}
                </h2>
                <p className="text-xs sm:text-[13px] text-[#C8CFD6] leading-relaxed">
                  {resume.ui.cvModalSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCvModalOpen(false)}
                aria-label={resume.ui.closeModal}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/[0.06] text-[#D8E0E8] hover:border-[#00FFFF] hover:text-[#FFFFFF] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00FFFF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <a
                href={resume.cvDownloads.enUrl}
                download="Sam_Moradian_CV_EN.pdf"
                onClick={() => {
                  ambientAudio.playPulse();
                  window.setTimeout(() => setCvModalOpen(false), 180);
                }}
                className="group relative flex flex-col justify-between gap-3 rounded-xl border border-white/15 bg-[#080E14]/88 md:bg-black/28 md:backdrop-blur-md p-4 transition-all hover:-translate-y-0.5 hover:border-[#00FFFF]/75 hover:bg-white/[0.08] hover:shadow-[0_0_24px_rgba(0,255,255,0.16)] focus-visible:outline-2 focus-visible:outline-[#00FFFF]"
              >
                <div className="flex items-center justify-between gap-2">
                  <UkFlagIcon className="w-7 h-[18px] shrink-0 rounded-[2px] ring-1 ring-white/25" />
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/25 bg-white/10 text-[#FFFFFF] group-hover:border-[#00FFFF] group-hover:bg-[#00FFFF] group-hover:text-[#080C12] transition-colors">
                    <Download className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="space-y-1">
                  <p className="font-display-hud text-base font-medium text-[#FFFFFF]">
                    {resume.ui.cvEnTitle}
                  </p>
                  <p className="font-mono-hud text-[10.5px] text-[#AEB6BE] leading-snug">
                    {resume.ui.cvEnDesc}
                  </p>
                </div>
              </a>

              <a
                href={resume.cvDownloads.deUrl}
                download="Sam_Moradian_CV_DE.pdf"
                onClick={() => {
                  ambientAudio.playPulse();
                  window.setTimeout(() => setCvModalOpen(false), 180);
                }}
                className="group relative flex flex-col justify-between gap-3 rounded-xl border border-white/15 bg-[#080E14]/88 md:bg-black/28 md:backdrop-blur-md p-4 transition-all hover:-translate-y-0.5 hover:border-[#00FFFF]/75 hover:bg-white/[0.08] hover:shadow-[0_0_24px_rgba(0,255,255,0.16)] focus-visible:outline-2 focus-visible:outline-[#00FFFF]"
              >
                <div className="flex items-center justify-between gap-2">
                  <DeFlagIcon className="w-7 h-[18px] shrink-0 rounded-[2px] ring-1 ring-white/25" />
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/25 bg-white/10 text-[#FFFFFF] group-hover:border-[#00FFFF] group-hover:bg-[#00FFFF] group-hover:text-[#080C12] transition-colors">
                    <Download className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="space-y-1">
                  <p className="font-display-hud text-base font-medium text-[#FFFFFF]">
                    {resume.ui.cvDeTitle}
                  </p>
                  <p className="font-mono-hud text-[10.5px] text-[#AEB6BE] leading-snug">
                    {resume.ui.cvDeDesc}
                  </p>
                </div>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* 2600vh Scroll Driver for unhurried 6-chapter journey & smooth portal transformations */}
      <main className="relative z-0 pointer-events-none" aria-hidden="true">
        <div className="h-[2600vh]" />
      </main>
    </div>
  );
}
