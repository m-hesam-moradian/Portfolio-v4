import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Code2, Cpu, ExternalLink, Lock } from 'lucide-react';
import { ResumeData, ResumeProject } from '../data/resume';

interface ProjectShowcaseSliderProps {
  resume: ResumeData;
  visible: boolean;
  revealAmount: number;
  activeProjectIdx: number;
  onSelectProject: (idx: number) => void;
  onJumpToContact?: () => void;
}

const TOTAL_NODES = 5;

const NODE_SHORT_LABELS = ['N01', 'N02', 'N03', 'N04', 'N05'] as const;

/**
 * CH.04 // AI GPU SERVER CORRIDOR — Floating Cyan Glassmorphic Project Card + Node Pager
 *
 * - Leaves the entire left half of the viewport open so the towering NODE 01..05 cabinet,
 *   mechanically extended GPU server blade, liquid-cooling loops, micro-fans, and holographic
 *   scanning ring remain crisp and unobstructed.
 * - Renders a delicate horizontal targeting connector bridging blade -> floating glassmorphic card.
 * - Bottom horizontal server node pager: `< N01  N02  N03  N04  N05 >`
 */
export const ProjectShowcaseSlider: React.FC<ProjectShowcaseSliderProps> = ({
  resume,
  visible,
  revealAmount,
  activeProjectIdx,
  onSelectProject,
  onJumpToContact,
}) => {
  const projects: ResumeProject[] = resume.projects ?? [];
  const ui = resume.ui;
  const safeIdx = ((activeProjectIdx % TOTAL_NODES) + TOTAL_NODES) % TOTAL_NODES;
  const isArchiveNode = safeIdx >= projects.length;
  const activeProject: ResumeProject | undefined = isArchiveNode ? undefined : projects[safeIdx];

  const isGerman = ui.liveDemoLabel.toLowerCase().includes('live-demo');
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [sweepKey, setSweepKey] = useState(0);
  const [mobileExpanded, setMobileExpanded] = useState(false);

  useEffect(() => {
    setSweepKey((k) => k + 1);
  }, [safeIdx]);

  const handlePrev = useCallback(() => {
    onSelectProject((safeIdx - 1 + TOTAL_NODES) % TOTAL_NODES);
  }, [onSelectProject, safeIdx]);

  const handleNext = useCallback(() => {
    onSelectProject((safeIdx + 1) % TOTAL_NODES);
  }, [onSelectProject, safeIdx]);

  // Keyboard navigation (ArrowLeft / ArrowRight and 1..5) while CH.04 is active
  useEffect(() => {
    if (!visible || revealAmount <= 0.4) return;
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
        onSelectProject(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, handlePrev, onSelectProject, revealAmount, visible]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) handleNext();
      else handlePrev();
    }
  };

  if (!visible || revealAmount <= 0.015) return null;

  const nodeNum = String(safeIdx + 1).padStart(2, '0');
  const nodeCode =
    activeProject?.nodeCode ??
    (isArchiveNode
      ? 'NODE_05 // STANDBY BAY'
      : `NODE_${nodeNum} // GPU CLUSTER`);
  const telemetryText =
    activeProject?.telemetry ??
    (isArchiveNode
      ? isGerman
        ? 'STATUS: BEREIT | SLOT: FREI | 100% VERFÜGBAR'
        : 'STATUS: READY | SLOT: OPEN | 100% AVAILABLE'
      : 'LATENCY: 12ms | VRAM: 16GB/NODE | 100% ONLINE');

  const hasLiveUrl = Boolean(activeProject?.liveUrl?.trim());
  const hasSourceUrl = Boolean(activeProject?.sourceUrl?.trim());
  const hasAnyLink = hasLiveUrl || hasSourceUrl;

  return (
    <section
      aria-label="Selected Projects GPU Server Corridor"
      data-project-carousel="true"
      style={{ opacity: revealAmount }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-end md:justify-center"
    >
      {/* ===================================================================== */}
      {/* 1. FLOATING CYAN GLASSMORPHIC HOLOGRAPHIC PROJECT CARD                */}
      {/*    Anchored right-center on desktop so the left GPU server blade      */}
      {/*    (liquid-cooling loops, fans & scan ring) shines unobstructed.      */}
      {/* ===================================================================== */}
      <div className="pointer-events-none flex w-full box-border justify-center px-3 pb-[max(68px,calc(env(safe-area-inset-bottom)+60px))] sm:px-5 md:items-center md:justify-end md:pb-12 md:pl-8 md:pr-[92px] lg:pr-[112px]">
        <div className="pointer-events-auto relative box-border w-full max-w-[min(490px,calc(100vw-24px))] md:w-[min(510px,42vw,calc(100vw-164px))] md:max-w-[min(510px,calc(100vw-148px))]">
          {/* Horizontal Holographic Targeting Link pointing left -> Extended GPU Blade */}
          <div
            aria-hidden="true"
            className="pointer-events-none hidden md:flex items-center absolute -left-14 top-1/2 -translate-y-1/2 w-14"
          >
            <span className="h-2 w-2 shrink-0 rounded-full border border-[#00FFFF] bg-[#00FFFF]/35 shadow-[0_0_10px_#00FFFF]" />
            <span className="h-[1px] flex-1 bg-gradient-to-r from-[#00FFFF]/85 via-[#00E5FF]/50 to-[#00FFFF]/90" />
            <span className="h-3.5 w-[2px] bg-[#00FFFF] shadow-[0_0_8px_#00FFFF]" />
          </div>

          {/* Outer Soft Cyan Atmospheric Halo */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-1 rounded-[18px] bg-[radial-gradient(ellipse_at_top_left,rgba(0,229,255,0.18)_0%,rgba(0,180,210,0.06)_45%,transparent_75%)]"
          />

          {/* Main Translucent Cyan Glassmorphic Card Surface */}
          <article
            key={sweepKey}
            className={`project-meta-enter relative box-border w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-[#00E5FF]/42 bg-[linear-gradient(155deg,rgba(5,18,28,0.88)_0%,rgba(4,12,20,0.9)_52%,rgba(3,9,15,0.92)_100%)] backdrop-blur-[12px] md:bg-[linear-gradient(155deg,rgba(5,18,28,0.78)_0%,rgba(4,12,20,0.82)_52%,rgba(3,9,15,0.86)_100%)] shadow-[0_24px_64px_rgba(0,0,0,0.82),0_0_28px_rgba(0,229,255,0.12),inset_0_1px_0_rgba(180,250,255,0.22)] transition-[max-height] duration-300 ${
              mobileExpanded ? 'max-h-[70dvh]' : 'max-h-[42dvh]'
            } md:max-h-none flex flex-col`}
          >
            {/* Delicate Static Scanlines Texture */}
            <div
              aria-hidden="true"
              className="holo-scanlines pointer-events-none absolute inset-0 opacity-18"
            />

            {/* Crisp Corner HUD Bracket Accents */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-0 h-4 w-4 border-l-2 border-t-2 border-[#00FFFF] rounded-tl-2xl"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-0 top-0 h-4 w-4 border-r-2 border-t-2 border-[#00FFFF]/80 rounded-tr-2xl"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-0 bottom-0 h-4 w-4 border-l-2 border-b-2 border-[#00FFFF]/80 rounded-bl-2xl"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-0 bottom-0 h-4 w-4 border-r-2 border-b-2 border-[#00FFFF] rounded-br-2xl"
            />

            {/* One-Shot Photonic Sweep across Glass on Node Switch */}
            <div
              aria-hidden="true"
              className="project-sweep-beam pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-[#b8fbff]/20 to-transparent"
            />

            {/* Mobile-Only Integrated Node Switcher Header Row (eliminates double bottom bar) */}
            <div className="relative z-10 flex md:hidden items-center justify-between gap-1.5 border-b border-[#00E5FF]/24 bg-[#03101a]/75 px-2.5 py-1.5">
              <div role="tablist" aria-label="GPU server node tabs" className="flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar">
                {NODE_SHORT_LABELS.map((label, idx) => {
                  const isSelected = idx === safeIdx;
                  return (
                    <button
                      key={label}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => onSelectProject(idx)}
                      className={`inline-flex min-h-[34px] min-w-[38px] items-center justify-center rounded-lg px-2 font-mono-hud text-[10px] tracking-[0.08em] tabular-nums transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        isSelected
                          ? 'bg-[#00E8F5] font-semibold text-[#03131c] shadow-[0_0_12px_rgba(0,232,245,0.45)]'
                          : 'border border-[#00E5FF]/22 bg-[#061824]/80 text-[#89b5c8]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                aria-expanded={mobileExpanded}
                onClick={() => setMobileExpanded((prev) => !prev)}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-[#00E5FF]/32 bg-[#061d2b]/90 px-2 font-mono-hud text-[9.5px] tracking-[0.08em] text-[#B8F6FF] cursor-pointer whitespace-nowrap"
              >
                <span>{mobileExpanded ? (isGerman ? 'Weniger' : 'Less') : (isGerman ? 'Details' : 'Details')}</span>
                {mobileExpanded ? <ChevronDown className="h-3.5 w-3.5 text-[#00FFFF]" /> : <ChevronUp className="h-3.5 w-3.5 text-[#00FFFF]" />}
              </button>
            </div>

            <div className={`relative z-10 min-w-0 p-3 sm:p-5 md:p-6 space-y-2 sm:space-y-3.5 ${mobileExpanded ? 'overflow-y-auto overscroll-contain touch-pan-y' : 'overflow-hidden'} md:overflow-visible`}>
              {/* Top Header: `01 / 05` + `NODE_01 // GPU CLUSTER PROD` + Diagnostic Bar */}
              <div className="hidden md:flex min-w-0 items-center justify-between gap-3 border-b border-[#00E5FF]/22 pb-2.5">
                <div className="flex min-w-0 items-center gap-2 font-mono-hud text-[10px] sm:text-[10.5px] tracking-[0.14em]">
                  <span className="shrink-0 rounded border border-[#00FFFF]/45 bg-[#00FFFF]/10 px-1.5 py-0.5 font-semibold text-[#C8FBFF] tabular-nums">
                    {nodeNum} / 0{TOTAL_NODES}
                  </span>
                  <span className="truncate text-[#6BEAFF]">{nodeCode}</span>
                </div>

                {/* Active Node 5-Dot Progress Indicator */}
                <div aria-hidden="true" className="hidden sm:flex shrink-0 items-center gap-1.5">
                  {[0, 1, 2, 3, 4].map((seg) => (
                    <span
                      key={seg}
                      className={`h-2 w-2 rounded-full transition-all duration-200 ${
                        seg === safeIdx
                          ? 'bg-[#00FFFF] scale-110 shadow-[0_0_8px_rgba(0,255,255,0.85)]'
                          : 'bg-[#1a4957] border border-[#00E5FF]/25'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Bold Main Title in Crisp White/Cyan Display Typography */}
              <h2
                style={{ textWrap: 'balance' }}
                className="break-words font-display-hud text-[15.5px] sm:text-[22px] md:text-[24px] font-semibold leading-[1.18] tracking-tight text-[#FFFFFF] drop-shadow-[0_0_16px_rgba(0,235,255,0.22)]"
              >
                {activeProject
                  ? activeProject.title
                  : isGerman
                    ? 'Standby-Bay — Bereit für nächstes Deployment'
                    : 'Standby Bay — Available for Next Deployment'}
              </h2>

              {/* Description */}
              <p className={`break-words text-[11.5px] sm:text-[13px] leading-snug sm:leading-relaxed text-[#D2E4F0] ${mobileExpanded ? 'line-clamp-none' : 'line-clamp-2'} md:line-clamp-none`}>
                {activeProject
                  ? activeProject.description
                  : isGerman
                    ? 'Dieser Server-Slot ist reserviert für die nächste produktive KI-, Fullstack- oder WebGL-Systemarchitektur. Bereit zur sofortigen Bereitstellung.'
                    : 'This server slot is reserved for the next production AI, fullstack, or spatial WebGL system architecture. Ready to provision on demand.'}
              </p>

              {/* Horizontal Bracketed Tech Badge Row */}
              {activeProject && activeProject.technologies.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {activeProject.technologies.slice(0, 5).map((tech) => (
                    <span
                      key={tech}
                      className="rounded border border-[#00E5FF]/32 bg-[#041824]/90 px-2 py-0.5 font-mono-hud text-[9.5px] sm:text-[10px] tracking-[0.06em] text-[#A8EEFA] whitespace-nowrap"
                    >
                      [{tech}]
                    </span>
                  ))}
                </div>
              )}

              {/* Metrics Telemetry Sub-Box (shown on desktop or when mobile bottom sheet expanded) */}
              <div className={`${mobileExpanded ? 'flex' : 'hidden'} md:flex min-w-0 items-center gap-2 rounded-lg border border-[#00E5FF]/26 bg-[#030e17]/90 px-2.5 sm:px-3 py-2 font-mono-hud text-[8.5px] sm:text-[9.5px] tracking-[0.02em] sm:tracking-[0.03em] text-[#7FEFFF] overflow-hidden`}>
                <Cpu className="h-3.5 w-3.5 shrink-0 text-[#00FFFF]" />
                <p className="min-w-0 flex-1 whitespace-nowrap overflow-hidden text-ellipsis leading-none">
                  <span className="font-semibold text-[#C8FBFF]">TELEMETRY // </span>
                  <span className="text-[#8ADCEB]">{telemetryText}</span>
                </p>
              </div>

              {/* Dual Action Buttons: Solid Cyan Live Demo + Outlined Source Code */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {activeProject && hasLiveUrl && (
                  <a
                    href={activeProject.liveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-lg bg-[#00E8F5] px-4 py-2 font-mono-hud text-[10.5px] sm:text-[11px] font-semibold tracking-[0.08em] text-[#03131c] shadow-[0_0_22px_rgba(0,232,245,0.42)] transition-all duration-150 hover:bg-[#52F7FF] hover:shadow-[0_0_28px_rgba(0,248,255,0.62)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#FFFFFF]"
                  >
                    <span>{ui.liveDemoLabel}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                )}

                {activeProject && hasSourceUrl && (
                  <a
                    href={activeProject.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-lg border border-[#00E5FF]/55 bg-[#041624]/80 px-4 py-2 font-mono-hud text-[10.5px] sm:text-[11px] font-medium tracking-[0.08em] text-[#D8F7FF] transition-all duration-150 hover:border-[#00FFFF] hover:bg-[#082b3e]/90 hover:text-[#FFFFFF] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#00FFFF]"
                  >
                    <Code2 className="h-3.5 w-3.5 shrink-0 text-[#00FFFF]" />
                    <span>{ui.sourceCodeLabel}</span>
                  </a>
                )}

                {activeProject && !hasAnyLink && (
                  <div className="inline-flex min-h-[36px] items-center gap-2 rounded-lg border border-[#325b70]/60 bg-[#071824]/85 px-3 py-1.5 font-mono-hud text-[10px] tracking-[0.08em] text-[#9BBED1]">
                    <Lock className="h-3.5 w-3.5 text-[#5ccce0]" />
                    <span>{ui.privateRepoNotice}</span>
                  </div>
                )}

                {isArchiveNode && onJumpToContact && (
                  <button
                    type="button"
                    onClick={onJumpToContact}
                    className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-lg bg-[#00E8F5] px-4 py-2 font-mono-hud text-[10.5px] sm:text-[11px] font-semibold tracking-[0.08em] text-[#03131c] shadow-[0_0_20px_rgba(0,232,245,0.38)] transition-all duration-150 hover:bg-[#52F7FF] cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#FFFFFF]"
                  >
                    <span>{isGerman ? 'KONTAKT ÖFFNEN' : 'OPEN CONTACT'}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                  </button>
                )}
              </div>
            </div>
          </article>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 2. HORIZONTAL SERVER NODE PAGER `< N01  N02  N03  N04  N05 >`         */}
      {/*    Desktop-only (mobile merges N01..N05 cleanly into card header).    */}
      {/* ===================================================================== */}
      <div className="pointer-events-none fixed left-1/2 -translate-x-1/2 bottom-[76px] z-30 hidden md:flex items-center justify-center px-3">
        <nav
          aria-label="GPU server node selector"
          className="pointer-events-auto inline-flex items-center gap-0.5 sm:gap-1 rounded-full border border-[#00E5FF]/32 bg-[#04111c]/90 px-1.5 py-1 shadow-[0_12px_32px_rgba(0,0,0,0.85),0_0_20px_rgba(0,229,255,0.14)]"
        >
          <button
            type="button"
            onClick={handlePrev}
            aria-label={ui.previousProjectLabel}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#87b5c9] transition-colors hover:bg-[#0b2a3c] hover:text-[#FFFFFF] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00FFFF]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          {NODE_SHORT_LABELS.map((label, idx) => {
            const isSelected = idx === safeIdx;
            const isEmptySlot = idx >= projects.length;
            return (
              <button
                key={label}
                type="button"
                onClick={() => onSelectProject(idx)}
                aria-current={isSelected ? 'true' : undefined}
                aria-label={
                  isEmptySlot
                    ? `${label}: Standby Bay`
                    : `${label}: ${projects[idx].title}`
                }
                className={`relative flex h-8 min-w-[40px] sm:min-w-[48px] flex-col items-center justify-center rounded-full px-2 font-mono-hud text-[10.5px] sm:text-[11px] tracking-[0.12em] tabular-nums transition-all duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#00FFFF] ${
                  isSelected
                    ? 'bg-[#00E8F5] font-semibold text-[#03131c] shadow-[0_0_18px_rgba(0,232,245,0.55)]'
                    : isEmptySlot
                      ? 'text-[#6c9bb0] hover:bg-[#0a2638] hover:text-[#d0f2ff]'
                      : 'text-[#89b5c8] hover:bg-[#0a2638] hover:text-[#E8FFFF]'
                }`}
              >
                {label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={handleNext}
            aria-label={ui.nextProjectLabel}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#87b5c9] transition-colors hover:bg-[#0b2a3c] hover:text-[#FFFFFF] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00FFFF]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </nav>
      </div>
    </section>
  );
};
