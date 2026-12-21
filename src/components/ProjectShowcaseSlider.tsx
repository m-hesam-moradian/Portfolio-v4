import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Code2, ExternalLink } from 'lucide-react';
import { ResumeData, ResumeProject } from '../data/resume';
import { ProjectPreviewMedia } from './ProjectPreviewMedia';

interface ProjectShowcaseSliderProps {
  resume: ResumeData;
  visible: boolean;
  revealAmount: number;
  activeProjectIdx: number;
  onSelectProject: (idx: number) => void;
}

/**
 * Shortest circular signed offset in [-2, +2] for a 5-project ring.
 */
function getCircularOffset(index: number, activeIndex: number, total: number): number {
  let diff = index - activeIndex;
  const half = Math.floor(total / 2);
  if (diff > half) diff -= total;
  if (diff < -half) diff += total;
  return diff;
}

interface SlidePose {
  transform: string;
  opacity: number;
  brightness: number;
  zIndex: number;
  visibilityClass: string;
}

/**
 * Per-card perspective transform keeps every card's hit-testing plane cleanly at z=0
 * so clicking any flanking left/right card ALWAYS registers reliably while scaling
 * progressively smaller so left/right cards are never clipped at the viewport edges.
 */
function getSlidePose(offset: number): SlidePose {
  if (offset === 0) {
    return {
      transform: 'perspective(1350px) translate3d(0%, 0px, 0px) rotateY(0deg) scale(1)',
      opacity: 1,
      brightness: 1,
      zIndex: 30,
      visibilityClass: 'block',
    };
  }
  if (offset === -1) {
    return {
      transform: 'perspective(1350px) translate3d(-66%, 0px, 0px) rotateY(22deg) scale(0.74)',
      opacity: 0.92,
      brightness: 0.88,
      zIndex: 20,
      visibilityClass: 'hidden sm:block',
    };
  }
  if (offset === 1) {
    return {
      transform: 'perspective(1350px) translate3d(66%, 0px, 0px) rotateY(-22deg) scale(0.74)',
      opacity: 0.92,
      brightness: 0.88,
      zIndex: 20,
      visibilityClass: 'hidden sm:block',
    };
  }
  if (offset === -2) {
    return {
      transform: 'perspective(1350px) translate3d(-98%, 4px, 0px) rotateY(30deg) scale(0.54)',
      opacity: 0.68,
      brightness: 0.72,
      zIndex: 10,
      visibilityClass: 'hidden xl:block',
    };
  }
  return {
    transform: 'perspective(1350px) translate3d(98%, 4px, 0px) rotateY(-30deg) scale(0.54)',
    opacity: 0.68,
    brightness: 0.72,
    zIndex: 10,
    visibilityClass: 'hidden xl:block',
  };
}

/**
 * CH.04 // PROJECT SHOWCASE — Unified Translucent Frosted-Glass 3D Portfolio Slider
 *
 * - Single unified card per project (preview + details merged inside one holographic glass frame)
 * - Reliable click-to-select on every flanking left/right card (z=0 hit plane with per-card perspective)
 * - Progressive scale-down fits full uncut left & right cards cleanly inside the viewport
 * - Smooth smoked-obsidian translucency + frosted glass blur reveals the living 3D forge behind cards
 */
