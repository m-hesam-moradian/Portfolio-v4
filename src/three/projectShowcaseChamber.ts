import * as THREE from 'three';

export interface StageBasaltMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface ProjectStageChamberHandle {
  root: THREE.Group;
  update: (
    elapsed: number,
    delta: number,
    pointerX: number,
    pointerY: number,
    activeProjectIdx: number,
    reducedMotion: boolean
  ) => void;
  dispose: () => void;
}

/**
 * Deterministic PRNG for repeatable sculptural placement (zero runtime flicker).
 */
function createStageRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Creates a procedural brushed-titanium normal/roughness canvas map for metallic gimbals & fins.
 */
function createBrushedTitaniumRoughnessMap(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#363636';
    ctx.fillRect(0, 0, size, size);
    const rng = createStageRng(4041);
    for (let y = 0; y < size; y++) {
      const v = Math.floor(42 + rng() * 34);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, size, 1);
    }
    for (let i = 0; i < 65; i++) {
      const y = Math.floor(rng() * size);
      const alpha = 0.06 + rng() * 0.14;
      ctx.fillStyle = `rgba(180,195,210,${alpha})`;
      ctx.fillRect(0, y, size, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

/**
 * Creates a custom GLSL mouse-reactive holographic floor & magnetic shockwave shader.
 * Renders crisp anti-aliased obsidian coordinate tiles, concentric calibration rings,
 * a live glowing cyan magnetic field tracking the user's cursor on the floor, and an
 * expanding photonic pulse wave whenever the user switches projects.
 */
function createReactiveFloorMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uPulseAge: { value: 10.0 },
      uSlidePhase: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vWorldXZ;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        vWorldXZ = pos.xy; // PlaneGeometry lies in local XY before -PI/2 X rotation
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec2 uPointer;
      uniform float uPulseAge;
      uniform float uSlidePhase;
      varying vec2 vWorldXZ;
      varying vec2 vUv;

      void main() {
        vec2 p = vWorldXZ;
        float distOrigin = length(p);

        // Soft horizon dissolve into deep obsidian void
        float radialMask = 1.0 - smoothstep(10.0, 26.5, distOrigin);
        if (radialMask <= 0.002) discard;

        // Crisp architectural coordinate grid with subtle slide phase drift
        vec2 gridCoord = (p + vec2(uSlidePhase * 1.15, 0.0)) * 0.62;
        vec2 cell = abs(fract(gridCoord - 0.5) - 0.5);
        float lineX = 1.0 - smoothstep(0.0, 0.032, cell.x);
        float lineY = 1.0 - smoothstep(0.0, 0.032, cell.y);
        float grid = max(lineX, lineY);

        // Subtle intersection crosshairs
        float node = (1.0 - smoothstep(0.0, 0.075, length(cell))) * 0.85;

        // Concentric precision radar/calibration rings around projection dais
        float ring1 = exp(-pow((distOrigin - 6.2) / 0.055, 2.0));
        float ring2 = exp(-pow((distOrigin - 10.6) / 0.07, 2.0));
        float ring3 = exp(-pow((distOrigin - 15.8) / 0.09, 2.0));
        float rings = ring1 * 0.72 + ring2 * 0.55 + ring3 * 0.35;

        // Live Mouse Magnetic Reactor Field projected onto the 3D floor
        float dCursor = length(p - uPointer);
        float cursorHalo = exp(-dCursor * dCursor * 0.048);
        float cursorRipple =
          exp(-pow((dCursor - (1.4 + mod(uTime * 1.8, 4.2))) / 0.32, 2.0)) *
          exp(-dCursor * 0.16);
        float cursorRing = exp(-pow((dCursor - 2.15) / 0.14, 2.0)) * 0.75;

        // Expanding photonic shockwave launched on every project switch
        float pulseRadius = uPulseAge * 13.5;
        float pulseFade = exp(-uPulseAge * 1.35);
        float switchWave =
          exp(-pow((distOrigin - pulseRadius) / 0.65, 2.0)) * pulseFade * 1.15;

        // Ambient rotating scanner sweep
        float ang = atan(p.y, p.x);
        float sweep = pow(max(0.0, cos(ang - uTime * 0.32)), 14.0) * 0.22 *
          smoothstep(3.5, 13.0, distOrigin);

        vec3 baseObsidian = vec3(0.018, 0.028, 0.042);
        vec3 deepTeal = vec3(0.0, 0.34, 0.42);
        vec3 electricCyan = vec3(0.0, 0.96, 1.0);
        vec3 iceWhite = vec3(0.84, 1.0, 1.0);

        float energy =
          grid * (0.14 + cursorHalo * 0.62 + switchWave * 0.85 + sweep) +
          node * (0.12 + cursorHalo * 0.75 + switchWave * 0.9) +
          rings * (0.34 + switchWave * 0.7 + cursorHalo * 0.32) +
          cursorRipple * 0.42 +
          cursorRing * 0.38 +
          switchWave * 0.48;

        vec3 col = baseObsidian;
        col += deepTeal * (cursorHalo * 0.42 + sweep * 0.65);
        col += electricCyan * energy * 0.88;
        col += iceWhite * (switchWave * grid * 0.65 + cursorRing * node * 0.85);

        float alpha = clamp((0.68 + energy * 0.55) * radialMask, 0.0, 0.96);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Builds an optical crystal core shader with animated Fresnel cyan rim + cursor energy surge.
 */
function createHoloLensShader(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        float fresnel = pow(1.0 - max(0.0, dot(vNormal, vViewDir)), 2.6);
        float scan = 0.5 + 0.5 * sin(vUv.y * 28.0 - uTime * 3.2);
        vec3 core = vec3(0.015, 0.06, 0.10);
        vec3 cyan = vec3(0.0, 0.96, 1.0);
        vec3 white = vec3(0.86, 1.0, 1.0);
        vec3 col = mix(core, cyan, clamp(fresnel * 1.15 + scan * 0.16, 0.0, 1.0));
        col += white * pow(fresnel, 4.0) * 0.85 * uIntensity;
        float alpha = clamp(0.28 + fresnel * 0.72, 0.0, 0.94);
        gl_FragColor = vec4(col * uIntensity, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * CH.04 // PROJECT SHOWCASE — Architectural Obsidian-Titanium Holographic Forge & Mouse Reactor
 *
 * Matches the sculptural 3D craft of CH.01–CH.06 with:
 * - Sculpted multi-tiered volcanic obsidian + anisotropic brushed-titanium projection dais
 * - 3-axis kinetic gyro-astrolabe behind the carousel that physically tracks cursor X/Y & project detents
 * - Flanking composite obsidian-titanium monolith pylons with recessed optical conduits
 * - 44 instanced faceted obsidian-cyan crystals reacting dynamically to cursor proximity & project switches
 * - Custom GLSL mouse-reactive coordinate floor with magnetic cursor ripples & switch shockwaves
 */
export function buildProjectStageChamber(
  centerY: number,
  centerZ: number,
  glowTex: THREE.Texture,
  basaltMaps: StageBasaltMaps,
  circuitTex: THREE.CanvasTexture,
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

  // =========================================================================
  // SHARED STUDIO PBR MATERIAL LIBRARY (Volcanic Obsidian + Brushed Titanium + Optical Glass)
  // =========================================================================
  const brushedRoughnessMap = createBrushedTitaniumRoughnessMap();
  disposableTexs.push(brushedRoughnessMap);

  const obsidianBasaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x18212b,
      map: basaltMaps.map,
      bumpMap: basaltMaps.bumpMap,
      bumpScale: 0.075,
      roughnessMap: basaltMaps.roughnessMap,
      roughness: 0.72,
      metalness: 0.24,
    })
  );

  const brushedTitaniumMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x2a3644,
      metalness: 0.92,
      roughness: 0.22,
      roughnessMap: brushedRoughnessMap,
      clearcoat: 0.65,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.4,
    })
  );

  const darkChromeTrimMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x455a6e,
      metalness: 0.96,
      roughness: 0.14,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.65,
    })
  );

  const cyanEmissiveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x052832,
      emissive: 0x00ffff,
      emissiveIntensity: 1.45,
      roughness: 0.2,
      metalness: 0.4,
    })
  );

  const circuitDeckMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x101822,
      map: circuitTex,
      emissiveMap: circuitTex,
      emissive: 0x00e5ff,
      emissiveIntensity: 0.55,
      roughness: 0.36,
      metalness: 0.68,
    })
  );

  const crystalShardMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0d2633,
      emissive: 0x00c8e0,
      emissiveIntensity: 0.32,
      metalness: 0.65,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.8,
    })
  );

  // =========================================================================
  // 1. MOUSE-REACTIVE HOLOGRAPHIC COORDINATE FLOOR (Custom GLSL Shader)
  // =========================================================================
  const reactiveFloorMat = trackMat(createReactiveFloorMaterial());
  const reactiveFloorGeo = trackGeo(new THREE.PlaneGeometry(58, 58, 1, 1));
  const reactiveFloor = new THREE.Mesh(reactiveFloorGeo, reactiveFloorMat);
  reactiveFloor.rotation.x = -Math.PI / 2;
  reactiveFloor.position.set(0, -4.82, -2.0);
  root.add(reactiveFloor);

  // Subtle dark mirror substrate directly beneath the shader plane for real PBR bounce
  const subFloorGeo = trackGeo(new THREE.CircleGeometry(24, lowDetail ? 40 : 72));
  const subFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x05090f,
      roughness: 0.28,
      metalness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
    })
  );
  const subFloor = new THREE.Mesh(subFloorGeo, subFloorMat);
  subFloor.rotation.x = -Math.PI / 2;
  subFloor.position.set(0, -4.86, -2.0);
  root.add(subFloor);

  // =========================================================================
  // 2. COMPOSITE SCULPTED OBSIDIAN-TITANIUM PROJECTION DAIS (Multi-Tiered)
  // =========================================================================
  const daisGroup = new THREE.Group();
  daisGroup.position.set(0, -4.82, -2.2);
  root.add(daisGroup);

  // Tier A: Octagonal stepped volcanic obsidian plinth
  const basePlinthGeo = trackGeo(new THREE.CylinderGeometry(5.6, 6.4, 0.34, 8));
  const basePlinth = new THREE.Mesh(basePlinthGeo, obsidianBasaltMat);
  basePlinth.position.y = 0.17;
  daisGroup.add(basePlinth);

  // Tier B: Etched glowing circuit collar plate
  const circuitPlateGeo = trackGeo(new THREE.CylinderGeometry(4.55, 4.9, 0.16, 16));
  const circuitPlate = new THREE.Mesh(circuitPlateGeo, circuitDeckMat);
  circuitPlate.position.y = 0.42;
  daisGroup.add(circuitPlate);

  // Tier C: Precision rotating brushed-titanium detent ring (indexes to active project 01..05)
  const daisRotator = new THREE.Group();
  daisRotator.position.y = 0.56;
  daisGroup.add(daisRotator);

  const detentRingGeo = trackGeo(
    new THREE.TorusGeometry(4.2, 0.11, 14, lowDetail ? 48 : 84)
  );
  const detentRing = new THREE.Mesh(detentRingGeo, brushedTitaniumMat);
  detentRing.rotation.x = Math.PI / 2;
  daisRotator.add(detentRing);

  // 15 Instanced metallic radiator fins around the dais rotator (5 groups of 3 = 5 projects!)
  const finCount = 15;
  const finGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.24, 0.72));
  const finInstanced = new THREE.InstancedMesh(finGeo, darkChromeTrimMat, finCount);
  const finDummy = new THREE.Object3D();
  for (let i = 0; i < finCount; i++) {
    const a = (i / finCount) * Math.PI * 2;
    finDummy.position.set(Math.cos(a) * 4.2, 0.04, Math.sin(a) * 4.2);
    finDummy.rotation.set(0, -a + Math.PI / 2, 0);
    finDummy.scale.set(1, i % 3 === 0 ? 1.45 : 0.9, i % 3 === 0 ? 1.25 : 0.92);
    finDummy.updateMatrix();
    finInstanced.setMatrixAt(i, finDummy.matrix);
  }
  finInstanced.instanceMatrix.needsUpdate = true;
  finInstanced.computeBoundingSphere();
  daisRotator.add(finInstanced);

  // 5 Cyan Project Sector Index Beacons embedded on the dais ring
  const beaconGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.07, 0.14));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const beacon = new THREE.Mesh(beaconGeo, cyanEmissiveMat);
    beacon.position.set(Math.sin(a) * 3.55, 0.1, Math.cos(a) * 3.55);
    beacon.rotation.y = a;
    daisRotator.add(beacon);
  }

  // Tier D: Central Optical Projector Core + Upward Volumetric Holo-Cone
  const lensShaderMat = trackMat(createHoloLensShader());
  const lensGeo = trackGeo(new THREE.OctahedronGeometry(0.75, 2));
  const lensMesh = new THREE.Mesh(lensGeo, lensShaderMat);
  lensMesh.position.y = 0.72;
  lensMesh.scale.set(1.5, 0.34, 1.5);
  daisGroup.add(lensMesh);

  const beamConeGeo = trackGeo(
    new THREE.CylinderGeometry(3.6, 1.05, 5.4, lowDetail ? 28 : 48, 1, true)
  );
  const beamConeMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBoost: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uBoost;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float vertFade = pow(1.0 - vUv.y, 1.85) * smoothstep(0.0, 0.14, vUv.y);
          float edgeSoft = pow(abs(dot(vNormal, vViewDir)), 1.35);
          float scan = 0.72 + 0.28 * sin(vUv.y * 22.0 - uTime * 2.8);
          float alpha = vertFade * edgeSoft * scan * (0.11 + uBoost * 0.12);
          vec3 col = mix(vec3(0.0, 0.72, 0.88), vec3(0.4, 1.0, 1.0), vUv.y * 0.5 + uBoost * 0.4);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  const beamCone = new THREE.Mesh(beamConeGeo, beamConeMat);
  beamCone.position.y = 3.2;
  daisGroup.add(beamCone);

  // =========================================================================
  // 3. KINETIC 3-AXIS MOUSE-TRACKING GYRO-ASTROLABE (Behind Carousel)
  // =========================================================================
  const gyroRoot = new THREE.Group();
  gyroRoot.position.set(0, 0.75, -6.2);
  root.add(gyroRoot);

  // Outer brushed-titanium structural ring
  const outerGyroGroup = new THREE.Group();
  gyroRoot.add(outerGyroGroup);

  const outerGyroGeo = trackGeo(
    new THREE.TorusGeometry(6.35, 0.085, 14, lowDetail ? 64 : 112)
  );
  const outerGyroMesh = new THREE.Mesh(outerGyroGeo, brushedTitaniumMat);
  outerGyroGroup.add(outerGyroMesh);

  // Thin luminous cyan inner wire-track hugging outer ring
  const outerCyanTrackGeo = trackGeo(
    new THREE.TorusGeometry(6.14, 0.022, 8, lowDetail ? 64 : 112)
  );
  const outerCyanTrack = new THREE.Mesh(outerCyanTrackGeo, cyanEmissiveMat);
  outerGyroGroup.add(outerCyanTrack);

  // 24 precision machined degree lugs around outer gyro ring (InstancedMesh)
  const lugCount = 24;
  const lugGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.34, 0.16));
  const lugInstanced = new THREE.InstancedMesh(lugGeo, darkChromeTrimMat, lugCount);
  const lugDummy = new THREE.Object3D();
  for (let i = 0; i < lugCount; i++) {
    const a = (i / lugCount) * Math.PI * 2;
    lugDummy.position.set(Math.cos(a) * 6.52, Math.sin(a) * 6.52, 0);
    lugDummy.rotation.set(0, 0, a - Math.PI / 2);
    lugDummy.scale.set(1, i % 4 === 0 ? 1.55 : 0.85, 1);
    lugDummy.updateMatrix();
    lugInstanced.setMatrixAt(i, lugDummy.matrix);
  }
  lugInstanced.instanceMatrix.needsUpdate = true;
  lugInstanced.computeBoundingSphere();
  outerGyroGroup.add(lugInstanced);

  // Middle segmented arc gimbal (counter-tilts with mouse Y & X)
  const midGyroGroup = new THREE.Group();
  gyroRoot.add(midGyroGroup);

  const arcGeoA = trackGeo(
    new THREE.TorusGeometry(5.15, 0.095, 12, lowDetail ? 40 : 72, Math.PI * 0.72)
  );
  const midArc1 = new THREE.Mesh(arcGeoA, darkChromeTrimMat);
  midArc1.rotation.z = 0.25;
  midGyroGroup.add(midArc1);

  const midArc2 = new THREE.Mesh(arcGeoA, darkChromeTrimMat);
  midArc2.rotation.z = Math.PI + 0.25;
  midGyroGroup.add(midArc2);

  const midAccentGeo = trackGeo(
    new THREE.TorusGeometry(4.96, 0.024, 8, lowDetail ? 40 : 72, Math.PI * 0.64)
  );
  const midAccent1 = new THREE.Mesh(midAccentGeo, cyanEmissiveMat);
  midAccent1.rotation.z = 0.29;
  midGyroGroup.add(midAccent1);

  const midAccent2 = new THREE.Mesh(midAccentGeo, cyanEmissiveMat);
  midAccent2.rotation.z = Math.PI + 0.29;
  midGyroGroup.add(midAccent2);

  // Inner fast-reacting optical reticle ring
  const innerGyroGroup = new THREE.Group();
  gyroRoot.add(innerGyroGroup);

  const innerRingGeo = trackGeo(
    new THREE.TorusGeometry(3.85, 0.045, 10, lowDetail ? 48 : 84)
  );
  const innerRingMesh = new THREE.Mesh(innerRingGeo, brushedTitaniumMat);
  innerGyroGroup.add(innerRingMesh);

  // 4 cardinal machined optical stabilizer fins on inner ring
  const cardFinGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.62, 0.14));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const fin = new THREE.Mesh(cardFinGeo, cyanEmissiveMat);
    fin.position.set(Math.cos(a) * 3.85, Math.sin(a) * 3.85, 0.04);
    fin.rotation.z = a - Math.PI / 2;
    innerGyroGroup.add(fin);
  }

  // =========================================================================
  // 4. FLANKING SCULPTURAL OBSIDIAN-TITANIUM MONOLITH PYLONS (Composite Groups)
  // =========================================================================
  const pylonData: {
    group: THREE.Group;
    orbiter: THREE.Group;
    baseY: number;
    side: number;
    phase: number;
  }[] = [];

  const pylonSpecs = [
    { x: -9.6, z: -3.2, height: 7.4, scale: 1.0, yaw: 0.34, side: -1 },
    { x: 9.6, z: -3.2, height: 7.4, scale: 1.0, yaw: -0.34, side: 1 },
    { x: -12.6, z: -7.2, height: 9.2, scale: 1.15, yaw: 0.48, side: -1 },
    { x: 12.6, z: -7.2, height: 9.2, scale: 1.15, yaw: -0.48, side: 1 },
  ];

  // Shared composite pylon geometries
  const pylonSpineGeo = trackGeo(new THREE.CylinderGeometry(0.46, 0.68, 1.0, 6));
  const pylonCollarGeo = trackGeo(new THREE.CylinderGeometry(0.76, 0.78, 0.24, 6));
  const pylonConduitGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.84, 0.14));
  const pylonCapGeo = trackGeo(new THREE.ConeGeometry(0.48, 0.75, 6));
  const pylonOrbCrystalGeo = trackGeo(new THREE.OctahedronGeometry(0.22, 0));

  pylonSpecs.forEach((spec, idx) => {
    const pGroup = new THREE.Group();
    pGroup.position.set(spec.x, -4.82, spec.z);
    pGroup.rotation.y = spec.yaw;
    root.add(pGroup);

    // 1) Primary volcanic obsidian hexagonal monolith shaft
    const shaft = new THREE.Mesh(pylonSpineGeo, obsidianBasaltMat);
    shaft.scale.set(spec.scale, spec.height, spec.scale);
    shaft.position.y = spec.height * 0.5;
    pGroup.add(shaft);

    // 2) Secondary brushed-titanium clamping collars at 3 elevations
    [0.14, 0.52, 0.86].forEach((ratio) => {
      const collar = new THREE.Mesh(pylonCollarGeo, brushedTitaniumMat);
      collar.scale.set(spec.scale, 1, spec.scale);
      collar.position.y = spec.height * ratio;
      pGroup.add(collar);
    });

    // 3) Sculpted metallic crown spire
    const cap = new THREE.Mesh(pylonCapGeo, darkChromeTrimMat);
    cap.scale.set(spec.scale, spec.scale, spec.scale);
    cap.position.y = spec.height + 0.36 * spec.scale;
    pGroup.add(cap);

    // 4) Recessed glowing cyan vertical optical conduit facing inward toward center showcase
    const conduit = new THREE.Mesh(pylonConduitGeo, cyanEmissiveMat);
    conduit.scale.set(1, spec.height * 0.82, 1);
    conduit.position.set(-spec.side * 0.52 * spec.scale, spec.height * 0.5, 0.22);
    pGroup.add(conduit);

    // 5) Floating kinetic crystal satellite orbiting near top of pylon
    const orbiter = new THREE.Group();
    orbiter.position.set(0, spec.height + 0.95, 0);
    pGroup.add(orbiter);

    const orbCrystal = new THREE.Mesh(pylonOrbCrystalGeo, crystalShardMat);
    orbCrystal.position.set(-spec.side * 0.85, 0, 0.45);
    orbiter.add(orbCrystal);

    pylonData.push({
      group: pGroup,
      orbiter,
      baseY: -4.82,
      side: spec.side,
      phase: idx * 1.45,
    });
  });

  // =========================================================================
  // 5. MOUSE-REACTIVE FLOATING CRYSTAL PRISM LATTICE (InstancedMesh)
  // =========================================================================
  const rng = createStageRng(40499);
  const shardCount = lowDetail ? 24 : 46;
  const shardGeo = trackGeo(new THREE.OctahedronGeometry(0.24, 0));
  const shardMesh = new THREE.InstancedMesh(shardGeo, crystalShardMat, shardCount);
  shardMesh.frustumCulled = false;
  root.add(shardMesh);

  interface ShardMeta {
    baseX: number;
    baseY: number;
    baseZ: number;
    scaleX: number;
    scaleY: number;
    scaleZ: number;
    rotSpeed: number;
    phase: number;
  }

  const shardMetas: ShardMeta[] = [];
  for (let i = 0; i < shardCount; i++) {
    // Sweeping amphitheater arc behind & flanking the carousel (never blocking center foreground)
    const t = i / Math.max(1, shardCount - 1);
    const angle = THREE.MathUtils.lerp(-Math.PI * 0.46, Math.PI * 0.46, t) + (rng() - 0.5) * 0.14;
    const radius = 8.4 + rng() * 6.2;
    const baseX = Math.sin(angle) * radius;
    const baseZ = -Math.cos(angle) * radius * 0.72 - 2.6;
    const baseY = -3.1 + rng() * 8.0;
    const elongate = 0.85 + rng() * 1.45;
    const width = 0.55 + rng() * 0.65;

    shardMetas.push({
      baseX,
      baseY,
      baseZ,
      scaleX: width,
      scaleY: elongate,
      scaleZ: width,
      rotSpeed: (0.25 + rng() * 0.55) * (rng() > 0.5 ? 1 : -1),
      phase: rng() * Math.PI * 2,
    });
  }

  // =========================================================================
  // 6. AMBIENT FLOATING CYAN ENERGY MOTES (Restrained Atmospheric Depth)
  // =========================================================================
  const particleCount = lowDetail ? 75 : 150;
  const particlePos = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    particlePos[i * 3] = (rng() - 0.5) * 32;
    particlePos[i * 3 + 1] = -4.2 + rng() * 11.5;
    particlePos[i * 3 + 2] = -1.5 - rng() * 15;
  }
  const particleGeo = trackGeo(new THREE.BufferGeometry());
  particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePos, 3));
  const particleMat = trackMat(
    new THREE.PointsMaterial({
      color: 0x7ef6ff,
      map: glowTex,
      size: 0.17,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const particles = new THREE.Points(particleGeo, particleMat);
  root.add(particles);

  // =========================================================================
  // 7. STUDIO 3-POINT + CURSOR-REACTIVE LIGHTING RIG (Sculpts Obsidian & Metal)
  // =========================================================================
  // Live magnetic cursor point light (follows pointer across the 3D chamber!)
  const cursorLight = new THREE.PointLight(0x00ffff, 5.2, 24, 1.55);
  cursorLight.position.set(0, 0.5, 1.5);
  root.add(cursorLight);

  // Cool-white overhead rim spot illuminating brushed titanium bevels
  const rimLight = new THREE.PointLight(0xbbeeff, 3.6, 30, 1.6);
  rimLight.position.set(0, 6.2, -3.5);
  root.add(rimLight);

  // Subtle warm-amber architectural counter-fill from lower-left for metallic contrast
  const warmFill = new THREE.PointLight(0xffcf99, 1.35, 26, 1.8);
  warmFill.position.set(-10.5, -1.8, 1.8);
  root.add(warmFill);

  // =========================================================================
  // PRE-ALLOCATED ANIMATION SCRATCH STATE (ZERO GC INSIDE RENDER LOOP)
  // =========================================================================
  const _dummy = new THREE.Object3D();
  let smoothIdx = 0;
  let lastProjectIdx = -1;
  let pulseAge = 6.0;
  let smoothPtrX = 0;
  let smoothPtrY = 0;

  return {
    root,
    update(elapsed, delta, pointerX, pointerY, activeProjectIdx, reducedMotion) {
      const dt = Math.min(delta, 0.05);

      // Trigger expanding cyan photonic pulse on every project change
      if (lastProjectIdx !== activeProjectIdx) {
        if (lastProjectIdx !== -1) {
          pulseAge = 0.0;
        }
        lastProjectIdx = activeProjectIdx;
      }
      pulseAge = Math.min(12.0, pulseAge + dt);

      // Smooth exponential damping for project index and cursor vectors
      smoothIdx = THREE.MathUtils.damp(smoothIdx, activeProjectIdx, 5.0, dt);
      smoothPtrX = THREE.MathUtils.damp(smoothPtrX, pointerX, 7.5, dt);
      smoothPtrY = THREE.MathUtils.damp(smoothPtrY, pointerY, 7.5, dt);

      const pulseBoost = Math.exp(-pulseAge * 2.4);

      // 1. Update Mouse-Reactive Floor Shader
      //    PlaneGeometry is rotated -PI/2 on X, so local -Y = near camera (+Z) and local +Y = far horizon (-Z).
      //    pointerY is -1 at bottom of screen and +1 at top, so +smoothPtrY maps bottom->near and top->far.
      reactiveFloorMat.uniforms.uTime.value = reducedMotion ? 0 : elapsed;
      reactiveFloorMat.uniforms.uPointer.value.set(
        smoothPtrX * 11.5,
        smoothPtrY * 7.8 + 1.2
      );
      reactiveFloorMat.uniforms.uPulseAge.value = reducedMotion ? 10.0 : pulseAge;
      reactiveFloorMat.uniforms.uSlidePhase.value = smoothIdx;

      // 2. Update Dais Detent Rotation (5 precision 72° stops + subtle mouse sway)
      const targetDetent = (smoothIdx / 5) * Math.PI * 2;
      daisRotator.rotation.y = targetDetent + smoothPtrX * 0.14;

      // Update holo lens & upward volumetric projection beam
      lensShaderMat.uniforms.uTime.value = reducedMotion ? 0 : elapsed;
      lensShaderMat.uniforms.uIntensity.value = 1.0 + pulseBoost * 0.65;
      beamConeMat.uniforms.uTime.value = reducedMotion ? 0 : elapsed;
      beamConeMat.uniforms.uBoost.value = pulseBoost;

      // 3. Kinetic 3-Axis Gyro-Astrolabe Mouse Reactor
      if (!reducedMotion) {
        outerGyroGroup.rotation.y = smoothPtrX * 0.24;
        outerGyroGroup.rotation.x = -smoothPtrY * 0.18;
        outerGyroGroup.rotation.z = elapsed * 0.045 + smoothIdx * 0.32;

        midGyroGroup.rotation.y = -smoothPtrX * 0.36 + Math.sin(elapsed * 0.25) * 0.06;
        midGyroGroup.rotation.x = smoothPtrY * 0.28 + Math.cos(elapsed * 0.21) * 0.05;
        midGyroGroup.rotation.z = -elapsed * 0.08 - smoothIdx * 0.54;

        innerGyroGroup.rotation.y = smoothPtrX * 0.48;
        innerGyroGroup.rotation.x = -smoothPtrY * 0.38;
        innerGyroGroup.rotation.z = elapsed * 0.14 + smoothIdx * 0.78;
      } else {
        outerGyroGroup.rotation.z = smoothIdx * 0.32;
        midGyroGroup.rotation.z = -smoothIdx * 0.54;
        innerGyroGroup.rotation.z = smoothIdx * 0.78;
      }

      // 4. Flanking Pylon Satellite Orbiters & subtle cursor lean
      for (let i = 0; i < pylonData.length; i++) {
        const pd = pylonData[i];
        if (!reducedMotion) {
          pd.orbiter.rotation.y = elapsed * (0.45 + i * 0.08) * pd.side + smoothPtrX * 0.9;
          pd.orbiter.position.y =
            (i < 2 ? 8.35 : 10.15) + Math.sin(elapsed * 1.3 + pd.phase) * 0.24;
        }
      }

      // 5. Mouse-Reactive Floating Crystal Prism Lattice (zero allocations)
      const cursorWorldX = smoothPtrX * 11.0;
      const cursorWorldY = smoothPtrY * 5.2 + 0.4;
      for (let i = 0; i < shardCount; i++) {
        const m = shardMetas[i];
        const dx = m.baseX - cursorWorldX;
        const dy = m.baseY - cursorWorldY;
        const distSq = dx * dx + dy * dy;
        const influence = Math.exp(-distSq * 0.055);

        const floatY = reducedMotion ? 0 : Math.sin(elapsed * 0.85 + m.phase) * 0.22;
        const lift = influence * 0.72 + pulseBoost * 0.35;

        _dummy.position.set(
          m.baseX + (dx * 0.08 * influence),
          m.baseY + floatY + lift,
          m.baseZ + influence * 0.85
        );
        _dummy.rotation.set(
          (reducedMotion ? 0 : elapsed * m.rotSpeed * 0.5) + smoothPtrY * 0.85 * (0.35 + influence),
          (reducedMotion ? 0 : elapsed * m.rotSpeed) + smoothPtrX * 1.15 * (0.35 + influence) + smoothIdx * 0.4,
          m.phase * 0.3 + influence * 0.5
        );
        const sBoost = 1.0 + influence * 0.32 + pulseBoost * 0.14;
        _dummy.scale.set(m.scaleX * sBoost, m.scaleY * sBoost, m.scaleZ * sBoost);
        _dummy.updateMatrix();
        shardMesh.setMatrixAt(i, _dummy.matrix);
      }
      shardMesh.instanceMatrix.needsUpdate = true;

      // 6. Live Magnetic Cursor Point Light (closer in Z when cursor is near bottom, deeper when near top)
      cursorLight.position.set(
        smoothPtrX * 8.2 + (smoothIdx - 2) * 1.1,
        smoothPtrY * 3.6 + 0.5,
        1.8 - smoothPtrY * 3.4
      );
      cursorLight.intensity = 4.8 + pulseBoost * 4.2 + Math.hypot(smoothPtrX, smoothPtrY) * 1.8;
      cyanEmissiveMat.emissiveIntensity = 1.35 + pulseBoost * 1.1;

      if (!reducedMotion) {
        particles.rotation.y = smoothPtrX * 0.06 + Math.sin(elapsed * 0.09) * 0.04;
        particles.position.y = Math.sin(elapsed * 0.25) * 0.18;
      }
    },
    dispose() {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTexs.forEach((t) => t.dispose());
    },
  };
}
