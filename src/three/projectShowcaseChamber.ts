import * as THREE from 'three';

export interface StageBasaltMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface ProjectStageChamberHandle {
  root: THREE.Group;
  getPickTargets: () => THREE.Object3D[];
  update: (
    elapsed: number,
    delta: number,
    pointerX: number,
    pointerY: number,
    activeProjectIdx: number,
    reducedMotion: boolean,
    bladeRevealAllowed?: boolean,
    floorFadeMix?: number
  ) => void;
  dispose: () => void;
}

export const CORRIDOR_NODE_COUNT = 5;
export const RACK_W = 2.6;
export const RACK_GAP = 0.1; // <= 0.12 tight data-center spacing
export const CORRIDOR_RACK_SPACING = RACK_W + RACK_GAP; // 2.70 continuous row pitch
export const CORRIDOR_FIRST_RACK_Z = 3.2;

// Deterministic per-node active bay heights (all well-framed in 2..5 so NODE 05 never foreshortens low)
const NODE_ACTIVE_BAYS = [3, 5, 2, 4, 3] as const;

const BAY_COUNT = 8;
const FLOOR_Y = -2.65;
export const CORRIDOR_EYE_Y = FLOOR_Y + 1.75; // -0.90 chamber-local (eye level 1.75m above floor)
export const CORRIDOR_MEZZANINE_Y = FLOOR_Y + 6.2; // +3.55 chamber-local (elevated mezzanine 6.2m above floor)
const CEILING_Y = 4.65; // raised so overhead trays sit cleanly above mezzanine camera at +3.55
const CEILING_SLAB_Y = CEILING_Y + 0.65; // 5.30
const RACK_H = 5.15;
const RACK_D = 1.65;
const RACK_X = 3.85; // inner rack face at ±3.025
const OUTER_RACK_X = 8.95; // outer secondary aisle rack rows behind main rows
const AISLE_HALF_WIDTH = 3.0; // clear central aisle half-width
const HALL_HALF_WIDTH = 11.4; // enclosing perimeter left/right walls
const HALL_FRONT_Z = 19.5; // chamber-local front wall
const HALL_BACK_Z = -29.5; // chamber-local back wall

// Exported chamber-local camera clamp bounds (caller adds root.position offsets)
export const CORRIDOR_BOUNDS = {
  aisleHalfWidth: AISLE_HALF_WIDTH,
  minX: -AISLE_HALF_WIDTH + 0.6, // -2.4
  maxX: AISLE_HALF_WIDTH - 0.6, // +2.4
  minY: FLOOR_Y + 1.2, // -1.45
  maxY: CEILING_SLAB_Y - 0.6, // +3.90
  minZ: HALL_BACK_Z + 1.5, // -28.0
  maxZ: HALL_FRONT_Z - 1.5, // +18.0
  hallBackZ: HALL_BACK_Z,
  hallFrontZ: HALL_FRONT_Z,
} as const;

const PLINTH_H = 0.22;
const TOP_CAP_H = 0.48;
const BAY_CAVITY_START_Y = 0.28;
const BAY_CAVITY_END_Y = RACK_H - TOP_CAP_H - 0.07; // 4.60
const BAY_PITCH = (BAY_CAVITY_END_Y - BAY_CAVITY_START_Y) / BAY_COUNT; // 0.54
const BAY_HEIGHT = 0.485;
const FRONT_FACE_X = RACK_D * 0.5 - 0.12; // 0.705 — exact flush bezel plane
const ACTIVE_BLADE_SLIDE_MAX = 0.55; // exact 0.0 -> 0.55 extension offset

function createStageRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * High-detail procedural PBR maps for brushed anodized cabinet steel (#141920).
 * Target effective values: metalness 0.78, roughness ~0.48 (use material.roughness = 1.0).
 */
function createBrushedSteelPBRTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const actx = aCanvas.getContext('2d');

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bctx = bCanvas.getContext('2d');

  const rng = createStageRng(7331);

  if (actx && rctx && bctx) {
    actx.fillStyle = '#141920';
    actx.fillRect(0, 0, size, size);

    // Roughness centered at ~0.48 (122/255)
    rctx.fillStyle = '#7a7a7a';
    rctx.fillRect(0, 0, size, size);

    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);

    // Fine directional horizontal brushing streaks
    for (let y = 0; y < size; y++) {
      const n = rng();
      const baseR = 17 + Math.floor(n * 8);
      const baseG = 22 + Math.floor(n * 9);
      const baseB = 28 + Math.floor(n * 11);
      actx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
      actx.fillRect(0, y, size, 1);

      const rv = Math.floor(108 + n * 30); // 0.42..0.54 (mean ~0.48)
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(0, y, size, 1);

      const bv = Math.floor(114 + n * 28);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(0, y, size, 1);
    }

    // Subtle secondary cross-scratches & anodized mottling
    for (let i = 0; i < 480; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const w = 24 + rng() * 96;
      const bright = rng() > 0.5;
      actx.fillStyle = bright ? 'rgba(38,48,60,0.16)' : 'rgba(8,11,16,0.18)';
      actx.fillRect(x, y, w, 1);
      rctx.fillStyle = bright ? 'rgba(98,98,98,0.28)' : 'rgba(146,146,146,0.28)';
      rctx.fillRect(x, y, w, 1);
      bctx.fillStyle = bright ? 'rgba(165,165,165,0.25)' : 'rgba(95,95,95,0.25)';
      bctx.fillRect(x, y, w, 1);
    }
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 3);
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 3);
  roughnessMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 3);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap, bumpMap };
}

/**
 * Perforated dark anodized side panel texture for rack cabinet flanks.
 */
function createPerforatedSidePanelPBR(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const actx = aCanvas.getContext('2d');

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bctx = bCanvas.getContext('2d');

  if (actx && rctx && bctx) {
    actx.fillStyle = '#131921';
    actx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#828282';
    rctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#b0b0b0';
    bctx.fillRect(0, 0, size, size);

    // Outer frame border
    actx.strokeStyle = '#1e2733';
    actx.lineWidth = 10;
    actx.strokeRect(5, 5, size - 10, size - 10);

    // Staggered louver/hex perforations inside inset area
    const pad = 22;
    for (let y = pad; y < size - pad; y += 10) {
      const shift = ((y / 10) % 2) * 5;
      for (let x = pad + shift; x < size - pad; x += 10) {
        actx.fillStyle = '#070a0f';
        actx.fillRect(x, y, 5, 5);
        rctx.fillStyle = '#c8c8c8';
        rctx.fillRect(x, y, 5, 5);
        bctx.fillStyle = '#262626';
        bctx.fillRect(x, y, 5, 5);
      }
    }
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 2);
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 2);
  roughnessMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 2);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap, bumpMap };
}

/**
 * Raised dark-slate industrial floor tiles (#0d1117), roughness 0.22..0.32 inside tile faces,
 * crisp recessed grid seams for sharp overhead reflections.
 */
function createFloorTilePBRTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const actx = aCanvas.getContext('2d');

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bctx = bCanvas.getContext('2d');

  const rng = createStageRng(8812);

  if (actx && rctx && bctx) {
    // Deep recessed grout bed
    actx.fillStyle = '#06090d';
    actx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#9e9e9e'; // rougher grout seam (~0.62)
    rctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#222222';
    bctx.fillRect(0, 0, size, size);

    const tile = size / 2;
    for (let tx = 0; tx < 2; tx++) {
      for (let ty = 0; ty < 2; ty++) {
        const x0 = tx * tile;
        const y0 = ty * tile;

        // Raised dark-slate industrial tile face (#0d1117 with subtle per-tile tint shift)
        actx.fillStyle = (tx + ty) % 2 === 0 ? '#0d1117' : '#0f141b';
        actx.fillRect(x0 + 4, y0 + 4, tile - 8, tile - 8);

        // Tile bevel highlight line catching crisp reflections
        actx.strokeStyle = '#18202b';
        actx.lineWidth = 2;
        actx.strokeRect(x0 + 5, y0 + 5, tile - 10, tile - 10);

        // Smooth polished slate roughness inside face: 56..82 (0.22..0.32)
        const baseRough = 58 + Math.floor(rng() * 14);
        rctx.fillStyle = `rgb(${baseRough},${baseRough},${baseRough})`;
        rctx.fillRect(x0 + 4, y0 + 4, tile - 8, tile - 8);

        // Subtle composite slate surface micro-mottling
        for (let g = 0; g < 220; g++) {
          const gx = x0 + 6 + rng() * (tile - 12);
          const gy = y0 + 6 + rng() * (tile - 12);
          const gw = 2 + rng() * 6;
          const gh = 2 + rng() * 6;
          actx.fillStyle =
            rng() > 0.5 ? 'rgba(26,34,46,0.22)' : 'rgba(5,8,12,0.25)';
          actx.fillRect(gx, gy, gw, gh);

          const rv = 56 + Math.floor(rng() * 26); // stays strictly in 0.22..0.32
          rctx.fillStyle = `rgba(${rv},${rv},${rv},0.45)`;
          rctx.fillRect(gx, gy, gw, gh);
        }

        // Raised flat tile height in bump map + tiny corner anti-static fastener bolts
        bctx.fillStyle = '#c8c8c8';
        bctx.fillRect(x0 + 4, y0 + 4, tile - 8, tile - 8);
        const bolts = [
          [x0 + 14, y0 + 14],
          [x0 + tile - 14, y0 + 14],
          [x0 + 14, y0 + tile - 14],
          [x0 + tile - 14, y0 + tile - 14],
        ];
        bolts.forEach(([bx, by]) => {
          actx.fillStyle = '#1b2430';
          actx.beginPath();
          actx.arc(bx, by, 2.2, 0, Math.PI * 2);
          actx.fill();
          bctx.fillStyle = '#505050';
          bctx.beginPath();
          bctx.arc(bx, by, 2.4, 0, Math.PI * 2);
          bctx.fill();
        });
      }
    }
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(10, 22);
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(10, 22);
  roughnessMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(10, 22);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap, bumpMap };
}

/**
 * Single 2U/4U server blade front bezel PBR texture set (color + roughness + bump + emissive).
 * Includes perforated hex/slit vents, drive bay latches, dual mini cooling fans, and micro dot-matrix LEDs.
 */
