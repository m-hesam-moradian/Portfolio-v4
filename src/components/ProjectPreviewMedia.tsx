import React, { useEffect, useState } from 'react';
import { ResumeProject } from '../data/resume';

interface ProjectPreviewMediaProps {
  project: ResumeProject;
  isActive: boolean;
  /** Subtle normalized pointer offset (-1..+1) for internal holographic parallax on active card */
  parallaxX?: number;
  parallaxY?: number;
}

/**
 * Bespoke architectural holographic schematic rendered ONLY when a project does not yet
 * have a configured `screenshotUrl`. High-clarity cyan linework keeps both active and
 * angled flanking cards crisply legible without fabricating fake screenshots.
 */
const ArchitecturalSchematic: React.FC<{ projectId: string; isActive: boolean }> = ({
  projectId,
  isActive,
}) => {
  const strokePrimary = isActive ? '#00FFFF' : '#58EAFA';
  const strokeSoft = isActive ? 'rgba(0, 255, 255, 0.34)' : 'rgba(0, 235, 255, 0.25)';
  const fillSoft = isActive ? 'rgba(0, 255, 255, 0.1)' : 'rgba(0, 240, 255, 0.065)';

  // Project 01: Obsidian & Cyan 3D Portfolio Architecture — 6-Chamber Orbital Spatial Spline
  if (projectId === 'project-01') {
    return (
      <svg
        viewBox="0 0 640 360"
        fill="none"
        aria-hidden="true"
        className="h-full w-full object-contain"
      >
        <defs>
          <radialGradient id={`p1Glow-${isActive ? 'a' : 'i'}`} cx="50%" cy="50%" r="48%">
            <stop offset="0%" stopColor="#00FFFF" stopOpacity={isActive ? '0.3' : '0.18'} />
            <stop offset="65%" stopColor="#0090A8" stopOpacity={isActive ? '0.08' : '0.05'} />
            <stop offset="100%" stopColor="#05090F" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="640" height="360" fill={`url(#p1Glow-${isActive ? 'a' : 'i'})`} />
        <ellipse cx="320" cy="180" rx="220" ry="90" stroke={strokeSoft} strokeWidth="1.25" transform="rotate(-12 320 180)" />
        <ellipse cx="320" cy="180" rx="166" ry="68" stroke={strokePrimary} strokeOpacity="0.58" strokeWidth="1.25" strokeDasharray="6 6" transform="rotate(14 320 180)" />
        <circle cx="320" cy="180" r="102" stroke={strokeSoft} strokeWidth="1.1" />
        {/* Isometric Obsidian Monolith Cube */}
        <polygon points="320,106 388,144 320,182 252,144" fill={fillSoft} stroke={strokePrimary} strokeWidth="1.6" />
        <polygon points="252,144 320,182 320,256 252,218" fill="rgba(6,19,28,0.88)" stroke={strokePrimary} strokeOpacity="0.78" strokeWidth="1.35" />
        <polygon points="388,144 320,182 320,256 388,218" fill="rgba(10,30,44,0.88)" stroke={strokePrimary} strokeOpacity="0.78" strokeWidth="1.35" />
        <polygon points="320,134 356,154 320,174 284,154" fill="rgba(0,255,255,0.22)" stroke="#B6FFFF" strokeWidth="1.15" />
        <line x1="320" y1="174" x2="320" y2="226" stroke="#00FFFF" strokeOpacity="0.82" strokeWidth="1.3" />
        {[
          [116, 202],
          [184, 108],
          [320, 76],
          [456, 108],
          [524, 202],
          [320, 286],
        ].map(([cx, cy], idx) => (
          <g key={idx}>
            <line x1="320" y1="180" x2={cx} y2={cy} stroke={strokeSoft} strokeWidth="1" strokeDasharray="3 5" />
            <circle cx={cx} cy={cy} r="6" fill="#06121C" stroke={strokePrimary} strokeWidth="1.5" />
            <circle cx={cx} cy={cy} r="2.3" fill={strokePrimary} />
          </g>
        ))}
      </svg>
    );
  }

  // Project 02: Modular Enterprise Web & IAM/SSO Systems — Microservices & Security Mesh
  if (projectId === 'project-02') {
    return (
      <svg
        viewBox="0 0 640 360"
        fill="none"
        aria-hidden="true"
        className="h-full w-full object-contain"
      >
        <defs>
          <radialGradient id={`p2Glow-${isActive ? 'a' : 'i'}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#00E8FF" stopOpacity={isActive ? '0.26' : '0.16'} />
            <stop offset="100%" stopColor="#05090F" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="640" height="360" fill={`url(#p2Glow-${isActive ? 'a' : 'i'})`} />
        <path d="M135 180 H258 M382 180 H505 M320 82 V128 M320 232 V278" stroke={strokePrimary} strokeOpacity="0.68" strokeWidth="1.45" />
        <path d="M175 104 L272 150 M465 104 L368 150 M175 256 L272 210 M465 256 L368 210" stroke={strokeSoft} strokeWidth="1.2" strokeDasharray="4 4" />
        {/* Central IAM/SSO Hex Shield Core */}
        <polygon points="320,120 376,151 376,209 320,240 264,209 264,151" fill={fillSoft} stroke={strokePrimary} strokeWidth="1.65" />
        <polygon points="320,140 356,160 356,200 320,220 284,200 284,160" fill="rgba(5,16,25,0.88)" stroke="#A8FFFF" strokeOpacity="0.78" strokeWidth="1.15" />
        <circle cx="320" cy="180" r="14" stroke={strokePrimary} strokeWidth="1.5" />
        <circle cx="320" cy="180" r="4.2" fill={strokePrimary} />
        {[
          { x: 95, y: 156, w: 80, h: 48 },
          { x: 465, y: 156, w: 80, h: 48 },
          { x: 274, y: 44, w: 92, h: 38 },
          { x: 274, y: 278, w: 92, h: 38 },
          { x: 130, y: 78, w: 72, h: 36 },
          { x: 438, y: 78, w: 72, h: 36 },
          { x: 130, y: 246, w: 72, h: 36 },
          { x: 438, y: 246, w: 72, h: 36 },
        ].map((box, idx) => (
          <g key={idx}>
            <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="rgba(7,16,25,0.9)" stroke={strokePrimary} strokeOpacity={idx < 4 ? '0.78' : '0.48'} strokeWidth="1.2" />
            <line x1={box.x + 10} y1={box.y + box.h * 0.44} x2={box.x + box.w - 14} y2={box.y + box.h * 0.44} stroke={strokePrimary} strokeOpacity="0.58" strokeWidth="1.6" />
            <line x1={box.x + 10} y1={box.y + box.h * 0.68} x2={box.x + box.w * 0.62} y2={box.y + box.h * 0.68} stroke={strokeSoft} strokeWidth="1.3" />
          </g>
        ))}
      </svg>
    );
  }

  // Project 03: Statistical ML/DL & Explainable AI (XAI) Engine — Tensor Graph + SHAP Attribution
  if (projectId === 'project-03') {
    const layers = [
      { x: 130, ys: [104, 154, 204, 254] },
      { x: 245, ys: [84, 132, 180, 228, 276] },
      { x: 360, ys: [112, 158, 204, 250] },
    ];
    return (
      <svg
        viewBox="0 0 640 360"
        fill="none"
        aria-hidden="true"
        className="h-full w-full object-contain"
      >
        <defs>
          <radialGradient id={`p3Glow-${isActive ? 'a' : 'i'}`} cx="42%" cy="50%" r="52%">
            <stop offset="0%" stopColor="#00FFFF" stopOpacity={isActive ? '0.26' : '0.16'} />
            <stop offset="100%" stopColor="#05090F" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="640" height="360" fill={`url(#p3Glow-${isActive ? 'a' : 'i'})`} />
        {layers[0].ys.map((y1, i) =>
          layers[1].ys.map((y2, j) => (
            <line
              key={`a-${i}-${j}`}
              x1={layers[0].x}
              y1={y1}
              x2={layers[1].x}
              y2={y2}
              stroke={strokeSoft}
              strokeWidth={(i + j) % 3 === 0 ? '1.3' : '0.8'}
            />
          ))
        )}
        {layers[1].ys.map((y1, i) =>
          layers[2].ys.map((y2, j) => (
            <line
              key={`b-${i}-${j}`}
              x1={layers[1].x}
              y1={y1}
              x2={layers[2].x}
              y2={y2}
              stroke={strokePrimary}
              strokeOpacity={(i + j) % 2 === 0 ? '0.42' : '0.18'}
              strokeWidth="1"
            />
          ))
        )}
        {layers.map((layer, li) =>
          layer.ys.map((y, ni) => (
            <g key={`n-${li}-${ni}`}>
              <circle cx={layer.x} cy={y} r="7.5" fill="#061420" stroke={strokePrimary} strokeWidth="1.5" />
              <circle cx={layer.x} cy={y} r="2.7" fill={strokePrimary} />
            </g>
          ))
        )}
        <line x1="430" y1="80" x2="430" y2="280" stroke={strokeSoft} strokeWidth="1.15" />
        {[
          { y: 102, w: 122, pos: true },
          { y: 138, w: 94, pos: true },
          { y: 174, w: 68, pos: false },
          { y: 210, w: 110, pos: true },
          { y: 246, w: 56, pos: false },
        ].map((bar, idx) => (
          <g key={idx}>
            <line x1="368" y1={112 + idx * 34} x2="430" y2={bar.y + 8} stroke={strokeSoft} strokeWidth="0.9" strokeDasharray="2 4" />
            <rect
              x="434"
              y={bar.y}
              width={bar.w}
              height="16"
              fill={bar.pos ? 'rgba(0,255,255,0.26)' : 'rgba(130,200,225,0.16)'}
              stroke={bar.pos ? strokePrimary : strokeSoft}
              strokeWidth="1.2"
            />
          </g>
        ))}
      </svg>
    );
  }

  // Project 04: The Million Project — Social Media Platform MVP — Real-Time Feed Fabric
  if (projectId === 'project-04') {
    return (
      <svg
        viewBox="0 0 640 360"
        fill="none"
        aria-hidden="true"
        className="h-full w-full object-contain"
      >
        <defs>
          <radialGradient id={`p4Glow-${isActive ? 'a' : 'i'}`} cx="50%" cy="48%" r="50%">
            <stop offset="0%" stopColor="#00F0FF" stopOpacity={isActive ? '0.26' : '0.16'} />
            <stop offset="100%" stopColor="#05090F" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="640" height="360" fill={`url(#p4Glow-${isActive ? 'a' : 'i'})`} />
        <path
          d="M72 256 C132 256, 148 192, 210 192 C272 192, 286 128, 344 128 C402 128, 424 212, 484 168 C524 138, 548 110, 572 110"
          stroke={strokePrimary}
          strokeWidth="1.9"
          strokeOpacity="0.9"
        />
        <path
          d="M72 276 C150 264, 186 220, 258 220 C326 220, 366 176, 434 192 C494 206, 526 158, 572 146"
          stroke={strokeSoft}
          strokeWidth="1.2"
          strokeDasharray="5 5"
        />
        <rect x="192" y="62" width="256" height="58" fill="rgba(7,16,26,0.9)" stroke={strokePrimary} strokeOpacity="0.8" strokeWidth="1.35" />
        <circle cx="218" cy="91" r="11" fill={fillSoft} stroke={strokePrimary} strokeWidth="1.3" />
        <line x1="242" y1="83" x2="386" y2="83" stroke={strokePrimary} strokeOpacity="0.82" strokeWidth="2" />
        <line x1="242" y1="99" x2="342" y2="99" stroke={strokeSoft} strokeWidth="1.5" />

        <rect x="218" y="138" width="256" height="58" fill="rgba(7,16,26,0.94)" stroke={strokePrimary} strokeWidth="1.6" />
        <circle cx="244" cy="167" r="11" fill={fillSoft} stroke="#B2FFFF" strokeWidth="1.35" />
        <line x1="268" y1="159" x2="432" y2="159" stroke="#DCFFFF" strokeOpacity="0.9" strokeWidth="2" />
        <line x1="268" y1="175" x2="376" y2="175" stroke={strokePrimary} strokeOpacity="0.55" strokeWidth="1.5" />

        <rect x="166" y="214" width="256" height="58" fill="rgba(7,16,26,0.88)" stroke={strokeSoft} strokeWidth="1.25" />
        <circle cx="192" cy="243" r="11" fill={fillSoft} stroke={strokePrimary} strokeOpacity="0.7" strokeWidth="1.2" />
        <line x1="216" y1="235" x2="362" y2="235" stroke={strokePrimary} strokeOpacity="0.62" strokeWidth="1.8" />
        <line x1="216" y1="251" x2="318" y2="251" stroke={strokeSoft} strokeWidth="1.4" />
      </svg>
    );
  }

  // Project 05: Modular Slot — Calibrated Isometric Tesseract Frame
  return (
    <svg
      viewBox="0 0 640 360"
      fill="none"
      aria-hidden="true"
      className="h-full w-full object-contain"
    >
      <defs>
        <radialGradient id={`p5Glow-${isActive ? 'a' : 'i'}`} cx="50%" cy="50%" r="48%">
          <stop offset="0%" stopColor="#00FFFF" stopOpacity={isActive ? '0.24' : '0.15'} />
          <stop offset="100%" stopColor="#05090F" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="640" height="360" fill={`url(#p5Glow-${isActive ? 'a' : 'i'})`} />
      <rect x="212" y="72" width="216" height="216" stroke={strokeSoft} strokeWidth="1.35" strokeDasharray="6 6" />
      <rect x="256" y="116" width="128" height="128" fill={fillSoft} stroke={strokePrimary} strokeWidth="1.65" />
      <line x1="212" y1="72" x2="256" y2="116" stroke={strokeSoft} strokeWidth="1.2" />
      <line x1="428" y1="72" x2="384" y2="116" stroke={strokeSoft} strokeWidth="1.2" />
      <line x1="212" y1="288" x2="256" y2="244" stroke={strokeSoft} strokeWidth="1.2" />
      <line x1="428" y1="288" x2="384" y2="244" stroke={strokeSoft} strokeWidth="1.2" />
      <circle cx="320" cy="180" r="34" stroke={strokePrimary} strokeOpacity="0.72" strokeWidth="1.3" />
      <line x1="272" y1="180" x2="368" y2="180" stroke={strokePrimary} strokeOpacity="0.65" strokeWidth="1.1" />
      <line x1="320" y1="132" x2="320" y2="228" stroke={strokePrimary} strokeOpacity="0.65" strokeWidth="1.1" />
      <circle cx="320" cy="180" r="4.5" fill={strokePrimary} />
    </svg>
  );
};

/**
 * Reusable project preview viewport rendered inside the unified project monolith card.
 * - Renders the real project screenshot sharply when `project.screenshotUrl` is configured.
 * - Renders a clean, high-visibility obsidian architectural schematic when no screenshot
 *   is attached yet so both the focal card and flanking 3D cards stay vivid and unmistakable.
 */
export const ProjectPreviewMedia: React.FC<ProjectPreviewMediaProps> = ({
  project,
  isActive,
  parallaxX = 0,
  parallaxY = 0,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [project.screenshotUrl]);

  const hasScreenshot = Boolean(project.screenshotUrl.trim()) && !imgFailed;

  if (hasScreenshot) {
    return (
      <div className="relative h-full w-full overflow-hidden bg-[#05080E]">
        <img
          src={project.screenshotUrl}
          alt={project.screenshotAlt || project.title}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setImgFailed(true)}
          style={
            isActive
              ? {
                  transform: `scale(1.03) translate3d(${(parallaxX * -7).toFixed(2)}px, ${(parallaxY * -5).toFixed(2)}px, 0)`,
                  transition: 'transform 160ms ease-out',
                }
              : undefined
          }
          className="h-full w-full object-cover object-top select-none"
        />
        {!isActive && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[#04080F]/22"
          />
        )}
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#0a121b]/32 select-none">
      {/* Recessed precision coordinate mesh matching the 3D floor grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(130, 210, 228, 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(130, 210, 228, 0.06) 1px, transparent 1px)',
          backgroundSize: '30px 30px',
          transform: isActive
            ? `translate3d(${(parallaxX * 6).toFixed(2)}px, ${(parallaxY * 5).toFixed(2)}px, 0)`
            : undefined,
          transition: 'transform 180ms ease-out',
        }}
      />

      {/* Upward optical lens wash matching the central white-cyan projector core below */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: isActive
            ? 'radial-gradient(ellipse at 50% 108%, rgba(190, 255, 255, 0.16) 0%, rgba(0, 229, 255, 0.07) 34%, rgba(10, 18, 28, 0) 68%), radial-gradient(ellipse at 50% 0%, rgba(140, 178, 204, 0.1) 0%, rgba(10, 18, 28, 0) 56%)'
            : 'radial-gradient(ellipse at 50% 108%, rgba(150, 240, 255, 0.11) 0%, rgba(10, 18, 28, 0) 64%)',
        }}
      />

      {/* Bespoke Parallax Architectural Blueprint Visual */}
      <div
        className="relative z-10 h-full w-full px-3 py-2 sm:px-5 sm:py-3"
        style={
          isActive
            ? {
                transform: `translate3d(${(parallaxX * -9).toFixed(2)}px, ${(parallaxY * -7).toFixed(2)}px, 0)`,
                transition: 'transform 160ms ease-out',
              }
            : undefined
        }
      >
        <ArchitecturalSchematic projectId={project.id} isActive={isActive} />
      </div>

      {/* Ultra-subtle optical glass micro-texture */}
      {isActive && (
        <div
          aria-hidden="true"
          className="holo-scanlines pointer-events-none absolute inset-0 opacity-10"
        />
      )}
    </div>
  );
};