export const ProjectShowcaseSlider: React.FC<ProjectShowcaseSliderProps> = ({
  resume,
  visible,
  revealAmount,
  activeProjectIdx,
  onSelectProject,
}) => {
  const projects: ResumeProject[] = resume.projects ?? [];
  const count = projects.length;
  const safeIdx = count > 0 ? ((activeProjectIdx % count) + count) % count : 0;
  const activeProject = projects[safeIdx];
  const ui = resume.ui;

  const touchStartRef = useRef<{ x: number; y: number; locked: 'x' | 'y' | null } | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [tilt, setTilt] = useState<{
    rx: number;
    ry: number;
    px: number;
    py: number;
    active: boolean;
  }>({
    rx: 0,
    ry: 0,
    px: 0,
    py: 0,
    active: false,
  });
  const [sweepKey, setSweepKey] = useState(0);

  useEffect(() => {
    setSweepKey((k) => k + 1);
    setTilt({ rx: 0, ry: 0, px: 0, py: 0, active: false });
    setDragOffsetX(0);
  }, [safeIdx]);

  const handlePrev = useCallback(() => {
    if (count < 2) return;
    onSelectProject((safeIdx - 1 + count) % count);
  }, [count, onSelectProject, safeIdx]);

  const handleNext = useCallback(() => {
    if (count < 2) return;
    onSelectProject((safeIdx + 1) % count);
  }, [count, onSelectProject, safeIdx]);

  // Keyboard navigation (ArrowLeft / ArrowRight and 1..5) while CH.04 is active
  useEffect(() => {
    if (!visible || revealAmount <= 0.4 || count === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key >= '1' && e.key <= '5') {
        const next = Number(e.key) - 1;
        if (next >= 0 && next < count) {
          onSelectProject(next);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [count, handleNext, handlePrev, onSelectProject, revealAmount, visible]);

  const handleActivePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    setTilt({
      rx: -ny * 5.2,
      ry: nx * 6.2,
      px: nx,
      py: ny,
      active: true,
    });
  }, []);

  const handleActivePointerLeave = useCallback(() => {
    setTilt({ rx: 0, ry: 0, px: 0, py: 0, active: false });
  }, []);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      locked: null,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    if (!start || e.touches.length !== 1) return;

    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;

    if (start.locked === null) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        start.locked = 'x';
      } else if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx) * 1.15) {
        start.locked = 'y';
      }
    }

    if (start.locked === 'x') {
      setDragOffsetX(Math.max(-96, Math.min(96, dx * 0.65)));
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    setDragOffsetX(0);
    if (!start || e.changedTouches.length !== 1 || start.locked === 'y') return;

    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;

    if (Math.abs(dx) > 34 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      if (dx < 0) {
        handleNext();
      } else {
        handlePrev();
      }
    }
  };

  if (!visible || revealAmount <= 0.015 || !activeProject) return null;

  const glareX = 50 + tilt.px * 38;
  const glareY = 50 + tilt.py * 38;

  return (
    <section
      aria-label="Selected Projects 3D Showcase"
      aria-roledescription="carousel"
      data-project-carousel="true"
      style={{ opacity: revealAmount }}
      className="pointer-events-none fixed left-3 right-11 top-[max(90px,calc(env(safe-area-inset-top)+82px))] bottom-[max(80px,calc(env(safe-area-inset-bottom)+72px))] sm:left-5 sm:right-14 sm:top-[80px] sm:bottom-[90px] md:left-8 md:right-16 z-20 flex flex-col items-center justify-center"
    >
      <div className="mx-auto flex h-full w-full max-w-[1360px] flex-col items-center justify-center gap-2.5 sm:gap-3.5">
        {/* ================================================================= */}
        {/* 1. UNCUT UNIFIED 3D CAROUSEL STAGE (Full side cards clickable!)   */}
        {/* ================================================================= */}
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={() => {
            touchStartRef.current = null;
            setDragOffsetX(0);
          }}
          className="pointer-events-none relative flex flex-1 min-h-0 max-h-[500px] w-full items-center justify-center overflow-visible"
        >
          <div className="pointer-events-none relative flex h-full w-full items-center justify-center overflow-visible">
            {projects.map((project, idx) => {
              const offset = getCircularOffset(idx, safeIdx, count);
              const isActive = offset === 0;
              const pose = getSlidePose(offset);
              const hasLiveUrl = Boolean(project.liveUrl.trim());
              const hasSourceUrl = Boolean(project.sourceUrl.trim());
              const hasAnyLink = hasLiveUrl || hasSourceUrl;

              return (
                <div
                  key={project.id}
                  style={{
                    transform: pose.transform,
                    opacity: pose.opacity,
                    zIndex: pose.zIndex,
                    filter: isActive ? 'none' : `brightness(${pose.brightness})`,
                    willChange: 'transform, opacity',
                  }}
                  className={`pointer-events-auto absolute h-[min(468px,94%)] w-[min(560px,94%)] sm:w-[min(520px,46vw)] md:w-[min(550px,45vw)] lg:w-[min(570px,43vw)] transition-[transform,opacity,filter] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${pose.visibilityClass}`}
                >
                  {isActive ? (
                    /* =================================================== */
                    /* ACTIVE UNIFIED FROSTED-GLASS MONOLITH CARD          */
                    /* =================================================== */
                    <div
                      onPointerMove={handleActivePointerMove}
                      onPointerLeave={handleActivePointerLeave}
                      className="project-active-float h-full w-full"
                    >
                      <article
                        style={{
                          transform: `perspective(1200px) translate3d(${dragOffsetX.toFixed(1)}px, 0px, 0px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${(tilt.ry + dragOffsetX * 0.08).toFixed(2)}deg) scale(${tilt.active ? 1.014 : 1})`,
                          transition:
                            dragOffsetX !== 0
                              ? 'none'
                              : tilt.active
                                ? 'transform 110ms ease-out, box-shadow 220ms ease-out'
                                : 'transform 420ms cubic-bezier(0.16,1,0.3,1), box-shadow 300ms ease-out',
                        }}
                        className="relative flex h-full w-full flex-col overflow-hidden border border-[#00FFFF]/80 bg-[#050C14]/68 backdrop-blur-[8px] md:bg-[#050C14]/56 md:backdrop-blur-[12px] shadow-[0_26px_70px_rgba(0,0,0,0.82),0_0_36px_rgba(0,255,255,0.22),inset_0_1px_0_rgba(180,255,255,0.18)]"
                      >
                        {/* Crisp Precision Cyan Corner Reticles */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute top-0 left-0 z-30 h-3.5 w-3.5 border-t-2 border-l-2 border-[#00FFFF]"
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute top-0 right-0 z-30 h-3.5 w-3.5 border-t-2 border-r-2 border-[#00FFFF]"
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-0 left-0 z-30 h-3.5 w-3.5 border-b-2 border-l-2 border-[#00FFFF]"
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-0 right-0 z-30 h-3.5 w-3.5 border-b-2 border-r-2 border-[#00FFFF]"
                        />

                        {/* TOP HALF: Live Project Screenshot or Translucent Holographic Schematic */}
                        <div className="relative flex-1 min-h-[120px] sm:min-h-[145px] w-full overflow-hidden">
                          <ProjectPreviewMedia
                            project={project}
                            isActive
                            parallaxX={tilt.px}
                            parallaxY={tilt.py}
                          />

                          {/* Clean top index & category strip */}
                          <div className="pointer-events-none absolute inset-x-3.5 top-2.5 z-20 flex items-center justify-between gap-2">
                            <span className="bg-[#050B13]/78 border border-[#00FFFF]/45 px-2 py-0.5 font-mono-hud text-[10px] font-semibold tracking-[0.18em] text-[#00FFFF]">
                              {project.number} / {String(count).padStart(2, '0')}
                            </span>
                            <span className="bg-[#050B13]/72 border border-white/14 px-2 py-0.5 font-mono-hud text-[9.5px] tracking-[0.12em] text-[#D8EEF8] truncate max-w-[68%]">
                              {project.category}
                            </span>
                          </div>

                          {/* Live Magnetic Specular Glass Reflection Tracking Cursor */}
                          <div
                            aria-hidden="true"
                            style={{
                              opacity: tilt.active ? 1 : 0.25,
                              background: `radial-gradient(circle at ${glareX.toFixed(1)}% ${glareY.toFixed(1)}%, rgba(180, 255, 255, 0.24) 0%, rgba(0, 255, 255, 0.08) 30%, rgba(0, 255, 255, 0) 64%)`,
                              transition: 'opacity 240ms ease-out',
                            }}
                            className="pointer-events-none absolute inset-0 z-20"
                          />
                        </div>

                        {/* BOTTOM HALF: Integrated Frosted Project Title, Description, Stack & Actions */}
                        <div className="relative z-20 shrink-0 border-t border-[#00FFFF]/30 bg-gradient-to-b from-[#06111C]/78 to-[#040A12]/84 px-4 py-3 sm:px-5 sm:py-3.5">
                          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] items-center gap-2.5 sm:gap-5">
                            <div className="min-w-0 space-y-1">
                              <h2
                                style={{ textWrap: 'balance' }}
                                className="font-display-hud text-base sm:text-lg md:text-[19px] font-medium tracking-tight text-[#FFFFFF] leading-snug truncate"
                              >
                                {project.title}
                              </h2>

                              <p className="text-[11.5px] sm:text-[12.5px] leading-relaxed text-[#CDE0EE] line-clamp-2 sm:line-clamp-3">
                                {project.description}
                              </p>

                              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 pt-0.5">
                                <span className="font-mono-hud text-[9.5px] tracking-[0.16em] text-[#00FFFF] shrink-0">
                                  {ui.technologiesLabel}:
                                </span>
                                <p className="font-mono-hud text-[10.5px] text-[#A6C1D4] leading-snug line-clamp-1">
                                  {project.technologies.join(' · ')}
                                </p>
                              </div>
                            </div>

                            {/* Action Links (Live Demo / Source Code when real URLs exist) */}
                            <div className="flex flex-row sm:flex-col items-center sm:items-end justify-start gap-2 shrink-0">
                              {hasLiveUrl && (
                                <a
                                  href={project.liveUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-h-[36px] items-center justify-center gap-2 bg-[#00FFFF] px-3.5 py-1.5 font-mono-hud text-[10.5px] font-semibold tracking-[0.14em] text-[#050B12] transition-colors duration-150 hover:bg-[#D6FFFF] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#FFFFFF]"
                                >
                                  <span>{ui.liveDemoLabel}</span>
                                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                                </a>
                              )}

                              {hasSourceUrl && (
                                <a
                                  href={project.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-h-[36px] items-center justify-center gap-2 border border-[#00FFFF]/60 bg-[#061824]/85 px-3.5 py-1.5 font-mono-hud text-[10.5px] font-medium tracking-[0.14em] text-[#E6FFFF] transition-colors duration-150 hover:border-[#00FFFF] hover:bg-[#0B2638] hover:text-[#00FFFF] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#00FFFF]"
                                >
                                  <Code2 className="h-3.5 w-3.5 shrink-0 text-[#00FFFF]" />
                                  <span>{ui.sourceCodeLabel}</span>
                                </a>
                              )}

                              {!hasAnyLink && (
                                <p className="max-w-[170px] sm:text-right font-mono-hud text-[9.5px] leading-snug text-[#94B0C4]">
                                  {project.isPlaceholder
                                    ? ui.placeholderProjectBadge
                                    : ui.privateRepoNotice}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Photonic Cyan Transition Light Sweep across the unified card */}
                        <div
                          key={sweepKey}
                          aria-hidden="true"
                          className="project-sweep-beam pointer-events-none absolute inset-y-0 left-0 z-30 w-1/3 bg-gradient-to-r from-transparent via-[#00FFFF]/30 to-transparent"
                        />
                      </article>
                    </div>
                  ) : (
                    /* =================================================== */
                    /* CLICKABLE UNCUT FROSTED-GLASS FLANKING CARD         */
                    /* =================================================== */
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectProject(idx);
                      }}
                      aria-label={`${ui.projectLabel} ${project.number}: ${project.title}`}
                      className="group relative flex h-full w-full flex-col overflow-hidden border border-[#00FFFF]/42 bg-[#050C14]/46 md:backdrop-blur-[8px] text-left shadow-[0_22px_54px_rgba(0,0,0,0.72),0_0_22px_rgba(0,255,255,0.14),inset_0_1px_0_rgba(180,255,255,0.12)] transition-all duration-300 hover:border-[#00FFFF]/90 hover:bg-[#071422]/60 hover:shadow-[0_22px_58px_rgba(0,0,0,0.8),0_0_30px_rgba(0,255,255,0.3)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00FFFF]"
                    >
                      {/* Top Translucent Media Area */}
                      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
                        <ProjectPreviewMedia project={project} isActive={false} />

                        {/* Crisp Outer-Corner Project Number Stamp */}
                        <span
                          className={`pointer-events-none absolute top-3 z-20 bg-[#050C14]/82 px-2.5 py-0.5 border border-[#00FFFF]/55 font-mono-hud text-[10.5px] font-semibold tracking-[0.2em] text-[#00FFFF] shadow-[0_0_14px_rgba(0,255,255,0.22)] transition-colors group-hover:border-[#00FFFF] group-hover:bg-[#09202E] ${
                            offset < 0 ? 'left-3' : 'right-3'
                          }`}
                        >
                          {project.number}
                        </span>
                      </div>

                      {/* Matching Unified Card Frosted Lower Bar */}
                      <div
                        className={`relative z-20 flex h-[76px] sm:h-[84px] shrink-0 flex-col justify-center border-t border-[#00FFFF]/28 bg-gradient-to-b from-[#06121E]/68 to-[#040A12]/76 px-4 ${
                          offset < 0 ? 'items-start text-left' : 'items-end text-right'
                        }`}
                      >
                        <span className="font-mono-hud text-[9.5px] tracking-[0.18em] text-[#00FFFF]/90">
                          {ui.projectLabel} {project.number}
                        </span>
                        <span className="mt-1 max-w-[90%] truncate font-display-hud text-xs sm:text-[13px] font-medium text-[#DFF0FA] group-hover:text-[#FFFFFF] transition-colors">
                          {project.category}
                        </span>
                      </div>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* ================================================================= */}
        {/* 2. COMPACT FROSTED SLIDING 01..05 NAVIGATION RAIL                 */}
        {/*    (Slim bar cleanly suspended above bottom chapter dock)         */}
        {/* ================================================================= */}
        <div className="pointer-events-auto relative z-40 flex shrink-0 items-center justify-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handlePrev}
            aria-label={ui.previousProjectLabel}
            className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center border border-[#00FFFF]/35 bg-[#050C14]/76 backdrop-blur-[8px] md:backdrop-blur-[10px] text-[#D8EEF8] transition-colors duration-150 hover:border-[#00FFFF] hover:bg-[#0A2230]/85 hover:text-[#00FFFF] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00FFFF]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <nav
            aria-label="Project slide indicators"
            className="relative grid grid-cols-5 items-center border border-[#00FFFF]/28 bg-[#050C14]/76 backdrop-blur-[8px] md:backdrop-blur-[10px] p-0.5 shadow-[0_10px_28px_rgba(0,0,0,0.65)]"
          >
            {/* Animated Sliding Cyan Selection Indicator */}
            <span
              aria-hidden="true"
              style={{
                width: `calc((100% - 4px) / ${Math.max(1, count)})`,
                transform: `translate3d(${safeIdx * 100}%, 0, 0)`,
              }}
              className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 bg-[#00FFFF]/18 border-b-2 border-[#00FFFF] shadow-[0_0_16px_rgba(0,255,255,0.34)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
            />

            {projects.map((proj, idx) => {
              const isSelected = idx === safeIdx;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => onSelectProject(idx)}
                  aria-current={isSelected ? 'true' : undefined}
                  aria-label={`${ui.projectLabel} ${proj.number}: ${proj.title}`}
                  className={`relative z-10 flex h-9 min-w-[38px] sm:h-8 sm:min-w-[46px] items-center justify-center px-1.5 sm:px-2 font-mono-hud text-[11px] tracking-[0.16em] sm:tracking-[0.18em] transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#00FFFF] ${
                    isSelected
                      ? 'font-semibold text-[#00FFFF]'
                      : 'text-[#9BB4C8] hover:text-[#FFFFFF]'
                  }`}
                >
                  {proj.number}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleNext}
            aria-label={ui.nextProjectLabel}
            className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center border border-[#00FFFF]/35 bg-[#050C14]/76 backdrop-blur-[8px] md:backdrop-blur-[10px] text-[#D8EEF8] transition-colors duration-150 hover:border-[#00FFFF] hover:bg-[#0A2230]/85 hover:text-[#00FFFF] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00FFFF]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
};