function createBladeBezelPBRTextures(
  seed: number,
  maxAnisotropy: number
): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 128;

  const aCanvas = document.createElement('canvas');
  aCanvas.width = w;
  aCanvas.height = h;
  const actx = aCanvas.getContext('2d');

  const rCanvas = document.createElement('canvas');
  rCanvas.width = w;
  rCanvas.height = h;
  const rctx = rCanvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = w;
  bCanvas.height = h;
  const bctx = bCanvas.getContext('2d');

  const eCanvas = document.createElement('canvas');
  eCanvas.width = w;
  eCanvas.height = h;
  const ectx = eCanvas.getContext('2d');

  const rng = createStageRng(seed);

  if (actx && rctx && bctx && ectx) {
    // Anodized dark steel blade faceplate (#141b23)
    actx.fillStyle = '#141b23';
    actx.fillRect(0, 0, w, h);
    rctx.fillStyle = '#7e7e7e'; // ~0.49
    rctx.fillRect(0, 0, w, h);
    bctx.fillStyle = '#929292';
    bctx.fillRect(0, 0, w, h);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, w, h);

    // Top/bottom machined chamfer lines
    actx.fillStyle = '#2d3a48';
    actx.fillRect(2, 2, w - 4, 2);
    actx.fillStyle = '#090d12';
    actx.fillRect(2, h - 4, w - 4, 2);
    bctx.fillStyle = '#dedede';
    bctx.fillRect(2, 2, w - 4, 2);
    bctx.fillStyle = '#383838';
    bctx.fillRect(2, h - 4, w - 4, 2);

    // Left & right rack ear flanges + drive-bay latch mechanisms
    [0, w - 28].forEach((ex) => {
      actx.fillStyle = '#1c2530';
      actx.fillRect(ex + 2, 6, 24, h - 12);
      actx.fillStyle = '#3d4d5e';
      actx.fillRect(ex + 9, 18, 6, h - 36);
      rctx.fillStyle = '#585858';
      rctx.fillRect(ex + 9, 18, 6, h - 36);
      bctx.fillStyle = '#e0e0e0';
      bctx.fillRect(ex + 9, 18, 6, h - 36);

      // Rack mounting screws
      actx.fillStyle = '#607285';
      actx.beginPath();
      actx.arc(ex + 14, 14, 3, 0, Math.PI * 2);
      actx.arc(ex + 14, h - 14, 3, 0, Math.PI * 2);
      actx.fill();
    });

    // Dual mini cooling fans behind circular perforated grilles (left-center & right-center)
    const fanCenters = [108, 368];
    fanCenters.forEach((fx) => {
      const fy = h / 2;
      const rad = 42;

      // Dark fan cavity recess
      actx.fillStyle = '#06090d';
      actx.beginPath();
      actx.arc(fx, fy, rad, 0, Math.PI * 2);
      actx.fill();
      bctx.fillStyle = '#181818';
      bctx.beginPath();
      bctx.arc(fx, fy, rad, 0, Math.PI * 2);
      bctx.fill();

      // Fan rotor blades behind grille
      actx.save();
      actx.translate(fx, fy);
      actx.fillStyle = '#1d2733';
      for (let b = 0; b < 7; b++) {
        actx.rotate((Math.PI * 2) / 7);
        actx.fillRect(6, -5, 28, 10);
      }
      actx.fillStyle = '#364454';
      actx.beginPath();
      actx.arc(0, 0, 12, 0, Math.PI * 2);
      actx.fill();
      actx.restore();

      // Outer brushed bezel ring + protective wire grille
      actx.strokeStyle = '#2d3946';
      actx.lineWidth = 4;
      actx.beginPath();
      actx.arc(fx, fy, rad, 0, Math.PI * 2);
      actx.stroke();
      actx.strokeStyle = '#1d2834';
      actx.lineWidth = 1.5;
      actx.beginPath();
      actx.arc(fx, fy, rad * 0.68, 0, Math.PI * 2);
      actx.arc(fx, fy, rad * 0.36, 0, Math.PI * 2);
      actx.stroke();

      // Subtle concentric mesh slits
      rctx.strokeStyle = '#5c5c5c';
      rctx.lineWidth = 3;
      rctx.beginPath();
      rctx.arc(fx, fy, rad, 0, Math.PI * 2);
      rctx.stroke();
    });

    // Center hot-swap drive bays (3 bays between the two fans) with hex/slit vents & latches
    for (let d = 0; d < 3; d++) {
      const bx = 166 + d * 52;
      actx.fillStyle = '#0d131a';
      actx.fillRect(bx, 18, 46, h - 36);
      actx.strokeStyle = '#293746';
      actx.lineWidth = 1.5;
      actx.strokeRect(bx, 18, 46, h - 36);
      bctx.fillStyle = '#5c5c5c';
      bctx.fillRect(bx + 2, 20, 42, h - 40);

      // Hex-staggered perforation slits
      for (let vy = 26; vy < h - 26; vy += 9) {
        const off = ((vy - 26) / 9) % 2 === 0 ? 0 : 4;
        for (let vx = bx + 6 + off; vx < bx + 36; vx += 8) {
          actx.fillStyle = '#040609';
          actx.fillRect(vx, vy, 5, 5);
          bctx.fillStyle = '#1a1a1a';
          bctx.fillRect(vx, vy, 5, 5);
        }
      }

      // Metallic drive latch pull bar at bottom of bay
      actx.fillStyle = '#384859';
      actx.fillRect(bx + 6, h - 30, 26, 7);
      rctx.fillStyle = '#545454';
      rctx.fillRect(bx + 6, h - 30, 26, 7);
      bctx.fillStyle = '#dcdcdc';
      bctx.fillRect(bx + 6, h - 30, 26, 7);

      // Tiny standby green/cyan micro-LED dot per bay
      if (rng() > 0.2) {
        ectx.fillStyle = rng() > 0.45 ? '#00d8ff' : '#1ad98f';
        ectx.fillRect(bx + 36, 26, 4, 4);
      }
      if (rng() > 0.65) {
        ectx.fillStyle = '#009bb5';
        ectx.fillRect(bx + 36, 36, 4, 3);
      }
    }

    // Left micro-vent slit bank
    for (let s = 0; s < 3; s++) {
      const sx = 38 + s * 6;
      actx.fillStyle = '#060a0e';
      actx.fillRect(sx, 24, 3, h - 48);
      bctx.fillStyle = '#1e1e1e';
      bctx.fillRect(sx, 24, 3, h - 48);
    }

    // Right micro dot-matrix telemetry LED grid (crisp pinpoints, standby green/cyan)
    const dotX = 428;
    const dotY = 30;
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 7; col++) {
        const px = dotX + col * 7;
        const py = dotY + row * 12;
        actx.fillStyle = '#0a0f15';
        actx.fillRect(px, py, 4, 4);
        if (rng() > 0.56) {
          const isGreen = row === 4 ? rng() > 0.35 : rng() > 0.72;
          ectx.fillStyle = isGreen ? '#1ad98f' : '#00e5ff';
          ectx.fillRect(px, py, 3, 3);
        }
      }
    }

    // Subtle silkscreen unit ID tick marks
    actx.fillStyle = '#4f6275';
    actx.fillRect(428, h - 24, 44, 2);
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(eCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap, bumpMap, emissiveMap };
}

/**
 * Crisp matte top-bezel signage (`NODE 01` .. `NODE 05`) — ZERO glowing halo behind text.
 * Used with lit MeshStandardMaterial so it reads like screen-printed anodized aluminum.
 */
function createMatteSignageTexture(
  label: string,
  sublabel: string,
  active: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 512;
  const h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Matte dark slate anodized aluminum plaque
    ctx.fillStyle = '#0d1218';
    ctx.fillRect(0, 0, w, h);

    // Subtle machined border seam
    ctx.strokeStyle = active ? '#2d4b59' : '#263a47';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    // Corner mounting rivets
    ctx.fillStyle = '#334252';
    [
      [14, 14],
      [w - 14, 14],
      [14, h - 14],
      [w - 14, h - 14],
    ].forEach(([rx, ry]) => {
      ctx.beginPath();
      ctx.arc(rx, ry, 3, 0, Math.PI * 2);
      ctx.fill();
    });

    // Crisp matte etched typography (no halo/glow)
    ctx.font = '600 40px "JetBrains Mono", ui-monospace, monospace';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = active ? '#d8e6f2' : '#96aab9';
    ctx.fillText(label, 36, 40);

    ctx.font = '500 13px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = active ? '#6ca8bc' : '#58788a';
    ctx.fillText(sublabel, 38, 70);

    // Tiny status LED square indicators (flat matte, no bloom halo)
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = active
        ? i < 3
          ? '#00a8be'
          : '#1b4752'
        : i < 2
          ? '#1e6e7d'
          : '#152530';
      ctx.fillRect(w - 94 + i * 16, 40, 8, 16);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Crisp matte faceplate for the extended active GPU chassis.
 */
function createActiveBladeFaceplate(
  codeText: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 1024;
  const h = 144;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#141c25';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#2d3c4d';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    // Left machined pull handle recess
    ctx.fillStyle = '#0d131a';
    ctx.fillRect(22, 22, 74, h - 44);
    ctx.fillStyle = '#4e6073';
    ctx.fillRect(42, 34, 12, h - 68);

    // Right vented intake louver slots
    for (let vx = w - 244; vx < w - 110; vx += 14) {
      ctx.fillStyle = '#070b10';
      ctx.fillRect(vx, 28, 7, h - 56);
    }

    // Crisp right pull handle
    ctx.fillStyle = '#0d131a';
    ctx.fillRect(w - 96, 22, 74, h - 44);
    ctx.fillStyle = '#4e6073';
    ctx.fillRect(w - 54, 34, 12, h - 68);

    // Crisp technical label etched on chassis face
    ctx.font = '600 32px "JetBrains Mono", ui-monospace, monospace';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#c8dae8';
    ctx.fillText(codeText, 126, h / 2 - 6);

    ctx.font = '500 16px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#5d8a9c';
    ctx.fillText('LIQUID-COOLED // 4U COMPUTE BLADE', 126, h / 2 + 28);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Dark PCB baseboard inside the active GPU chassis.
 */
function createDarkPcbTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const size = 512;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const actx = aCanvas.getContext('2d');

  const eCanvas = document.createElement('canvas');
  eCanvas.width = size;
  eCanvas.height = size;
  const ectx = eCanvas.getContext('2d');

  if (actx && ectx) {
    actx.fillStyle = '#0b1218';
    actx.fillRect(0, 0, size, size);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, size, size);

    actx.strokeStyle = '#1b2836';
    actx.lineWidth = 1.5;
    for (let i = 0; i <= size; i += 48) {
      actx.beginPath();
      actx.moveTo(i, 0);
      actx.lineTo(i, size);
      actx.stroke();
      actx.beginPath();
      actx.moveTo(0, i);
      actx.lineTo(size, i);
      actx.stroke();
    }

    // Subtle hairline cyan data traces
    for (let i = 0; i < 10; i++) {
      const y = 32 + i * 46;
      ectx.strokeStyle = i % 2 === 0 ? '#007a8c' : '#003e4a';
      ectx.lineWidth = 1.5;
      ectx.beginPath();
      ectx.moveTo(0, y);
      ectx.lineTo(150 + (i % 4) * 20, y);
      ectx.lineTo(174 + (i % 4) * 20, y + (i % 2 === 0 ? 12 : -12));
      ectx.lineTo(512, y + (i % 2 === 0 ? 12 : -12));
      ectx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(eCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAnisotropy;

  return { map, emissiveMap };
}

/**
 * Very faint inlaid cyan circuit trace overlay (max opacity 0.25, NOT blinding neon grid lines).
 */
function createSubtleFloorCircuitMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uActiveZ: { value: CORRIDOR_FIRST_RACK_Z },
      uPulseAge: { value: 10.0 },
      uFadeMix: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = vec3(position.x, 0.0, -position.y - 5.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uActiveZ;
      uniform float uPulseAge;
      uniform float uFadeMix;
      varying vec3 vLocalPos;

      void main() {
        vec2 p = vLocalPos.xz;
        // Razor-thin inlaid traces along aisle tile seams
        float traceA = exp(-pow((abs(p.x) - 1.18) / 0.0085, 2.0));
        float traceB = exp(-pow((abs(p.x) - 2.86) / 0.0095, 2.0));
        float crossSeam = exp(-pow((fract(p.y * 0.27) - 0.5) / 0.009, 2.0))
          * smoothstep(1.18, 1.22, abs(p.x))
          * smoothstep(2.90, 2.82, abs(p.x));

        float packet = pow(0.5 + 0.5 * sin(p.y * 0.55 - uTime * 1.6), 22.0);

        float dBlade = length(vec2(p.x + 1.85, p.y - uActiveZ));
        float pool = exp(-dBlade * dBlade * 0.22);

        float ringR = uPulseAge * 7.2;
        float switchRing = exp(-pow((dBlade - ringR) / 0.24, 2.0)) * exp(-uPulseAge * 2.4);

        float distFade = exp(-pow(max(0.0, -p.y + 6.0) * 0.036, 2.0));

        float alpha = (
          traceA * (0.08 + packet * 0.14) +
          traceB * (0.10 + pool * 0.12) +
          crossSeam * 0.045 +
          pool * 0.05 +
          switchRing * 0.1
        ) * distFade * clamp(uFadeMix, 0.0, 1.0);

        vec3 col = mix(vec3(0.0, 0.42, 0.52), vec3(0.0, 0.85, 0.96), pool * 0.5 + packet * 0.4);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.22));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

/**
 * Subtle cyan liquid-cooling loop tubes (razor-sharp highlight, never blows out into white blob).
 */
function createSubtleCoolantMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uActive: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uActive;
      varying vec2 vUv;
      void main() {
        float braid = 0.86 + 0.14 * sin(vUv.x * 92.0 + vUv.y * 18.0) * sin(vUv.x * 92.0 - vUv.y * 18.0);
        float flow = pow(0.5 + 0.5 * sin(vUv.x * 16.0 - uTime * 3.2), 5.0);
        vec3 base = vec3(0.0, 0.34, 0.44);
        vec3 pulse = vec3(0.0, 0.88, 0.98); // subtle selective bloom right around 0.88
        vec3 col = mix(base, pulse, 0.25 + flow * 0.65) * braid * clamp(uActive, 0.45, 1.0);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Thin, sharp holographic scanning ring centered directly around the extended GPU blade.
 */
function createSharpScanRingMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        vec2 c = vUv * 2.0 - 1.0;
        float r = length(c);
        float a = atan(c.y, c.x);

        float ringOuter = exp(-pow((r - 0.94) / 0.0042, 2.0));
        float seg = smoothstep(0.15, 0.26, sin(a * 6.0 - uTime * 0.55));
        float ringInner = exp(-pow((r - 0.82) / 0.0032, 2.0));
        float sweep = pow(0.5 + 0.5 * cos(a + uTime * 1.1), 12.0);
        float ticks = exp(-pow((r - 0.88) / 0.014, 2.0)) *
          smoothstep(0.90, 0.97, abs(sin(a * 32.0)));

        float alpha = (
          ringOuter * (0.28 + seg * 0.55) +
          ringInner * (0.18 + sweep * 0.48) +
          ticks * 0.22
        ) * uIntensity * 0.52;

        if (alpha <= 0.008) discard;
        gl_FragColor = vec4(vec3(0.0, 0.86, 0.95), clamp(alpha, 0.0, 0.48));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function createBeveledPillarGeo(w: number, d: number, h: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const hw = w * 0.5;
  const hd = d * 0.5;
  const ch = 0.028;
  s.moveTo(-hw + ch, -hd);
  s.lineTo(hw - ch, -hd);
  s.lineTo(hw, -hd + ch);
  s.lineTo(hw, hd - ch);
  s.lineTo(hw - ch, hd);
  s.lineTo(-hw + ch, hd);
  s.lineTo(-hw, hd - ch);
  s.lineTo(-hw, -hd + ch);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: h,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * CH.04 // "THE INFERENCE CORRIDOR" — Photorealistic PBR GPU Server Room
 */
export function buildProjectStageChamber(
  centerY: number,
  centerZ: number,
  glowTex: THREE.Texture,
  _basaltMaps: StageBasaltMaps,
  _circuitTex: THREE.CanvasTexture,
  lowDetail = false
): ProjectStageChamberHandle {
  const root = new THREE.Group();
  root.position.set(0, centerY, centerZ);

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposableTexs.push(t);
    return t;
  };

  const maxAniso = lowDetail ? 4 : 8;

  // =========================================================================
  // 1. PROCEDURAL PBR TEXTURES & MATERIALS
  // =========================================================================
  const steelMaps = createBrushedSteelPBRTextures(maxAniso);
  trackTex(steelMaps.map);
  trackTex(steelMaps.roughnessMap);
  trackTex(steelMaps.bumpMap);

  const sidePerfMaps = createPerforatedSidePanelPBR(maxAniso);
  trackTex(sidePerfMaps.map);
  trackTex(sidePerfMaps.roughnessMap);
  trackTex(sidePerfMaps.bumpMap);

  const floorMaps = createFloorTilePBRTextures(maxAniso);
  trackTex(floorMaps.map);
  trackTex(floorMaps.roughnessMap);
  trackTex(floorMaps.bumpMap);

  const bezelMapsA = createBladeBezelPBRTextures(3101, maxAniso);
  const bezelMapsB = createBladeBezelPBRTextures(5209, maxAniso);
  [bezelMapsA, bezelMapsB].forEach((bm) => {
    trackTex(bm.map);
    trackTex(bm.roughnessMap);
    trackTex(bm.bumpMap);
    trackTex(bm.emissiveMap);
  });

  const pcbMaps = createDarkPcbTextures(maxAniso);
  trackTex(pcbMaps.map);
  trackTex(pcbMaps.emissiveMap);

  // Brushed anodized cabinet frame steel (#141920, metalness 0.78, roughness ~0.48 via map)
  const anodizedSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: steelMaps.map,
      roughnessMap: steelMaps.roughnessMap,
      bumpMap: steelMaps.bumpMap,
      bumpScale: 0.008,
      metalness: 0.78,
      roughness: 1.0,
      envMapIntensity: 0.9,
    })
  );

  // Slightly brighter brushed trim for horizontal rail seams, top caps & corner pillars
  const railSeamSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x242e3b,
      roughnessMap: steelMaps.roughnessMap,
      metalness: 0.82,
      roughness: 0.72,
      envMapIntensity: 0.95,
    })
  );

  // Perforated dark anodized side panels
  const perfSideMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sidePerfMaps.map,
      roughnessMap: sidePerfMaps.roughnessMap,
      bumpMap: sidePerfMaps.bumpMap,
      bumpScale: 0.015,
      metalness: 0.68,
      roughness: 1.0,
      envMapIntensity: 0.75,
    })
  );

  // Matte-dark industrial cable tray & sleeve material (#1a2430)
  const conduitSleeveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a2430,
      metalness: 0.25,
      roughness: 0.68,
      envMapIntensity: 0.55,
    })
  );

  // Thick solid chassis walls & GPU shrouds inside extended blade
  const chassisMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2834,
      roughnessMap: steelMaps.roughnessMap,
      bumpMap: steelMaps.bumpMap,
      bumpScale: 0.006,
      metalness: 0.74,
      roughness: 0.82,
      envMapIntensity: 1.0,
    })
  );

  const gpuShroudMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x232f3d,
      metalness: 0.62,
      roughness: 0.36,
      envMapIntensity: 1.05,
    })
  );

  // Heavy brushed stainless steel telescopic rails & heatsink fins (softened roughness to eliminate glare hotspot)
  const telescopicRailMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x768799,
      metalness: 0.88,
      roughness: 0.36,
      envMapIntensity: 0.9,
    })
  );

  const heatsinkFinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8698ab,
      metalness: 0.86,
      roughness: 0.34,
      envMapIntensity: 0.92,
    })
  );

  // Continuous 3-tier server bay front bezel materials (100% active / 80% adjacent / 55% farther)
  const makeTierBayMat = (
    maps: typeof bezelMapsA,
    emissiveIntensity: number,
    envMapIntensity: number
  ) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: maps.map,
        roughnessMap: maps.roughnessMap,
        bumpMap: maps.bumpMap,
        bumpScale: 0.012,
        emissiveMap: maps.emissiveMap,
        emissive: 0xffffff,
        emissiveIntensity,
        metalness: 0.66,
        roughness: 1.0,
        envMapIntensity,
      })
    );

  const tierBayMatsA = [
    makeTierBayMat(bezelMapsA, 0.78, 1.05),
    makeTierBayMat(bezelMapsA, 0.62, 0.95),
    makeTierBayMat(bezelMapsA, 0.48, 0.86),
  ] as const;

  const tierBayMatsB = [
    makeTierBayMat(bezelMapsB, 0.72, 1.05),
    makeTierBayMat(bezelMapsB, 0.56, 0.95),
    makeTierBayMat(bezelMapsB, 0.44, 0.86),
  ] as const;

  const pcbBaseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x101821,
      map: pcbMaps.map,
      emissiveMap: pcbMaps.emissiveMap,
      emissive: 0x00c8e0,
      emissiveIntensity: 0.48,
      roughness: 0.42,
      metalness: 0.45,
      envMapIntensity: 0.7,
    })
  );

  // Continuous 3-tier cyan/teal edge & accent LED materials (100% / 80% / 55%, no dark shut-off emerald!)
  const tierEdgeMats = [
    trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.08, 0.96, 1.08),
        toneMapped: false,
      })
    ),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.06, 0.77, 0.86),
        toneMapped: false,
      })
    ),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.045, 0.53, 0.6),
        toneMapped: false,
      })
    ),
  ] as const;

  // Subtle pulsing micro-LED activity material (per-instance color drives exact 100/80/55% tiers)
  const microLedGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.024, 0.048));
  const microLedMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    })
  );

  // Subtle status fiber embedded in overhead conduit bundles (#00e5ff restrained luminance)
  const fiberStatusMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.0, 0.68, 0.8),
      toneMapped: false,
    })
  );

  // Neutral cool-white overhead ceiling diffuser strips (#e8f3ff softened to avoid glare hotspot)
  const ceilingDiffuserMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.72, 0.78, 0.84),
      toneMapped: false,
    })
  );

  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x16202b,
      roughnessMap: steelMaps.roughnessMap,
      metalness: 0.35,
      roughness: 1.0,
      envMapIntensity: 0.72,
    })
  );

  // =========================================================================
  // 2. RAISED DARK-SLATE INDUSTRIAL FLOOR TILES (#0d1117, roughness 0.22..0.32)
  // =========================================================================
  const HALL_CENTER_Z = (HALL_FRONT_Z + HALL_BACK_Z) * 0.5; // -5.0
  const HALL_W = HALL_HALF_WIDTH * 2 + 1.2; // 24.0
  const HALL_LEN = HALL_FRONT_Z - HALL_BACK_Z + 1.2; // 50.2

  const floorGeo = trackGeo(new THREE.PlaneGeometry(HALL_W, HALL_LEN));
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorMaps.map,
      roughnessMap: floorMaps.roughnessMap,
      bumpMap: floorMaps.bumpMap,
      bumpScale: 0.008,
      metalness: 0.34,
      roughness: 1.0, // map carries exact 0.22..0.32 polished slate face
      envMapIntensity: 0.55,
    })
  );
  const floorBase = new THREE.Mesh(floorGeo, floorMat);
  floorBase.rotation.x = -Math.PI / 2;
  floorBase.position.set(0, FLOOR_Y, HALL_CENTER_Z);
  root.add(floorBase);

  const floorOverlayMat = trackMat(createSubtleFloorCircuitMaterial());
  const floorOverlay = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(7.2, HALL_LEN - 2.0)),
    floorOverlayMat
  );
  floorOverlay.rotation.x = -Math.PI / 2;
  floorOverlay.position.set(0, FLOOR_Y + 0.006, HALL_CENTER_Z);
  root.add(floorOverlay);

  // Subtle recessed baseboard trim strips along left/right main aisle plinths
  const baseStripGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.014, HALL_LEN - 3.0));
  [-2.94, 2.94].forEach((sx) => {
    const strip = new THREE.Mesh(baseStripGeo, railSeamSteelMat);
    strip.position.set(sx, FLOOR_Y + 0.007, HALL_CENTER_Z);
    root.add(strip);
  });

  // =========================================================================
  // 3. ENCLOSED HYPERSCALE HALL CEILING, WALLS, PILASTERS & CONDUITS
  // =========================================================================
  const ceiling = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(HALL_W, HALL_LEN)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x0e151e, roughness: 0.85, metalness: 0.25 }))
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, CEILING_SLAB_Y, HALL_CENTER_Z);
  root.add(ceiling);

  const hallHeight = CEILING_SLAB_Y - FLOOR_Y + 0.3;
  const hallMidY = (FLOOR_Y + CEILING_SLAB_Y) * 0.5;

  // Enclosing left & right perimeter walls
  const sideWallGeo = trackGeo(new THREE.BoxGeometry(0.45, hallHeight, HALL_LEN));
  [-HALL_HALF_WIDTH, HALL_HALF_WIDTH].forEach((wx) => {
    const sw = new THREE.Mesh(sideWallGeo, wallMat);
    sw.position.set(wx, hallMidY, HALL_CENTER_Z);
    root.add(sw);
  });

  // Enclosing solid back wall and front wall (zero void visible from any camera angle)
  const endWallGeo = trackGeo(new THREE.BoxGeometry(HALL_W, hallHeight, 0.5));
  const backWallEnd = new THREE.Mesh(endWallGeo, wallMat);
  backWallEnd.position.set(0, hallMidY, HALL_BACK_Z);
  root.add(backWallEnd);

  const frontWallEnd = new THREE.Mesh(endWallGeo, wallMat);
  frontWallEnd.position.set(0, hallMidY, HALL_FRONT_Z);
  root.add(frontWallEnd);

  // Subtle architectural pilaster columns along back/front walls & side perimeter for realistic depth
  const _d = new THREE.Object3D();
  const pilasterGeo = trackGeo(new THREE.BoxGeometry(0.42, hallHeight, 0.42));
  const sidePilasterCount = 10;
  const endPilasterCount = 8;
  const pilasterInst = new THREE.InstancedMesh(
    pilasterGeo,
    railSeamSteelMat,
    sidePilasterCount * 2 + endPilasterCount
  );
  let pi = 0;
  for (let i = 0; i < sidePilasterCount; i++) {
    const pz = HALL_FRONT_Z - 3.0 - i * 4.8;
    [-HALL_HALF_WIDTH + 0.35, HALL_HALF_WIDTH - 0.35].forEach((px) => {
      _d.position.set(px, hallMidY, pz);
      _d.rotation.set(0, 0, 0);
      _d.scale.set(1, 1, 1);
      _d.updateMatrix();
      pilasterInst.setMatrixAt(pi++, _d.matrix);
    });
  }
  for (let i = 0; i < endPilasterCount; i++) {
    const px = -9.6 + (i / Math.max(1, endPilasterCount - 1)) * 19.2;
    _d.position.set(px, hallMidY, HALL_BACK_Z + 0.35);
    _d.rotation.set(0, 0, 0);
    _d.scale.set(1, 1, 1);
    _d.updateMatrix();
    pilasterInst.setMatrixAt(pi++, _d.matrix);
  }
  pilasterInst.instanceMatrix.needsUpdate = true;
  pilasterInst.computeBoundingSphere();
  root.add(pilasterInst);

  // Wide overhead structural steel roof trusses spanning full hyperscale hall
  const archCount = 12;
  const archInst = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(HALL_W - 0.8, 0.18, 0.24)),
    conduitSleeveMat,
    archCount
  );
  for (let i = 0; i < archCount; i++) {
    _d.position.set(0, CEILING_Y + 0.22, HALL_FRONT_Z - 2.6 - i * 4.2);
    _d.rotation.set(0, 0, 0);
    _d.scale.set(1, 1, 1);
    _d.updateMatrix();
    archInst.setMatrixAt(i, _d.matrix);
  }
  archInst.instanceMatrix.needsUpdate = true;
  archInst.computeBoundingSphere();
  root.add(archInst);

  // Overhead cable tray side rails + rungs running down main & outer aisles
  const railLongGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.1, HALL_LEN - 2.0));
  [-2.42, -1.42, 1.42, 2.42, -6.9, -5.9, 5.9, 6.9].forEach((rx) => {
    const r = new THREE.Mesh(railLongGeo, railSeamSteelMat);
    r.position.set(rx, CEILING_Y - 0.28, HALL_CENTER_Z);
    root.add(r);
  });

  const rungCount = 26;
  const rungGeo = trackGeo(new THREE.BoxGeometry(0.96, 0.028, 0.045));
  const rungLeft = new THREE.InstancedMesh(rungGeo, railSeamSteelMat, rungCount);
  const rungRight = new THREE.InstancedMesh(rungGeo, railSeamSteelMat, rungCount);
  for (let i = 0; i < rungCount; i++) {
    const rz = HALL_FRONT_Z - 1.8 - i * 1.85;
    _d.position.set(-1.92, CEILING_Y - 0.31, rz);
    _d.updateMatrix();
    rungLeft.setMatrixAt(i, _d.matrix);
    _d.position.set(1.92, CEILING_Y - 0.31, rz);
    _d.updateMatrix();
    rungRight.setMatrixAt(i, _d.matrix);
  }
  rungLeft.instanceMatrix.needsUpdate = true;
  rungRight.instanceMatrix.needsUpdate = true;
  rungLeft.computeBoundingSphere();
  rungRight.computeBoundingSphere();
  root.add(rungLeft, rungRight);

  // Overhead fiber-optic conduits (#1a2430 sleeves with subtle #00e5ff status fibers)
  for (let span = 0; span < 7; span++) {
    const z0 = HALL_FRONT_Z - 1.5 - span * 6.8;
    const zMid = z0 - 3.4;
    const z1 = z0 - 6.8;
    [-1.92, 1.92].forEach((sideX, sIdx) => {
      for (let c = 0; c < 3; c++) {
        const offsetX = (c - 1) * 0.22;
        const droop = 0.14 + c * 0.05;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sideX + offsetX, CEILING_Y - 0.24, z0),
          new THREE.Vector3(sideX + offsetX * 0.9, CEILING_Y - 0.24 - droop, zMid),
          new THREE.Vector3(sideX + offsetX, CEILING_Y - 0.24, z1),
        ]);
        const isStatusFiber = c === 1 && (span + sIdx) % 2 === 0;
        const cGeo = trackGeo(
          new THREE.TubeGeometry(curve, 14, isStatusFiber ? 0.012 : 0.044, 6, false)
        );
        root.add(new THREE.Mesh(cGeo, isStatusFiber ? fiberStatusMat : conduitSleeveMat));
      }
    });
  }

  // Straight continuous dark conduit trunks
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.048, HALL_LEN - 2.0, 8));
  trunkGeo.rotateX(Math.PI / 2);
  [-2.28, -1.56, 1.56, 2.28].forEach((cx) => {
    const trunk = new THREE.Mesh(trunkGeo, conduitSleeveMat);
    trunk.position.set(cx, CEILING_Y - 0.2, HALL_CENTER_Z);
    root.add(trunk);
  });

  // Cool-white overhead ceiling linear fixture housings & diffusers across center + outer aisles
  const fixtureAisles = [-6.4, 0, 6.4];
  const fixturesPerAisle = 8;
  const totalFixtures = fixtureAisles.length * fixturesPerAisle;
  const housingInst = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(0.26, 0.06, 3.2)),
    anodizedSteelMat,
    totalFixtures
  );
  const diffuserInst = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(0.14, 0.02, 3.04)),
    ceilingDiffuserMat,
    totalFixtures
  );
  let fIdx = 0;
  fixtureAisles.forEach((ax) => {
    for (let i = 0; i < fixturesPerAisle; i++) {
      const fz = HALL_FRONT_Z - 3.6 - i * 5.8;
      _d.position.set(ax, CEILING_Y - 0.06, fz);
      _d.rotation.set(0, 0, 0);
      _d.scale.set(1, 1, 1);
      _d.updateMatrix();
      housingInst.setMatrixAt(fIdx, _d.matrix);

      _d.position.set(ax, CEILING_Y - 0.098, fz);
      _d.updateMatrix();
      diffuserInst.setMatrixAt(fIdx, _d.matrix);
      fIdx++;
    }
  });
  housingInst.instanceMatrix.needsUpdate = true;
  diffuserInst.instanceMatrix.needsUpdate = true;
  housingInst.computeBoundingSphere();
  diffuserInst.computeBoundingSphere();
  root.add(housingInst, diffuserInst);

  // =========================================================================
  // 4. FULL MULTI-BAY STACKED RACKS (NODE 01 – NODE 05, 8 BAYS EACH)
  // =========================================================================
  interface HeroNodeRig {
    idx: number;
    z: number;
    activeBayIndex: number;
    slideGroup: THREE.Group;
    leftRailExt: THREE.Mesh;
    rightRailExt: THREE.Mesh;
    fanRotors: THREE.Object3D[];
    frontLedBar: THREE.Mesh;
    nvBridge: THREE.Mesh;
    fanRings: THREE.Mesh[];
    edgeStrips: THREE.Mesh[];
    bayMeshes: { mesh: THREE.Mesh; isAlt: boolean }[];
    handleMeshes: [THREE.Mesh, THREE.Mesh][];
    labelMat: THREE.MeshStandardMaterial;
    activeLabelTex: THREE.CanvasTexture;
    idleLabelTex: THREE.CanvasTexture;
    coolantMat: THREE.ShaderMaterial;
    hudRing: THREE.Mesh;
    hudRingMat: THREE.ShaderMaterial;
    holoGroup: THREE.Group;
    holoMat: THREE.MeshBasicMaterial;
    holoLineMat: THREE.LineBasicMaterial;
    holoSpinPart: THREE.Object3D;
    holoBars: THREE.Mesh[];
    holoPulseNodes: THREE.Mesh[];
    holoReticleRing: THREE.Object3D | null;
    slideAmount: number;
    bayFillLight: THREE.PointLight;
  }

  interface StaticRackRig {
    z: number;
    isLeftRow: boolean;
    edgeStrips: THREE.Mesh[];
    bayMeshes: { mesh: THREE.Mesh; isAlt: boolean }[];
  }

  interface MicroLedMeta {
    z: number;
    isLeftHeroSide: boolean;
    heroIdx: number;
    phase: number;
    speed: number;
    hueMix: number;
  }

  const NODE_CODES = [
    'NODE_01 // GPU CLUSTER PROD',
    'NODE_02 // IAM & API CLUSTER',
    'NODE_03 // XAI INFERENCE NODE',
    'NODE_04 // SOCIAL MVP CLUSTER',
    'NODE_05 // STANDBY BAY',
  ];

  const NODE_SUBLABELS = [
    'GPU CLUSTER PROD',
    'IAM & API CLUSTER',
    'XAI INFERENCE',
    'SOCIAL MVP',
    'STANDBY BAY',
  ];

  const heroNodes: HeroNodeRig[] = [];
  const staticRacks: StaticRackRig[] = [];
  const microLedMetas: MicroLedMeta[] = [];
  const microLedMatrices: THREE.Matrix4[] = [];
  const pickTargets: THREE.Object3D[] = [];
  const ledRng = createStageRng(91207);

  // Rack structural geometries
  const bevelPillarGeo = trackGeo(createBeveledPillarGeo(0.2, 0.2, RACK_H));
  const plinthGeo = trackGeo(new THREE.BoxGeometry(RACK_D + 0.08, PLINTH_H, RACK_W + 0.02));
  const topCapGeo = trackGeo(new THREE.BoxGeometry(RACK_D + 0.08, TOP_CAP_H, RACK_W + 0.02));
  const sidePanelGeo = trackGeo(new THREE.BoxGeometry(RACK_D - 0.06, RACK_H, 0.1));
  const backPanelGeo = trackGeo(new THREE.BoxGeometry(0.12, RACK_H - PLINTH_H - TOP_CAP_H, RACK_W - 0.18));
  const cableTrayGeo = trackGeo(new THREE.BoxGeometry(0.14, RACK_H - PLINTH_H - TOP_CAP_H, 0.16));
  const sideCableGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.02, RACK_H - PLINTH_H - TOP_CAP_H - 0.08, 6));
  const railDividerGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.032, RACK_W - 0.44));
  const bayWidth = RACK_W - 0.56; // 2.04m wide bay cavity leaving space for side cable trays & pillars
  const closedBayGeo = trackGeo(new THREE.BoxGeometry(0.075, BAY_HEIGHT, bayWidth));
  const bayHandleGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.18, 0.026));
  const signPlaqueGeo = trackGeo(new THREE.PlaneGeometry(1.94, 0.36));
  const rackEdgeHairGeo = trackGeo(new THREE.BoxGeometry(0.012, RACK_H - 0.72, 0.012));

  // Sliding active GPU blade geometries (thick, solid, multi-part chassis)
  const CHASSIS_L = 1.44;
  const CHASSIS_W = bayWidth - 0.14; // 1.90m fits inside bay rails
  const CHASSIS_H = BAY_HEIGHT - 0.04; // 0.445m solid 4U chassis

  const chassisBottomGeo = trackGeo(new THREE.BoxGeometry(CHASSIS_L, 0.06, CHASSIS_W));
  const chassisSideGeo = trackGeo(new THREE.BoxGeometry(CHASSIS_L, CHASSIS_H - 0.06, 0.065));
  const chassisRearGeo = trackGeo(new THREE.BoxGeometry(0.06, CHASSIS_H - 0.04, CHASSIS_W));
  const bladeFrontBezelGeo = trackGeo(new THREE.BoxGeometry(0.06, CHASSIS_H, bayWidth - 0.02));
  const bladeFaceplateGeo = trackGeo(new THREE.PlaneGeometry(bayWidth - 0.12, CHASSIS_H - 0.1));
  const bladeLedBarGeo = trackGeo(new THREE.BoxGeometry(0.014, 0.016, bayWidth - 0.24));

  // Heavy telescopic steel side rails (tucked strictly flush inside cabinet when closed!)
  const slideRailOuterGeo = trackGeo(new THREE.BoxGeometry(1.24, 0.085, 0.048));
  const slideRailInnerGeo = trackGeo(new THREE.BoxGeometry(1.18, 0.052, 0.03));

  // Internal GPU modules, ribbed heatsinks & cooling fans biased forward so 0.55m extension exposes them crisply
  const gpuShroudGeo = trackGeo(new THREE.BoxGeometry(0.68, 0.18, 0.24));
  const heatsinkFinGeo = trackGeo(new THREE.BoxGeometry(0.018, 0.22, 0.22));
  const nvBridgeGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.024, 1.38));

  const fanHousingGeo = trackGeo(new THREE.CylinderGeometry(0.165, 0.165, 0.09, 20));
  const fanHubGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.1, 12));
  const fanBladeGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.036, 0.25));
  const fanRingGeo = trackGeo(new THREE.TorusGeometry(0.166, 0.0085, 8, 28));
  fanRingGeo.rotateX(Math.PI / 2);

  // Two subtle cyan liquid-cooling tubes sweeping over the forward exposed section of the blade
  const coolCurveA = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, 0.08, -0.68),
    new THREE.Vector3(0.18, 0.28, -0.5),
    new THREE.Vector3(0.42, 0.31, -0.18),
    new THREE.Vector3(0.56, 0.26, 0.18),
    new THREE.Vector3(0.64, 0.1, 0.52),
  ]);
  const coolCurveB = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, 0.08, 0.68),
    new THREE.Vector3(0.18, 0.27, 0.48),
    new THREE.Vector3(0.42, 0.3, 0.16),
    new THREE.Vector3(0.56, 0.25, -0.2),
    new THREE.Vector3(0.64, 0.1, -0.52),
  ]);
  const coolTubeGeoA = trackGeo(new THREE.TubeGeometry(coolCurveA, 28, 0.026, 10, false));
  const coolTubeGeoB = trackGeo(new THREE.TubeGeometry(coolCurveB, 28, 0.026, 10, false));
  const scanRingGeo = trackGeo(new THREE.PlaneGeometry(2.75, 2.75));

  const rackFrontXWorld = RACK_D * 0.5 - 0.12; // FRONT_FACE_X = 0.705
  const slideClosedCenterX = FRONT_FACE_X - CHASSIS_L * 0.5; // -0.015 (front bezel flush with 0.705!)
  const railBaseX = FRONT_FACE_X - 0.62 - 0.02; // ends strictly behind FRONT_FACE_X when slide=0

  for (let i = 0; i < CORRIDOR_NODE_COUNT; i++) {
    const z = CORRIDOR_FIRST_RACK_Z - i * CORRIDOR_RACK_SPACING;
    const activeBayIndex = NODE_ACTIVE_BAYS[i] ?? 3;

    const rackGroup = new THREE.Group();
    rackGroup.position.set(-RACK_X, FLOOR_Y, z);
    root.add(rackGroup);

    // Base plinth & top cap (anodized steel)
    const plinth = new THREE.Mesh(plinthGeo, anodizedSteelMat);
    plinth.position.y = PLINTH_H * 0.5;
    rackGroup.add(plinth);

    const topCap = new THREE.Mesh(topCapGeo, anodizedSteelMat);
    topCap.position.y = RACK_H - TOP_CAP_H * 0.5;
    rackGroup.add(topCap);

    // Perforated cabinet side panels
    [-RACK_W * 0.5 + 0.05, RACK_W * 0.5 - 0.05].forEach((sz) => {
      const side = new THREE.Mesh(sidePanelGeo, perfSideMat);
      side.position.set(-0.02, RACK_H * 0.5, sz);
      rackGroup.add(side);
    });

    // Rear solid cabinet wall
    const backWall = new THREE.Mesh(backPanelGeo, anodizedSteelMat);
    backWall.position.set(-RACK_D * 0.5 + 0.08, PLINTH_H + (RACK_H - PLINTH_H - TOP_CAP_H) * 0.5, 0);
    rackGroup.add(backWall);

    // Corner beveled steel pillars
    [-RACK_W * 0.5 + 0.1, RACK_W * 0.5 - 0.1].forEach((pz) => {
      const pillar = new THREE.Mesh(bevelPillarGeo, anodizedSteelMat);
      pillar.position.set(FRONT_FACE_X - 0.04, 0, pz);
      rackGroup.add(pillar);
    });

    // Vertical side-channel cable trays with bundled dark cables inside front flanks
    [-bayWidth * 0.5 - 0.09, bayWidth * 0.5 + 0.09].forEach((tz, sideIdx) => {
      const tray = new THREE.Mesh(cableTrayGeo, conduitSleeveMat);
      tray.position.set(FRONT_FACE_X - 0.14, PLINTH_H + (RACK_H - PLINTH_H - TOP_CAP_H) * 0.5, tz);
      rackGroup.add(tray);

      for (let c = 0; c < 3; c++) {
        const cable = new THREE.Mesh(
          sideCableGeo,
          c === 1 && sideIdx === 0 ? fiberStatusMat : conduitSleeveMat
        );
        cable.position.set(
          FRONT_FACE_X - 0.09 + c * 0.014,
          PLINTH_H + (RACK_H - PLINTH_H - TOP_CAP_H) * 0.5,
          tz + (c - 1) * 0.042
        );
        rackGroup.add(cable);
      }
    });

    // Thin subtle vertical edge status strips on outer rack pillars (continuous 100/80/55% tiers)
    const initTier = i === 0 ? 0 : i === 1 ? 1 : 2;
    const edgeStrips: THREE.Mesh[] = [];
    [-RACK_W * 0.5 + 0.025, RACK_W * 0.5 - 0.025].forEach((ez) => {
      const edge = new THREE.Mesh(rackEdgeHairGeo, tierEdgeMats[initTier]);
      edge.position.set(FRONT_FACE_X + 0.062, RACK_H * 0.5 - 0.04, ez);
      rackGroup.add(edge);
      edgeStrips.push(edge);
    });

    // Crisp matte top-bezel signage (`NODE 01` .. `NODE 05`) — ZERO glowing halo
    const idleTex = trackTex(createMatteSignageTexture(`NODE 0${i + 1}`, NODE_SUBLABELS[i], false, maxAniso));
    const activeTex = trackTex(createMatteSignageTexture(`NODE 0${i + 1}`, NODE_SUBLABELS[i], true, maxAniso));
    const labelMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: i === 0 ? 0xffffff : i === 1 ? 0xc8dae6 : 0xb4c6d4,
        map: i <= 1 ? activeTex : idleTex,
        metalness: 0.25,
        roughness: 0.72,
        envMapIntensity: 0.45,
      })
    );
    const labelMesh = new THREE.Mesh(signPlaqueGeo, labelMat);
    labelMesh.position.set(RACK_D * 0.5 + 0.042, RACK_H - TOP_CAP_H * 0.5, 0);
    labelMesh.rotation.y = Math.PI / 2;
    rackGroup.add(labelMesh);

    // Build all 8 stacked 2U/4U server bays (bayIndex 0..7) with horizontal rail seams
    // Keeping all 8 closed bay meshes + per-bay handle pairs allows randomized active bay switching without rebuilds
    for (let b = 0; b <= BAY_COUNT; b++) {
      const dividerY = BAY_CAVITY_START_Y + b * BAY_PITCH;
      const divider = new THREE.Mesh(railDividerGeo, railSeamSteelMat);
      divider.position.set(FRONT_FACE_X - 0.04, dividerY, 0);
      rackGroup.add(divider);
    }

    const bayMeshes: { mesh: THREE.Mesh; isAlt: boolean }[] = [];
    const handleMeshes: [THREE.Mesh, THREE.Mesh][] = [];
    for (let bayIdx = 0; bayIdx < BAY_COUNT; bayIdx++) {
      const bayCenterY = BAY_CAVITY_START_Y + bayIdx * BAY_PITCH + BAY_PITCH * 0.5;
      const isAlt = (bayIdx + i) % 2 !== 0;
      const bayMat = isAlt ? tierBayMatsB[initTier] : tierBayMatsA[initTier];
      const bayMesh = new THREE.Mesh(closedBayGeo, bayMat);
      bayMesh.position.set(FRONT_FACE_X - 0.0375, bayCenterY, 0);
      bayMesh.visible = bayIdx !== activeBayIndex;
      rackGroup.add(bayMesh);
      bayMeshes.push({ mesh: bayMesh, isAlt });

      const leftHandle = new THREE.Mesh(bayHandleGeo, telescopicRailMat);
      leftHandle.position.set(FRONT_FACE_X + 0.012, bayCenterY, -bayWidth * 0.5 + 0.14);
      leftHandle.visible = bayIdx !== activeBayIndex;
      rackGroup.add(leftHandle);

      const rightHandle = new THREE.Mesh(bayHandleGeo, telescopicRailMat);
      rightHandle.position.set(FRONT_FACE_X + 0.012, bayCenterY, bayWidth * 0.5 - 0.14);
      rightHandle.visible = bayIdx !== activeBayIndex;
      rackGroup.add(rightHandle);

      handleMeshes.push([leftHandle, rightHandle]);

      // Subtle micro-LED activity dots anchored on inner cable-tray flanges so open bays never expose floating LEDs
      for (const lz of [-bayWidth * 0.5 - 0.025, bayWidth * 0.5 + 0.025]) {
        _d.position.set(-RACK_X + FRONT_FACE_X + 0.008, bayCenterY + 0.14, z + lz);
        _d.rotation.set(0, 0, 0);
        _d.scale.set(1, 1, 1);
        _d.updateMatrix();
        microLedMatrices.push(_d.matrix.clone());
        microLedMetas.push({
          z,
          isLeftHeroSide: true,
          heroIdx: i,
          phase: ledRng() * Math.PI * 2,
          speed: 1.6 + ledRng() * 2.4,
          hueMix: ledRng(),
        });
      }
    }

    // =========================================================================
    // ACTIVE SLIDING BAY (`bayIndex === activeBayIndex`) ON TELESCOPIC RAILS
    // =========================================================================
    const activeBayCenterY = BAY_CAVITY_START_Y + activeBayIndex * BAY_PITCH + BAY_PITCH * 0.5;

    // Dual heavy telescopic steel side rails — sit strictly flush inside cabinet when closed!
    const leftRailExt = new THREE.Mesh(slideRailOuterGeo, telescopicRailMat);
    leftRailExt.position.set(railBaseX, activeBayCenterY - 0.06, -CHASSIS_W * 0.5 - 0.026);
    rackGroup.add(leftRailExt);
    leftRailExt.add(new THREE.Mesh(slideRailInnerGeo, railSeamSteelMat)).position.set(0.02, 0, 0.028);

    const rightRailExt = new THREE.Mesh(slideRailOuterGeo, telescopicRailMat);
    rightRailExt.position.set(railBaseX, activeBayCenterY - 0.06, CHASSIS_W * 0.5 + 0.026);
    rackGroup.add(rightRailExt);
    rightRailExt.add(new THREE.Mesh(slideRailInnerGeo, railSeamSteelMat)).position.set(0.02, 0, -0.028);

    const slideGroup = new THREE.Group();
    const initialSlide = i === 0 ? 1.0 : 0.0;
    slideGroup.position.set(
      slideClosedCenterX + initialSlide * ACTIVE_BLADE_SLIDE_MAX,
      activeBayCenterY,
      0
    );
    rackGroup.add(slideGroup);

    // Soft, off-axis dedicated fill light so extended blade reads crisply without specular glare hotspot
    // NODE 05 bay spotlight is tinted soft cyan so the Standby Bay tray never blows out to white
    const bayFillColor = i === 4 ? 0x4ee8ff : 0xb8d4e8;
    const bayFillLight = new THREE.PointLight(bayFillColor, i === 0 ? 0.56 : 0.0, 4.2, 2.2);
    bayFillLight.position.set(0.78, 0.88, 0.38);
    slideGroup.add(bayFillLight);

    // Solid bottom pan, side walls, rear bulkhead
    const basePan = new THREE.Mesh(chassisBottomGeo, chassisMetalMat);
    basePan.position.set(0, -CHASSIS_H * 0.5 + 0.03, 0);
    slideGroup.add(basePan);

    [-CHASSIS_W * 0.5 + 0.032, CHASSIS_W * 0.5 - 0.032].forEach((cz) => {
      const sideWall = new THREE.Mesh(chassisSideGeo, chassisMetalMat);
      sideWall.position.set(0, 0, cz);
      slideGroup.add(sideWall);
    });

    const rearWall = new THREE.Mesh(chassisRearGeo, anodizedSteelMat);
    rearWall.position.set(-CHASSIS_L * 0.5 + 0.03, 0, 0);
    slideGroup.add(rearWall);

    const pcbPlane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(CHASSIS_L - 0.12, CHASSIS_W - 0.12)),
      pcbBaseMat
    );
    pcbPlane.rotation.x = -Math.PI / 2;
    pcbPlane.position.set(0, -CHASSIS_H * 0.5 + 0.064, 0);
    slideGroup.add(pcbPlane);

    // Solid front anodized aluminum bezel (outer face sits EXACTLY at localX = +0.72 -> FRONT_FACE_X flush!)
    const frontBezel = new THREE.Mesh(bladeFrontBezelGeo, chassisMetalMat);
    frontBezel.position.set(CHASSIS_L * 0.5 - 0.03, 0, 0);
    slideGroup.add(frontBezel);

    const faceTex = trackTex(createActiveBladeFaceplate(NODE_CODES[i], maxAniso));
    const facePlate = new THREE.Mesh(
      bladeFaceplateGeo,
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: faceTex,
          metalness: 0.45,
          roughness: 0.52,
          envMapIntensity: 0.65,
        })
      )
    );
    facePlate.position.set(CHASSIS_L * 0.5 + 0.002, 0, 0);
    facePlate.rotation.y = Math.PI / 2;
    slideGroup.add(facePlate);

    // Crisp razor-thin front LED bar across top edge of extended blade
    const frontLedBar = new THREE.Mesh(bladeLedBarGeo, tierEdgeMats[initTier]);
    frontLedBar.position.set(CHASSIS_L * 0.5 + 0.006, CHASSIS_H * 0.5 - 0.032, 0);
    slideGroup.add(frontLedBar);

    // 4 GPU shrouds + dense ribbed metallic heatsink fins biased forward for crisp readability at 0.55m
    const finCountPerCard = lowDetail ? 9 : 14;
    const finInst = new THREE.InstancedMesh(heatsinkFinGeo, heatsinkFinMat, 4 * finCountPerCard);
    let fi = 0;
    for (let g = 0; g < 4; g++) {
      const gz = -0.58 + g * 0.386;
      const shroud = new THREE.Mesh(gpuShroudGeo, gpuShroudMat);
      shroud.position.set(0.18, -0.02, gz);
      slideGroup.add(shroud);

      for (let f = 0; f < finCountPerCard; f++) {
        const fx = -0.04 + (f / Math.max(1, finCountPerCard - 1)) * 0.48;
        _d.position.set(fx, 0.08, gz);
        _d.rotation.set(0, 0, 0);
        _d.scale.set(1, 1, 1);
        _d.updateMatrix();
        finInst.setMatrixAt(fi++, _d.matrix);
      }
    }
    finInst.instanceMatrix.needsUpdate = true;
    finInst.computeBoundingSphere();
    slideGroup.add(finInst);

    const nvBridge = new THREE.Mesh(nvBridgeGeo, tierEdgeMats[initTier]);
    nvBridge.position.set(0.32, 0.195, 0);
    slideGroup.add(nvBridge);

    // Two subtle cyan liquid-cooling loop tubes arching cleanly across exposed top section
    const coolantMat = trackMat(createSubtleCoolantMaterial());
    coolantMat.uniforms.uActive.value = i === 0 ? 1.0 : i === 1 ? 0.8 : 0.55;
    slideGroup.add(new THREE.Mesh(coolTubeGeoA, coolantMat));
    slideGroup.add(new THREE.Mesh(coolTubeGeoB, coolantMat));

    // Dual recessed top-facing cooling fans visible immediately in the extended aisle section
    const fanRotors: THREE.Object3D[] = [];
    const fanRings: THREE.Mesh[] = [];
    [-0.44, 0.44].forEach((fz) => {
      const housing = new THREE.Mesh(fanHousingGeo, chassisMetalMat);
      housing.position.set(0.5, 0.11, fz);
      slideGroup.add(housing);

      const hub = new THREE.Mesh(fanHubGeo, telescopicRailMat);
      hub.position.set(0.5, 0.115, fz);
      slideGroup.add(hub);

      const ring = new THREE.Mesh(fanRingGeo, tierEdgeMats[initTier]);
      ring.position.set(0.5, 0.16, fz);
      slideGroup.add(ring);
      fanRings.push(ring);

      const rotor = new THREE.Group();
      rotor.position.set(0.5, 0.145, fz);
      for (let b = 0; b < 5; b++) {
        const blade = new THREE.Mesh(fanBladeGeo, telescopicRailMat);
        blade.rotation.y = (b / 5) * Math.PI * 2;
        blade.rotation.x = 0.25;
        rotor.add(blade);
      }
      slideGroup.add(rotor);
      fanRotors.push(rotor);
    });

    // Thin, sharp holographic scanning ring centered directly around the extended blade
    const hudRingMat = trackMat(createSharpScanRingMaterial());
    hudRingMat.uniforms.uIntensity.value = i === 0 ? 1.0 : 0.0;
    const hudRing = new THREE.Mesh(scanRingGeo, hudRingMat);
    hudRing.position.set(0.45, 0.0, 0.0);
    hudRing.rotation.x = -Math.PI / 2;
    hudRing.visible = i === 0;
    slideGroup.add(hudRing);

    // Project-specific miniature cyan 3D hologram floating delicately above the extended blade
    const holoGroup = new THREE.Group();
    holoGroup.position.set(0.46, 0.56, 0.0);
    holoGroup.visible = i === 0;
    const holoMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x00ffff,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const holoLineMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0x5ff6ff,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const holoSpinPart = new THREE.Group();
    holoGroup.add(holoSpinPart);
    const holoBars: THREE.Mesh[] = [];
    const holoPulseNodes: THREE.Mesh[] = [];
    let holoReticleRing: THREE.Object3D | null = null;

    if (i === 0) {
      // N01 (3D Portfolio): rotating 6-chamber blueprint cube
      const outerBox = trackGeo(new THREE.BoxGeometry(0.32, 0.32, 0.32));
      holoSpinPart.add(new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(outerBox)), holoLineMat));
      const innerOffsets: [number, number, number][] = [
        [0, 0.09, 0],
        [0, -0.09, 0],
        [0.09, 0, 0],
        [-0.09, 0, 0],
        [0, 0, 0.09],
        [0, 0, -0.09],
      ];
      const chamberGeo = trackGeo(new THREE.BoxGeometry(0.068, 0.068, 0.068));
      const chamberEdges = trackGeo(new THREE.EdgesGeometry(chamberGeo));
      for (let c = 0; c < innerOffsets.length; c++) {
        const node = new THREE.Mesh(chamberGeo, holoMat);
        node.position.set(innerOffsets[c][0], innerOffsets[c][1], innerOffsets[c][2]);
        holoSpinPart.add(node);
        const edge = new THREE.LineSegments(chamberEdges, holoLineMat);
        edge.position.copy(node.position);
        holoSpinPart.add(edge);
        holoPulseNodes.push(node);
      }
      const orbitRingGeo = trackGeo(new THREE.TorusGeometry(0.24, 0.004, 6, 36));
      const orbitRing = new THREE.Mesh(orbitRingGeo, holoMat);
      orbitRing.rotation.x = Math.PI / 2;
      holoSpinPart.add(orbitRing);
    } else if (i === 1) {
      // N02 (IAM / SSO): interlocking shield + auth node graph
      const shieldShape = new THREE.Shape();
      shieldShape.moveTo(0, 0.19);
      shieldShape.lineTo(0.14, 0.12);
      shieldShape.lineTo(0.12, -0.04);
      shieldShape.lineTo(0, -0.18);
      shieldShape.lineTo(-0.12, -0.04);
      shieldShape.lineTo(-0.14, 0.12);
      shieldShape.closePath();
      const shieldPts = shieldShape.getPoints(12).map((p) => new THREE.Vector3(p.x, p.y, 0));
      const shieldGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(shieldPts));
      holoSpinPart.add(new THREE.Line(shieldGeo, holoLineMat));
      const lockRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.068, 0.007, 6, 20)), holoMat);
      lockRing.position.set(0, 0.01, 0.01);
      holoSpinPart.add(lockRing);
      const authCoords: [number, number, number][] = [
        [0, 0.01, 0.0],
        [-0.2, 0.12, 0.05],
        [0.2, 0.12, -0.05],
        [-0.18, -0.12, -0.04],
        [0.18, -0.12, 0.04],
      ];
      const dotGeo = trackGeo(new THREE.OctahedronGeometry(0.026, 0));
      const linkVerts: number[] = [];
      for (let n = 0; n < authCoords.length; n++) {
        const dot = new THREE.Mesh(dotGeo, holoMat);
        dot.position.set(authCoords[n][0], authCoords[n][1], authCoords[n][2]);
        holoSpinPart.add(dot);
        holoPulseNodes.push(dot);
        if (n > 0) {
          linkVerts.push(0, 0.01, 0, authCoords[n][0], authCoords[n][1], authCoords[n][2]);
        }
      }
      const linkGeo = trackGeo(new THREE.BufferGeometry());
      linkGeo.setAttribute('position', new THREE.Float32BufferAttribute(linkVerts, 3));
      holoSpinPart.add(new THREE.LineSegments(linkGeo, holoLineMat));
    } else if (i === 2) {
      // N03 (XAI Engine): glowing 3D SHAP feature-attribution bar / waterfall chart
      const baseGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.006, 0.18));
      holoSpinPart.add(new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(baseGeo)), holoLineMat));
      const heights = [0.28, 0.18, 0.34, 0.14, 0.24];
      const barGeo = trackGeo(new THREE.BoxGeometry(0.052, 1.0, 0.052));
      const barEdgeGeo = trackGeo(new THREE.EdgesGeometry(barGeo));
      for (let b = 0; b < heights.length; b++) {
        const barGroup = new THREE.Mesh(barGeo, holoMat);
        const bx = (b - 2) * 0.078;
        const bh = heights[b];
        barGroup.scale.set(1, bh, 1);
        barGroup.position.set(bx, bh * 0.5 - 0.12, b % 2 === 0 ? 0.025 : -0.025);
        barGroup.userData.baseHeight = bh;
        barGroup.userData.baseY = -0.12;
        const edge = new THREE.LineSegments(barEdgeGeo, holoLineMat);
        barGroup.add(edge);
        holoSpinPart.add(barGroup);
        holoBars.push(barGroup);
      }
    } else if (i === 3) {
      // N04 (Social Media MVP): pulsing API / message constellation
      const cPts: [number, number, number][] = [
        [0, 0.02, 0],
        [-0.18, 0.11, 0.06],
        [0.19, 0.08, -0.06],
        [-0.14, -0.11, -0.07],
        [0.15, -0.1, 0.08],
        [0.02, 0.18, -0.04],
        [-0.04, -0.17, 0.05],
      ];
      const nodeGeo = trackGeo(new THREE.SphereGeometry(0.025, 10, 8));
      const pairs: [number, number][] = [
        [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6],
        [1, 5], [2, 5], [3, 6], [4, 6], [1, 3], [2, 4],
      ];
      const lineVerts: number[] = [];
      for (let p = 0; p < pairs.length; p++) {
        const a = cPts[pairs[p][0]];
        const b = cPts[pairs[p][1]];
        lineVerts.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      }
      const constGeo = trackGeo(new THREE.BufferGeometry());
      constGeo.setAttribute('position', new THREE.Float32BufferAttribute(lineVerts, 3));
      holoSpinPart.add(new THREE.LineSegments(constGeo, holoLineMat));
      for (let n = 0; n < cPts.length; n++) {
        const m = new THREE.Mesh(nodeGeo, holoMat);
        m.position.set(cPts[n][0], cPts[n][1], cPts[n][2]);
        holoSpinPart.add(m);
        holoPulseNodes.push(m);
      }
    } else {
      // N05 (Standby Bay): gentle pulsing open-slot reticle
      const reticleGroup = new THREE.Group();
      const ringA = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.16, 0.006, 6, 36)), holoMat);
      const ringB = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.105, 0.004, 6, 28)), holoMat);
      reticleGroup.add(ringA, ringB);
      const tickVerts = [
        -0.21, 0, 0, -0.13, 0, 0,
        0.13, 0, 0, 0.21, 0, 0,
        0, -0.21, 0, 0, -0.13, 0,
        0, 0.13, 0, 0, 0.21, 0,
      ];
      const tickGeo = trackGeo(new THREE.BufferGeometry());
      tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickVerts, 3));
      reticleGroup.add(new THREE.LineSegments(tickGeo, holoLineMat));
      holoReticleRing = reticleGroup;
      holoSpinPart.add(reticleGroup);
    }

    slideGroup.add(holoGroup);

    // Invisible click-pick hitbox covering entire cabinet
    const pickMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(RACK_D + 0.55, RACK_H, RACK_W)),
      trackMat(new THREE.MeshBasicMaterial({ visible: false }))
    );
    pickMesh.position.set(0.12, RACK_H * 0.5, 0);
    pickMesh.userData.nodeIndex = i;
    rackGroup.add(pickMesh);
    pickTargets.push(pickMesh);

    heroNodes.push({
      idx: i,
      z,
      activeBayIndex,
      slideGroup,
      leftRailExt,
      rightRailExt,
      fanRotors,
      frontLedBar,
      nvBridge,
      fanRings,
      edgeStrips,
      bayMeshes,
      handleMeshes,
      labelMat,
      activeLabelTex: activeTex,
      idleLabelTex: idleTex,
      coolantMat,
      hudRing,
      hudRingMat,
      holoGroup,
      holoMat,
      holoLineMat,
      holoSpinPart,
      holoBars,
      holoPulseNodes,
      holoReticleRing,
      slideAmount: initialSlide,
      bayFillLight,
    });
  }

  // Symmetrical opposite-side & overflow racks — IDENTICAL 3D cabinet geometry, seams, pillars, handles & highlights!
  const addStaticMultiBayRack = (rx: number, rz: number, facing: number) => {
    const g = new THREE.Group();
    g.position.set(rx, FLOOR_Y, rz);
    root.add(g);

    const plinth = new THREE.Mesh(plinthGeo, anodizedSteelMat);
    plinth.position.y = PLINTH_H * 0.5;
    g.add(plinth);

    const topCap = new THREE.Mesh(topCapGeo, anodizedSteelMat);
    topCap.position.y = RACK_H - TOP_CAP_H * 0.5;
    g.add(topCap);

    // Perforated cabinet side panels + rear solid cabinet wall
    [-RACK_W * 0.5 + 0.05, RACK_W * 0.5 - 0.05].forEach((sz) => {
      const side = new THREE.Mesh(sidePanelGeo, perfSideMat);
      side.position.set(facing * -0.02, RACK_H * 0.5, sz);
      g.add(side);
    });
    const backWall = new THREE.Mesh(backPanelGeo, anodizedSteelMat);
    backWall.position.set(facing * (-RACK_D * 0.5 + 0.08), PLINTH_H + (RACK_H - PLINTH_H - TOP_CAP_H) * 0.5, 0);
    g.add(backWall);

    // Beveled front steel corner pillars (identical to NODE 01..05)
    [-RACK_W * 0.5 + 0.1, RACK_W * 0.5 - 0.1].forEach((pz) => {
      const pillar = new THREE.Mesh(bevelPillarGeo, anodizedSteelMat);
      pillar.position.set(facing * (FRONT_FACE_X - 0.04), 0, pz);
      g.add(pillar);
    });

    // Vertical side-channel cable trays with bundled fiber cables
    [-bayWidth * 0.5 - 0.09, bayWidth * 0.5 + 0.09].forEach((tz, sideIdx) => {
      const tray = new THREE.Mesh(cableTrayGeo, conduitSleeveMat);
      tray.position.set(facing * (FRONT_FACE_X - 0.14), PLINTH_H + (RACK_H - PLINTH_H - TOP_CAP_H) * 0.5, tz);
      g.add(tray);

      for (let c = 0; c < 3; c++) {
        const cable = new THREE.Mesh(
          sideCableGeo,
          c === 1 && sideIdx === 0 ? fiberStatusMat : conduitSleeveMat
        );
        cable.position.set(
          facing * (FRONT_FACE_X - 0.09 + c * 0.014),
          PLINTH_H + (RACK_H - PLINTH_H - TOP_CAP_H) * 0.5,
          tz + (c - 1) * 0.042
        );
        g.add(cable);
      }
    });

    // Horizontal rail seam dividers for all 8 stacked bays
    for (let b = 0; b <= BAY_COUNT; b++) {
      const dividerY = BAY_CAVITY_START_Y + b * BAY_PITCH;
      const divider = new THREE.Mesh(railDividerGeo, railSeamSteelMat);
      divider.position.set(facing * (FRONT_FACE_X - 0.04), dividerY, 0);
      g.add(divider);
    }

    // 8 stacked server bay bezels + 3D metallic drive-bay latch handles + micro-LED indicators
    const handleList: { y: number; z: number }[] = [];
    const bayMeshes: { mesh: THREE.Mesh; isAlt: boolean }[] = [];
    for (let bayIdx = 0; bayIdx < BAY_COUNT; bayIdx++) {
      const bayY = BAY_CAVITY_START_Y + bayIdx * BAY_PITCH + BAY_PITCH * 0.5;
      const isAlt = bayIdx % 2 === 0;
      const bMesh = new THREE.Mesh(closedBayGeo, isAlt ? tierBayMatsB[2] : tierBayMatsA[2]);
      bMesh.position.set(facing * (FRONT_FACE_X - 0.0375), bayY, 0);
      if (facing < 0) bMesh.rotation.y = Math.PI;
      g.add(bMesh);
      bayMeshes.push({ mesh: bMesh, isAlt });

      handleList.push({ y: bayY, z: -bayWidth * 0.5 + 0.14 });
      handleList.push({ y: bayY, z: bayWidth * 0.5 - 0.14 });

      // Subtle micro-LED activity dots along front bay flanks
      const ledZ = (bayIdx % 2 === 0 ? -1 : 1) * (bayWidth * 0.5 - 0.24);
      _d.position.set(rx + facing * (FRONT_FACE_X + 0.008), bayY + 0.14, rz + ledZ);
      _d.rotation.set(0, 0, 0);
      _d.scale.set(1, 1, 1);
      _d.updateMatrix();
      microLedMatrices.push(_d.matrix.clone());
      microLedMetas.push({
        z: rz,
        isLeftHeroSide: false,
        heroIdx: -1,
        phase: ledRng() * Math.PI * 2,
        speed: 1.4 + ledRng() * 2.2,
        hueMix: ledRng(),
      });
    }

    const hInst = new THREE.InstancedMesh(bayHandleGeo, telescopicRailMat, handleList.length);
    for (let h = 0; h < handleList.length; h++) {
      _d.position.set(facing * (FRONT_FACE_X + 0.012), handleList[h].y, handleList[h].z);
      _d.rotation.set(0, 0, 0);
      _d.scale.set(1, 1, 1);
      _d.updateMatrix();
      hInst.setMatrixAt(h, _d.matrix);
    }
    hInst.instanceMatrix.needsUpdate = true;
    hInst.computeBoundingSphere();
    g.add(hInst);

    // Continuous thin vertical edge highlight strips (never blacked out!)
    const edgeStrips: THREE.Mesh[] = [];
    [-RACK_W * 0.5 + 0.025, RACK_W * 0.5 - 0.025].forEach((lz) => {
      const strip = new THREE.Mesh(rackEdgeHairGeo, tierEdgeMats[2]);
      strip.position.set(facing * (FRONT_FACE_X + 0.062), RACK_H * 0.5 - 0.04, lz);
      g.add(strip);
      edgeStrips.push(strip);
    });

    staticRacks.push({
      z: rz,
      isLeftRow: rx < 0,
      edgeStrips,
      bayMeshes,
    });
  };

  // Continuous tight data-center rows: 15 racks per side along central aisle (gap = 0.10!)
  const continuousZSlots: number[] = [];
  for (let k = -4; k <= 10; k++) {
    continuousZSlots.push(CORRIDOR_FIRST_RACK_Z - k * CORRIDOR_RACK_SPACING);
  }
  // Right central row: all 15 continuous 8-bay racks matching hero cabinet silhouette
  continuousZSlots.forEach((rz) => addStaticMultiBayRack(RACK_X, rz, -1));
  // Left central row: fill all non-hero slots seamlessly before & after NODE 01..NODE 05
  continuousZSlots.forEach((lz, slotIdx) => {
    const k = slotIdx - 4; // hero nodes occupy k = 0..4
    if (k < 0 || k >= CORRIDOR_NODE_COUNT) {
      addStaticMultiBayRack(-RACK_X, lz, 1);
    }
  });

  // Shared pulsing micro-LED activity InstancedMesh across both central rows
  const microLedInst = new THREE.InstancedMesh(microLedGeo, microLedMat, microLedMatrices.length);
  const _ledColor = new THREE.Color();
  for (let m = 0; m < microLedMatrices.length; m++) {
    microLedInst.setMatrixAt(m, microLedMatrices[m]);
    microLedInst.setColorAt(m, _ledColor.setRGB(0.05, 0.53, 0.6));
  }
  microLedInst.instanceMatrix.needsUpdate = true;
  if (microLedInst.instanceColor) microLedInst.instanceColor.needsUpdate = true;
  microLedInst.computeBoundingSphere();
  root.add(microLedInst);

  // Outer secondary hyperscale rack rows — IDENTICAL 8-bay geometry via fast InstancedMesh!
  const outerCount = continuousZSlots.length * 2;
  const staticRackBodyGeo = trackGeo(new THREE.BoxGeometry(RACK_D - 0.14, RACK_H - PLINTH_H - TOP_CAP_H, RACK_W - 0.08));
  const outerBodies = new THREE.InstancedMesh(staticRackBodyGeo, anodizedSteelMat, outerCount);
  const outerPlinths = new THREE.InstancedMesh(plinthGeo, anodizedSteelMat, outerCount);
  const outerCaps = new THREE.InstancedMesh(topCapGeo, railSeamSteelMat, outerCount);
  const outerPillars = new THREE.InstancedMesh(bevelPillarGeo, anodizedSteelMat, outerCount * 2);
  const outerTrays = new THREE.InstancedMesh(cableTrayGeo, conduitSleeveMat, outerCount * 2);
  const outerDividers = new THREE.InstancedMesh(railDividerGeo, railSeamSteelMat, outerCount * (BAY_COUNT + 1));
  const outerBays = new THREE.InstancedMesh(closedBayGeo, tierBayMatsA[2], outerCount * BAY_COUNT);
  const outerHandles = new THREE.InstancedMesh(bayHandleGeo, telescopicRailMat, outerCount * BAY_COUNT * 2);
  const outerEdges = new THREE.InstancedMesh(rackEdgeHairGeo, tierEdgeMats[2], outerCount * 2);

  let oi = 0;
  let oPillarIdx = 0;
  let oDivIdx = 0;
  let oBayIdx = 0;
  let oHandleIdx = 0;
  let oEdgeIdx = 0;
  continuousZSlots.forEach((oz) => {
    [-OUTER_RACK_X, OUTER_RACK_X].forEach((ox) => {
      const facing = ox < 0 ? 1 : -1;
      _d.rotation.set(0, 0, 0);
      _d.scale.set(1, 1, 1);

      _d.position.set(ox - facing * 0.07, FLOOR_Y + PLINTH_H + (RACK_H - PLINTH_H - TOP_CAP_H) * 0.5, oz);
      _d.updateMatrix();
      outerBodies.setMatrixAt(oi, _d.matrix);

      _d.position.set(ox, FLOOR_Y + PLINTH_H * 0.5, oz);
      _d.updateMatrix();
      outerPlinths.setMatrixAt(oi, _d.matrix);

      _d.position.set(ox, FLOOR_Y + RACK_H - TOP_CAP_H * 0.5, oz);
      _d.updateMatrix();
      outerCaps.setMatrixAt(oi, _d.matrix);

      [-RACK_W * 0.5 + 0.1, RACK_W * 0.5 - 0.1].forEach((pz) => {
        _d.position.set(ox + facing * (FRONT_FACE_X - 0.04), FLOOR_Y, oz + pz);
        _d.updateMatrix();
        outerPillars.setMatrixAt(oPillarIdx++, _d.matrix);
      });

      [-bayWidth * 0.5 - 0.09, bayWidth * 0.5 + 0.09].forEach((tz) => {
        _d.position.set(ox + facing * (FRONT_FACE_X - 0.14), FLOOR_Y + PLINTH_H + (RACK_H - PLINTH_H - TOP_CAP_H) * 0.5, oz + tz);
        _d.updateMatrix();
        outerTrays.setMatrixAt(oEdgeIdx, _d.matrix); // reuse slot count (outerCount * 2)
        _d.position.set(ox + facing * (FRONT_FACE_X + 0.062), FLOOR_Y + RACK_H * 0.5 - 0.04, oz + Math.sign(tz) * (RACK_W * 0.5 - 0.025));
        _d.updateMatrix();
        outerEdges.setMatrixAt(oEdgeIdx++, _d.matrix);
      });

      for (let b = 0; b <= BAY_COUNT; b++) {
        _d.position.set(ox + facing * (FRONT_FACE_X - 0.04), FLOOR_Y + BAY_CAVITY_START_Y + b * BAY_PITCH, oz);
        _d.updateMatrix();
        outerDividers.setMatrixAt(oDivIdx++, _d.matrix);
      }

      for (let b = 0; b < BAY_COUNT; b++) {
        const bayY = FLOOR_Y + BAY_CAVITY_START_Y + b * BAY_PITCH + BAY_PITCH * 0.5;
        _d.position.set(ox + facing * (FRONT_FACE_X - 0.0375), bayY, oz);
        _d.rotation.set(0, facing < 0 ? Math.PI : 0, 0);
        _d.updateMatrix();
        outerBays.setMatrixAt(oBayIdx++, _d.matrix);

        _d.rotation.set(0, 0, 0);
        [-bayWidth * 0.5 + 0.14, bayWidth * 0.5 - 0.14].forEach((hz) => {
          _d.position.set(ox + facing * (FRONT_FACE_X + 0.012), bayY, oz + hz);
          _d.updateMatrix();
          outerHandles.setMatrixAt(oHandleIdx++, _d.matrix);
        });
      }
      oi++;
    });
  });

  [
    outerBodies,
    outerPlinths,
    outerCaps,
    outerPillars,
    outerTrays,
    outerDividers,
    outerBays,
    outerHandles,
    outerEdges,
  ].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  });

  // Subtle floating dust motes near the active aisle bay
  const rng = createStageRng(40477);
  const moteCount = lowDetail ? 28 : 56;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (rng() - 0.5) * 4.2 - 1.0;
    motePos[i * 3 + 1] = FLOOR_Y + rng() * 4.2;
    motePos[i * 3 + 2] = (rng() - 0.5) * 5.2;
  }
  const moteGeo = trackGeo(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = trackMat(
    new THREE.PointsMaterial({
      color: 0x7cb0c4,
      map: glowTex,
      size: 0.055,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const activeMotes = new THREE.Points(moteGeo, moteMat);
  root.add(activeMotes);

  // =========================================================================
  // 5. BALANCED COOL-WHITE OVERHEAD AISLE LIGHTING (#e8f3ff, softened hotspot)
  // =========================================================================
  const aisleLights: THREE.PointLight[] = [];
  const lightZs = [12.0, 4.8, -2.4, -9.6, -16.8, -24.0];
  lightZs.forEach((lz) => {
    const pl = new THREE.PointLight(0xe8f3ff, 1.65, 21.0, 1.48);
    pl.position.set(0, CEILING_Y - 0.32, lz);
    root.add(pl);
    aisleLights.push(pl);
  });

  // Subtle cool aisle fill light tracking forward down the corridor
  const corridorDepthKey = new THREE.PointLight(0xcfe4f5, 1.15, 22.0, 1.5);
  corridorDepthKey.position.set(0, 1.2, -16.0);
  root.add(corridorDepthKey);

  // Subtle helper reference to prevent unused warning
  void rackFrontXWorld;

  let lastActiveIdx = 0;
  let pulseAge = 6.0;
  let smoothActiveZ = CORRIDOR_FIRST_RACK_Z;
  let prevBladeRevealAllowed = true;

  const setNodeActiveBay = (node: HeroNodeRig, bayIdx: number) => {
    node.activeBayIndex = bayIdx;
    const bayCenterY = BAY_CAVITY_START_Y + bayIdx * BAY_PITCH + BAY_PITCH * 0.5;
    node.slideGroup.position.y = bayCenterY;
    node.leftRailExt.position.y = bayCenterY - 0.06;
    node.rightRailExt.position.y = bayCenterY - 0.06;
    for (let b = 0; b < node.bayMeshes.length; b++) {
      const showClosed = b !== bayIdx;
      node.bayMeshes[b].mesh.visible = showClosed;
      node.handleMeshes[b][0].visible = showClosed;
      node.handleMeshes[b][1].visible = showClosed;
    }
  };

  const randomizeActiveBays = () => {
    const allowedBays = [2, 3, 4, 5];
    for (let i = 0; i < heroNodes.length; i++) {
      const node = heroNodes[i];
      const candidates = allowedBays.filter((b) => b !== node.activeBayIndex);
      const nextBay = candidates[Math.floor(Math.random() * candidates.length)] ?? 3;
      setNodeActiveBay(node, nextBay);
    }
  };

  return {
    root,
    getPickTargets() {
      return pickTargets;
    },
    update(elapsed, delta, _pointerX, _pointerY, activeProjectIdx, reducedMotion, bladeRevealAllowed = true, floorFadeMix = 1.0) {
      const dt = Math.min(delta, 0.05);
      const safeIdx = Math.max(0, Math.min(CORRIDOR_NODE_COUNT - 1, activeProjectIdx));

      // Trigger fresh randomized blade slot selection right as camera enters final 25% of descent
      if (bladeRevealAllowed && !prevBladeRevealAllowed && !reducedMotion) {
        randomizeActiveBays();
      }
      prevBladeRevealAllowed = bladeRevealAllowed;

      if (lastActiveIdx !== safeIdx) {
        pulseAge = 0.0;
        lastActiveIdx = safeIdx;
      }
      pulseAge = Math.min(10.0, pulseAge + dt);

      const targetActiveZ = CORRIDOR_FIRST_RACK_Z - safeIdx * CORRIDOR_RACK_SPACING;
      smoothActiveZ = THREE.MathUtils.damp(smoothActiveZ, targetActiveZ, 3.8, dt);

      floorOverlayMat.uniforms.uTime.value = reducedMotion ? 0 : elapsed;
      floorOverlayMat.uniforms.uActiveZ.value = smoothActiveZ;
      floorOverlayMat.uniforms.uPulseAge.value = reducedMotion ? 10.0 : pulseAge;
      floorOverlayMat.uniforms.uFadeMix.value = THREE.MathUtils.clamp(floorFadeMix, 0, 1);

      corridorDepthKey.position.set(0, 0.8, smoothActiveZ - 18.0);
      activeMotes.position.set(0, 0, smoothActiveZ);

      let maxOtherSlide = 0;
      for (let i = 0; i < heroNodes.length; i++) {
        if (i !== safeIdx) {
          maxOtherSlide = Math.max(maxOtherSlide, heroNodes[i].slideAmount);
        }
      }

      const tierScalars = [1.0, 0.8, 0.55] as const;
      const labelTints = [0xffffff, 0xc8dae6, 0xb4c6d4] as const;

      for (let i = 0; i < heroNodes.length; i++) {
        const node = heroNodes[i];
        const isActive = i === safeIdx;
        const distSlots = Math.abs(i - safeIdx);
        const tier = distSlots === 0 ? 0 : distSlots === 1 ? 1 : 2;
        const targetSlide = !bladeRevealAllowed
          ? 0.0
          : isActive
            ? maxOtherSlide < 0.35
              ? 1.0
              : 0.0
            : 0.0;
        node.slideAmount = THREE.MathUtils.damp(node.slideAmount, targetSlide, 5.2, dt);

        const extOffset = node.slideAmount * ACTIVE_BLADE_SLIDE_MAX; // 0.0 -> 0.55
        node.slideGroup.position.x = slideClosedCenterX + extOffset;
        node.leftRailExt.position.x = railBaseX + extOffset;
        node.rightRailExt.position.x = railBaseX + extOffset;

        const wantTex = tier <= 1 ? node.activeLabelTex : node.idleLabelTex;
        if (node.labelMat.map !== wantTex) {
          node.labelMat.map = wantTex;
          node.labelMat.needsUpdate = true;
        }
        node.labelMat.color.setHex(labelTints[tier]);

        const ledMat = tierEdgeMats[tier];
        node.frontLedBar.material = ledMat;
        node.nvBridge.material = ledMat;
        for (let r = 0; r < node.fanRings.length; r++) {
          node.fanRings[r].material = ledMat;
        }
        for (let e = 0; e < node.edgeStrips.length; e++) {
          node.edgeStrips[e].material = ledMat;
        }
        for (let b = 0; b < node.bayMeshes.length; b++) {
          const bm = node.bayMeshes[b];
          bm.mesh.material = bm.isAlt ? tierBayMatsB[tier] : tierBayMatsA[tier];
        }

        node.coolantMat.uniforms.uTime.value = reducedMotion ? 0 : elapsed;
        node.coolantMat.uniforms.uActive.value = THREE.MathUtils.lerp(tierScalars[tier], 1.0, node.slideAmount);

        node.hudRingMat.uniforms.uTime.value = reducedMotion ? 0 : elapsed;
        node.hudRingMat.uniforms.uIntensity.value = Math.max(0, node.slideAmount - 0.16);
        node.hudRing.visible = node.slideAmount > 0.16;
        if (!reducedMotion && node.hudRing.visible) {
          node.hudRing.rotation.z = elapsed * 0.22;
        }

        // Miniature project-specific cyan 3D hologram floating above the extended blade
        const holoVis = THREE.MathUtils.clamp((node.slideAmount - 0.25) / 0.55, 0, 1);
        node.holoGroup.visible = holoVis > 0.01;
        if (node.holoGroup.visible) {
          node.holoMat.opacity = holoVis * 0.42;
          node.holoLineMat.opacity = holoVis * 0.85;
          const bob = reducedMotion ? 0 : Math.sin(elapsed * 1.9 + i * 1.1) * 0.032;
          node.holoGroup.position.y = 0.56 + bob;
          node.holoGroup.scale.setScalar(0.86 + holoVis * 0.14);
          if (!reducedMotion) {
            node.holoSpinPart.rotation.y = elapsed * (i === 2 ? 0.34 : 0.52);
            if (i === 0) {
              node.holoSpinPart.rotation.x = Math.sin(elapsed * 0.42) * 0.22;
            }
            if (node.holoBars.length > 0) {
              for (let b = 0; b < node.holoBars.length; b++) {
                const bar = node.holoBars[b];
                const baseH = (bar.userData.baseHeight as number) ?? 0.2;
                const h = baseH * (0.72 + 0.35 * (0.5 + 0.5 * Math.sin(elapsed * 2.2 + b * 0.9)));
                bar.scale.y = h;
                bar.position.y = h * 0.5 + ((bar.userData.baseY as number) ?? -0.12);
              }
            }
            if (node.holoPulseNodes.length > 0) {
              for (let n = 0; n < node.holoPulseNodes.length; n++) {
                const pScale = 0.85 + 0.35 * (0.5 + 0.5 * Math.sin(elapsed * 3.1 + n * 1.3));
                node.holoPulseNodes[n].scale.setScalar(pScale);
              }
            }
            if (node.holoReticleRing) {
              const rPulse = 0.9 + 0.12 * Math.sin(elapsed * 2.1);
              node.holoReticleRing.scale.setScalar(rPulse);
              node.holoReticleRing.rotation.z = -elapsed * 0.38;
            }
          }
        }

        node.bayFillLight.intensity = node.slideAmount * (i === 4 ? 0.44 : 0.54);

        if (!reducedMotion) {
          const speed = tier === 0 ? 11.0 : tier === 1 ? 3.2 : 1.6;
          for (let f = 0; f < node.fanRotors.length; f++) {
            node.fanRotors[f].rotation.y += dt * speed * (f === 0 ? 1 : -1);
          }
        }
      }

      // Continuous brightness tiers for central-row overflow & opposite-side racks (80% adjacent / 55% farther)
      for (let s = 0; s < staticRacks.length; s++) {
        const sr = staticRacks[s];
        const distSlots = Math.round(Math.abs(sr.z - targetActiveZ) / CORRIDOR_RACK_SPACING);
        const tier = distSlots <= 1 ? 1 : 2;
        const ledMat = tierEdgeMats[tier];
        for (let e = 0; e < sr.edgeStrips.length; e++) {
          sr.edgeStrips[e].material = ledMat;
        }
        for (let b = 0; b < sr.bayMeshes.length; b++) {
          const bm = sr.bayMeshes[b];
          bm.mesh.material = bm.isAlt ? tierBayMatsB[tier] : tierBayMatsA[tier];
        }
      }

      // Subtle micro-LED activity shimmer across all central-row cabinets scaled by 100/80/55% tiers
      const activeTime = reducedMotion ? 0 : elapsed;
      for (let m = 0; m < microLedMetas.length; m++) {
        const meta = microLedMetas[m];
        let tier = 2;
        if (meta.isLeftHeroSide) {
          const d = Math.abs(meta.heroIdx - safeIdx);
          tier = d === 0 ? 0 : d === 1 ? 1 : 2;
        } else {
          const d = Math.round(Math.abs(meta.z - targetActiveZ) / CORRIDOR_RACK_SPACING);
          tier = d <= 1 ? 1 : 2;
        }
        const pulse = reducedMotion ? 0.88 : 0.72 + 0.28 * Math.sin(activeTime * meta.speed + meta.phase);
        const scale = tierScalars[tier] * pulse;
        const gCh = 0.78 + 0.18 * meta.hueMix;
        const bCh = 0.96 - 0.18 * meta.hueMix;
        _ledColor.setRGB(0.06 * scale, gCh * scale, bCh * scale);
        microLedInst.setColorAt(m, _ledColor);
      }
      if (microLedInst.instanceColor) microLedInst.instanceColor.needsUpdate = true;
    },
    dispose() {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTexs.forEach((t) => t.dispose());
    },
  };
}
