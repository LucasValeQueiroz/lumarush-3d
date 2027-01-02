import * as THREE from 'three';
import { computeRainSprayProfile } from '../core/dynamicWeather.js';

/**
 * AAA Forza / Need for Speed visual FX system:
 *  - Soft volumetric billowing tire smoke (`THREE.Sprite` multi-puff cloud alpha texture)
 *  - Additive hot-glowing drift & wall-scrape sparks (orange -> gold -> electric cyan)
 *  - Dual live Nitro afterburner exhaust plasma jets (flickering outer cyan cone + white-hot core)
 *    plus trailing additive plasma glow puffs
 *  - Persistent dark rubber tire skid marks laid down on the asphalt during Drift
 *  - Fiery additive Nitro Takedown explosion bursts
 */

let sharedSmokeTex = null;
let sharedGlowTex = null;

function getSmokeTexture() {
  if (sharedSmokeTex) return sharedSmokeTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // Layered multi-puff soft billowing cloud alpha texture (zero polygon edges!)
  const puffs = [
    [64, 64, 54, 0.55],
    [46, 56, 38, 0.35],
    [82, 58, 36, 0.35],
    [58, 78, 36, 0.3],
    [72, 46, 34, 0.3],
  ];
  for (const [cx, cy, r, alpha] of puffs) {
    const g = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
    g.addColorStop(0, `rgba(241, 245, 249, ${alpha})`);
    g.addColorStop(0.55, `rgba(203, 213, 225, ${alpha * 0.55})`);
    g.addColorStop(1, 'rgba(203, 213, 225, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  sharedSmokeTex = new THREE.CanvasTexture(canvas);
  sharedSmokeTex.colorSpace = THREE.SRGBColorSpace;
  return sharedSmokeTex;
}

function getAdditiveGlowTexture() {
  if (sharedGlowTex) return sharedGlowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 60);
  g.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.22, 'rgba(255, 255, 255, 0.85)');
  g.addColorStop(0.55, 'rgba(255, 255, 255, 0.28)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  sharedGlowTex = new THREE.CanvasTexture(canvas);
  sharedGlowTex.colorSpace = THREE.SRGBColorSpace;
  return sharedGlowTex;
}

export function createCarEffects(scene) {
  const SPARK_COUNT = 54;
  const SMOKE_COUNT = 64;
  const PLASMA_COUNT = 28;
  const SKID_COUNT = 900;

  const smokeTex = getSmokeTexture();
  const glowTex = getAdditiveGlowTexture();

  // Open-source AAA GPU particle batching: collapses 146 individual Sprite draw calls
  // + 146 SpriteMaterials into 3 single GPU THREE.Points draw calls with DynamicDrawUsage!
  const tmpColor = new THREE.Color();

  function createGpuParticleLayer(count, mapTex, blending) {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const alphas = new Float32Array(count);
    const rotations = new Float32Array(count);

    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    const colAttr = new THREE.BufferAttribute(colors, 3);
    const sizeAttr = new THREE.BufferAttribute(sizes, 1);
    const alphaAttr = new THREE.BufferAttribute(alphas, 1);
    const rotAttr = new THREE.BufferAttribute(rotations, 1);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    sizeAttr.setUsage(THREE.DynamicDrawUsage);
    alphaAttr.setUsage(THREE.DynamicDrawUsage);
    rotAttr.setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute('position', posAttr);
    geo.setAttribute('aColor', colAttr);
    geo.setAttribute('aSize', sizeAttr);
    geo.setAttribute('aAlpha', alphaAttr);
    geo.setAttribute('aRot', rotAttr);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: mapTex },
        uPointScale: { value: 520.0 },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        attribute float aRot;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vRot;
        uniform float uPointScale;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vRot = aRot;
          if (aAlpha <= 0.002) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            return;
          }
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(aSize * (uPointScale / max(1.0, -mvPosition.z)), 2.0, 256.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vRot;
        void main() {
          if (vAlpha <= 0.002) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float c = cos(vRot);
          float s = sin(vRot);
          vec2 rotUv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c) + 0.5;
          vec4 tex = texture2D(uMap, rotUv);
          float alpha = tex.a * vAlpha;
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(tex.rgb * vColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.visible = false;
    scene.add(points);

    return {
      points,
      positions,
      colors,
      sizes,
      alphas,
      rotations,
      posAttr,
      colAttr,
      sizeAttr,
      alphaAttr,
      rotAttr,
      colorDirty: false,
    };
  }

  // 1. Volumetric soft-billboard tire smoke (1 GPU Points draw call for all 64 puffs!)
  const smokeLayer = createGpuParticleLayer(SMOKE_COUNT, smokeTex, THREE.NormalBlending);
  const smokes = [];
  for (let i = 0; i < SMOKE_COUNT; i++) {
    smokes.push({
      life: 0,
      maxLife: 0.65,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      baseSize: 0.65,
      rot: 0,
      rotSpeed: (Math.random() - 0.5) * 2.2,
    });
  }
  let smokeCursor = 0;

  // 2. Additive glowing drift & impact sparks (1 GPU Points draw call for all 54 sparks!)
  const sparkLayer = createGpuParticleLayer(SPARK_COUNT, glowTex, THREE.AdditiveBlending);
  const sparks = [];
  for (let i = 0; i < SPARK_COUNT; i++) {
    sparks.push({
      life: 0,
      maxLife: 0.34,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      size: 0.42,
    });
  }
  let sparkCursor = 0;

  // 3. Trailing additive Nitro plasma puffs behind exhausts (1 GPU Points draw call for all 28 puffs!)
  const plasmaLayer = createGpuParticleLayer(PLASMA_COUNT, glowTex, THREE.AdditiveBlending);
  const plasmas = [];
  for (let i = 0; i < PLASMA_COUNT; i++) {
    plasmas.push({
      life: 0,
      maxLife: 0.22,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      size: 0.85,
    });
  }
  let plasmaCursor = 0;

  // 4. Dual Volumetric Nitro Afterburner Exhaust Jets (base inside exhaust tip -> tapered flame tip trailing -Z!)
  // Uses a Fresnel + mach-diamond ShaderMaterial so flames look sleek from behind (ZERO flat cyan circles!).
  const CAR_SCALE = 1.70;
  const afterburnerGroup = new THREE.Group();
  afterburnerGroup.scale.setScalar(CAR_SCALE);
  afterburnerGroup.visible = false;

  // ConeGeometry has base at -y and pointy tip at +y.
  // Translating +h/2 puts base at y=0 and tip at y=+h; rotating -PI/2 around X maps +y -> -z (trailing backward!).
  const outerJetGeo = new THREE.ConeGeometry(0.115, 1.65, 16, 1, true);
  outerJetGeo.translate(0, 0.825, 0);
  outerJetGeo.rotateX(-Math.PI / 2);

  const nitroJetUniforms = {
    uTime: { value: 0 },
    uCoreColor: { value: new THREE.Color('#ffffff') },
    uMidColor: { value: new THREE.Color('#38bdf8') },
    uTipColor: { value: new THREE.Color('#1d4ed8') },
  };

  const outerJetMat = new THREE.ShaderMaterial({
    uniforms: nitroJetUniforms,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uCoreColor;
      uniform vec3 uMidColor;
      uniform vec3 uTipColor;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        // vUv.y = 0 at exhaust nozzle base, 1 at trailing flame tip
        float along = clamp(vUv.y, 0.0, 1.0);
        float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.15);
        float mach = 0.78 + 0.22 * sin(along * 22.0 - uTime * 36.0);
        float nozzleFade = smoothstep(0.0, 0.08, along);
        float tipFade = pow(1.0 - along, 1.45);
        vec3 col = mix(uCoreColor, uMidColor, smoothstep(0.0, 0.42, along));
        col = mix(col, uTipColor, smoothstep(0.42, 0.95, along)) * (1.25 * mach);
        float alpha = clamp(edge * nozzleFade * tipFade * 0.92, 0.0, 0.95);
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const innerJetGeo = new THREE.ConeGeometry(0.062, 0.95, 12, 1, true);
  innerJetGeo.translate(0, 0.475, 0);
  innerJetGeo.rotateX(-Math.PI / 2);
  const innerJetMat = new THREE.MeshBasicMaterial({
    color: '#e0f2fe',
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const jetPairs = [];
  for (const ex of [-0.46, 0.46]) {
    const jetRoot = new THREE.Group();
    jetRoot.position.set(ex, 0.34, -1.94);
    const outer = new THREE.Mesh(outerJetGeo, outerJetMat);
    const inner = new THREE.Mesh(innerJetGeo, innerJetMat);
    jetRoot.add(outer, inner);
    afterburnerGroup.add(jetRoot);
    jetPairs.push(jetRoot);
  }
  scene.add(afterburnerGroup);

  // 5. Continuous 3D Rubber Skidmark Ribbons (left & right rear tires — ZERO stair-stepping!)
  const MAX_SKID_QUADS = 420;
  const VERTS_PER_QUAD = 6;
  const skidMat = new THREE.MeshBasicMaterial({
    color: '#090d16',
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  function createSkidRibbon() {
    const positions = new Float32Array(MAX_SKID_QUADS * VERTS_PER_QUAD * 3);
    const geo = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(positions, 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', attr);
    const mesh = new THREE.Mesh(geo, skidMat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return {
      mesh,
      positions,
      attr,
      cursor: 0,
      hasPrev: false,
      prevLx: 0,
      prevLy: 0,
      prevLz: 0,
      prevRx: 0,
      prevRy: 0,
      prevRz: 0,
      lastCx: 0,
      lastCz: 0,
    };
  }

  const leftSkidRibbon = createSkidRibbon();
  const rightSkidRibbon = createSkidRibbon();

  function appendSkidRibbonPoint(ribbon, cx, cy, cz, rx, rz, halfWidth = 0.23) {
    const lx = cx - rx * halfWidth;
    const lz = cz - rz * halfWidth;
    const rrx = cx + rx * halfWidth;
    const rrz = cz + rz * halfWidth;

    if (!ribbon.hasPrev) {
      ribbon.hasPrev = true;
      ribbon.prevLx = lx;
      ribbon.prevLy = cy;
      ribbon.prevLz = lz;
      ribbon.prevRx = rrx;
      ribbon.prevRy = cy;
      ribbon.prevRz = rrz;
      ribbon.lastCx = cx;
      ribbon.lastCz = cz;
      return;
    }

    const stepDist = Math.hypot(cx - ribbon.lastCx, cz - ribbon.lastCz);
    if (stepDist < 0.22) return;
    if (stepDist > 5.0) {
      // Teleport/respawn gap -> start fresh ribbon cleanly without stretching!
      ribbon.prevLx = lx;
      ribbon.prevLy = cy;
      ribbon.prevLz = lz;
      ribbon.prevRx = rrx;
      ribbon.prevRy = cy;
      ribbon.prevRz = rrz;
      ribbon.lastCx = cx;
      ribbon.lastCz = cz;
      return;
    }

    const base = ribbon.cursor * VERTS_PER_QUAD * 3;
    const p = ribbon.positions;
    // Triangle 1: prevL -> prevR -> currR
    p[base + 0] = ribbon.prevLx;
    p[base + 1] = ribbon.prevLy;
    p[base + 2] = ribbon.prevLz;
    p[base + 3] = ribbon.prevRx;
    p[base + 4] = ribbon.prevRy;
    p[base + 5] = ribbon.prevRz;
    p[base + 6] = rrx;
    p[base + 7] = cy;
    p[base + 8] = rrz;
    // Triangle 2: prevL -> currR -> currL
    p[base + 9] = ribbon.prevLx;
    p[base + 10] = ribbon.prevLy;
    p[base + 11] = ribbon.prevLz;
    p[base + 12] = rrx;
    p[base + 13] = cy;
    p[base + 14] = rrz;
    p[base + 15] = lx;
    p[base + 16] = cy;
    p[base + 17] = lz;

    ribbon.cursor = (ribbon.cursor + 1) % MAX_SKID_QUADS;
    ribbon.attr.needsUpdate = true;

    ribbon.prevLx = lx;
    ribbon.prevLy = cy;
    ribbon.prevLz = lz;
    ribbon.prevRx = rrx;
    ribbon.prevRy = cy;
    ribbon.prevRz = rrz;
    ribbon.lastCx = cx;
    ribbon.lastCz = cz;
  }

  function breakSkidRibbons() {
    leftSkidRibbon.hasPrev = false;
    rightSkidRibbon.hasPrev = false;
  }

  function resetSkids() {
    for (const r of [leftSkidRibbon, rightSkidRibbon]) {
      r.positions.fill(0);
      r.attr.needsUpdate = true;
      r.cursor = 0;
      r.hasPrev = false;
    }
  }

  // 5b. 3D Rigid-Body Guardrail Shatter Debris Pool (Burnout/Forza 1:1 W-beam rails, I-beam posts, reflectors & concrete!)
  const DEBRIS_COUNT = 32;
  const debrisList = [];

  // Genuine 3D corrugated W-beam galvanized Armco rail cross-section extruded into 1.7m torn sections
  const wBeamShape = new THREE.Shape();
  wBeamShape.moveTo(0.0, -0.22);
  wBeamShape.lineTo(-0.09, -0.14);
  wBeamShape.lineTo(0.03, -0.05);
  wBeamShape.lineTo(-0.09, 0.05);
  wBeamShape.lineTo(0.03, 0.14);
  wBeamShape.lineTo(-0.08, 0.22);
  wBeamShape.lineTo(-0.02, 0.24);
  wBeamShape.lineTo(0.09, 0.14);
  wBeamShape.lineTo(-0.03, 0.05);
  wBeamShape.lineTo(0.09, -0.05);
  wBeamShape.lineTo(-0.03, -0.14);
  wBeamShape.lineTo(0.06, -0.22);
  wBeamShape.closePath();

  const railChunkGeo = new THREE.ExtrudeGeometry(wBeamShape, {
    depth: 1.72,
    bevelEnabled: false,
    steps: 1,
  });
  railChunkGeo.center();

  const postChunkGeo = new THREE.BoxGeometry(0.16, 1.24, 0.18);
  const reflChunkGeo = new THREE.BoxGeometry(0.11, 0.15, 0.26);
  const concreteChunkGeo = new THREE.DodecahedronGeometry(0.24, 0);

  const railDebrisMat = new THREE.MeshStandardMaterial({
    color: '#d8e1ec',
    metalness: 0.84,
    roughness: 0.26,
  });
  const postDebrisMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    metalness: 0.74,
    roughness: 0.42,
  });
  const reflRedDebrisMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#dc2626',
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const reflAmberDebrisMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    emissive: '#facc15',
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  const concreteDebrisMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.94,
    metalness: 0.04,
  });

  for (let i = 0; i < DEBRIS_COUNT; i++) {
    const mod = i % 8;
    let geo = railChunkGeo;
    let mat = railDebrisMat;
    let kind = 'rail';
    if (mod === 2 || mod === 5) {
      geo = postChunkGeo;
      mat = postDebrisMat;
      kind = 'post';
    } else if (mod === 6) {
      geo = reflChunkGeo;
      mat = i % 16 < 8 ? reflRedDebrisMat : reflAmberDebrisMat;
      kind = 'reflector';
    } else if (mod === 7) {
      geo = concreteChunkGeo;
      mat = concreteDebrisMat;
      kind = 'concrete';
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    scene.add(mesh);
    debrisList.push({
      mesh,
      kind,
      life: 0,
      maxLife: 2.35,
      bounced: false,
      groundY: -0.18,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
    });
  }
  let debrisCursor = 0;

  // 5c. 3D Off-Road Dirt Clods & Grass/Leaf Spray Pool (kicked up by all 4 tires on meadow grass!)
  const CLOD_COUNT = 28;
  const clodList = [];
  const clodGeo = new THREE.TetrahedronGeometry(0.17, 0);
  const dirtClodMat = new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.95 });
  const grassClodMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.85 });
  for (let i = 0; i < CLOD_COUNT; i++) {
    const mesh = new THREE.Mesh(clodGeo, i % 2 === 0 ? dirtClodMat : grassClodMat);
    mesh.visible = false;
    scene.add(mesh);
    clodList.push({
      mesh,
      life: 0,
      maxLife: 0.82,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
    });
  }
  let clodCursor = 0;

  function spawnOffroadClod(x, y, z, vx, vy, vz) {
    const c = clodList[clodCursor];
    clodCursor = (clodCursor + 1) % CLOD_COUNT;
    c.life = c.maxLife * (0.75 + Math.random() * 0.45);
    c.pos.set(x, y, z);
    c.vel.set(vx, vy, vz);
    c.rotVel.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
    c.mesh.position.copy(c.pos);
    c.mesh.scale.setScalar(0.75 + Math.random() * 0.65);
    c.mesh.visible = true;
  }

  let spawnAccum = 0;
  let skidAccum = 0;
  let flickerTime = 0;

  const colorCache = new Map();
  function getCachedColor(hex) {
    let c = colorCache.get(hex);
    if (!c) {
      c = new THREE.Color(hex);
      colorCache.set(hex, c);
    }
    return c;
  }

  function spawnSmoke(x, y, z, vx, vy, vz, size = 0.7, tint = '#e2e8f0') {
    const idx = smokeCursor;
    const p = smokes[idx];
    smokeCursor = (smokeCursor + 1) % SMOKE_COUNT;
    p.life = p.maxLife;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
    p.baseSize = size;
    p.rot = Math.random() * Math.PI * 2;
    const col = getCachedColor(tint);
    const c3 = idx * 3;
    smokeLayer.colors[c3] = col.r;
    smokeLayer.colors[c3 + 1] = col.g;
    smokeLayer.colors[c3 + 2] = col.b;
    smokeLayer.colorDirty = true;
  }

  function spawnSpark(x, y, z, vx, vy, vz, color = '#fde047', size = 0.42) {
    const idx = sparkCursor;
    const p = sparks[idx];
    sparkCursor = (sparkCursor + 1) % SPARK_COUNT;
    p.life = p.maxLife;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
    p.size = size;
    const col = getCachedColor(color);
    const c3 = idx * 3;
    sparkLayer.colors[c3] = col.r;
    sparkLayer.colors[c3 + 1] = col.g;
    sparkLayer.colors[c3 + 2] = col.b;
    sparkLayer.colorDirty = true;
  }

  function spawnPlasma(x, y, z, vx, vy, vz, color = '#38bdf8', size = 0.9) {
    const idx = plasmaCursor;
    const p = plasmas[idx];
    plasmaCursor = (plasmaCursor + 1) % PLASMA_COUNT;
    p.life = p.maxLife;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
    p.size = size;
    const col = getCachedColor(color);
    const c3 = idx * 3;
    plasmaLayer.colors[c3] = col.r;
    plasmaLayer.colors[c3 + 1] = col.g;
    plasmaLayer.colors[c3 + 2] = col.b;
    plasmaLayer.colorDirty = true;
  }

  function stampSkidMark(x, y, z, yaw) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    skidMesh.setMatrixAt(skidCursor, dummy.matrix);
    skidCursor = (skidCursor + 1) % SKID_COUNT;
    skidMesh.instanceMatrix.needsUpdate = true;
  }

  function update(dt, carState) {
    flickerTime += dt * 42;

    const visualHeading = carState.heading + (carState.driftAngle || 0);
    const fx = Math.sin(visualHeading);
    const fz = Math.cos(visualHeading);
    const rx = -fz;
    const rz = fx;

    // Live Dual Volumetric Nitro Afterburner Jets attached to rear exhaust tips
    if (carState.boostActive) {
      afterburnerGroup.visible = true;
      afterburnerGroup.position.set(carState.x, carState.y + 0.055, carState.z);
      afterburnerGroup.rotation.y = visualHeading;
      nitroJetUniforms.uTime.value = flickerTime;
      const pulse = 0.88 + Math.sin(flickerTime) * 0.18 + Math.cos(flickerTime * 1.7) * 0.10;
      for (const jet of jetPairs) {
        jet.scale.set(0.96 + Math.random() * 0.08, 0.96 + Math.random() * 0.08, pulse);
      }
    } else {
      afterburnerGroup.visible = false;
    }

    // Continuous vertex-connected 3D rubber skidmark ribbons directly beneath both real 911 GLB rear tires!
    const isWheelspinning = (carState.wheelspin || 0) > 0.22;
    const isHardBraking = Boolean(carState.hardBraking);
    const shouldLeaveSkids =
      !carState.airborne &&
      !carState.offTrack &&
      ((isWheelspinning && carState.speed > 0.4) ||
        (carState.drifting && carState.speed > 10) ||
        isHardBraking ||
        Boolean(carState.justLandedJump));

    if (shouldLeaveSkids) {
      // Road ribbon sits at y + 0.06 -> place continuous rubber ribbons cleanly on top at +0.085 (zero underground clipping!)
      const wy = carState.y + 0.085;
      const rearDist = 2.12;
      const trackHalf = 1.32; // exact 1.70x Luma701 GT-RS rear tire lateral track!
      const lx = carState.x - fx * rearDist - rx * trackHalf;
      const lz = carState.z - fz * rearDist - rz * trackHalf;
      const rrx = carState.x - fx * rearDist + rx * trackHalf;
      const rrz = carState.z - fz * rearDist + rz * trackHalf;
      appendSkidRibbonPoint(leftSkidRibbon, lx, wy, lz, rx, rz, 0.23);
      appendSkidRibbonPoint(rightSkidRibbon, rrx, wy, rrz, rx, rz, 0.23);
    } else {
      breakSkidRibbons();
    }

    spawnAccum += dt;
    if (spawnAccum >= 0.018) {
      spawnAccum = 0;

      // Billowing volumetric launch burnout & hard-braking tire smoke from rear tires!
      if ((isWheelspinning || isHardBraking) && !carState.drifting && !carState.airborne) {
        const smokeScale = isWheelspinning ? 1.28 : 0.95;
        for (const side of [-1.56, 1.56]) {
          const wx = carState.x - fx * 2.35 + rx * side;
          const wy = carState.y + 0.34;
          const wz = carState.z - fz * 2.35 + rz * side;
          spawnSmoke(
            wx + (Math.random() - 0.5) * 0.28,
            wy + 0.08,
            wz + (Math.random() - 0.5) * 0.28,
            -fx * (isWheelspinning ? 5.2 : 2.2) + (Math.random() - 0.5) * 1.8,
            1.35 + Math.random() * 1.15,
            -fz * (isWheelspinning ? 5.2 : 2.2) + (Math.random() - 0.5) * 1.8,
            smokeScale + Math.random() * 0.42,
            isWheelspinning ? '#f1f5f9' : '#cbd5e1',
          );
        }
      }

      // Billowing volumetric tire smoke & glowing drift sparks
      if (carState.drifting) {
        const sparkColor =
          carState.driftLevel >= 2 ? '#38bdf8' : carState.driftLevel === 1 ? '#facc15' : '#fb923c';

        for (const side of [-1.56, 1.56]) {
          const wx = carState.x - fx * 2.35 + rx * side;
          const wy = carState.y + 0.34;
          const wz = carState.z - fz * 2.35 + rz * side;

          spawnSmoke(
            wx + (Math.random() - 0.5) * 0.32,
            wy + 0.1,
            wz + (Math.random() - 0.5) * 0.32,
            -fx * 2.6 + (Math.random() - 0.5) * 2.2,
            1.2 + Math.random() * 1.1,
            -fz * 2.6 + (Math.random() - 0.5) * 2.2,
            1.16 + Math.random() * 0.4,
            '#e2e8f0',
          );

          if (Math.random() < 0.85) {
            spawnSpark(
              wx,
              wy + 0.04,
              wz,
              -fx * 11 + (Math.random() - 0.5) * 5.5,
              1.8 + Math.random() * 2.8,
              -fz * 11 + (Math.random() - 0.5) * 5.5,
              sparkColor,
              0.50 + Math.random() * 0.25,
            );
          }
        }
      }

      // F1/GT3 titanium bottom-out underbody sparks when suspension compresses on heavy jump landing!
      if ((carState.bottomOutSparks || 0) > 0 && !carState.airborne) {
        for (let k = 0; k < 5; k++) {
          const lateral = (Math.random() - 0.5) * 2.4;
          const sx = carState.x - fx * (1.2 + Math.random() * 1.4) + rx * lateral;
          const sy = carState.y + 0.14;
          const sz = carState.z - fz * (1.2 + Math.random() * 1.4) + rz * lateral;
          spawnSpark(
            sx,
            sy,
            sz,
            -fx * (14 + Math.random() * 10) + rx * (Math.random() - 0.5) * 5,
            0.9 + Math.random() * 2.4,
            -fz * (14 + Math.random() * 10) + rz * (Math.random() - 0.5) * 5,
            k % 2 === 0 ? '#fef08a' : '#fb923c',
            0.55 + Math.random() * 0.25,
          );
        }
      }

      // Metallic additive sparks on wall impact
      if (carState.wallHitImpact > 0.22 && carState.wallHitSide) {
        const side = carState.wallHitSide * 1.84;
        const sx = carState.x + rx * side;
        const sy = carState.y + 0.85;
        const sz = carState.z + rz * side;
        for (let k = 0; k < 3; k++) {
          spawnSpark(
            sx,
            sy,
            sz,
            -fx * 9 - rx * carState.wallHitSide * 4 + (Math.random() - 0.5) * 4,
            2.4 + Math.random() * 3.6,
            -fz * 9 - rz * carState.wallHitSide * 4 + (Math.random() - 0.5) * 4,
            '#fde047',
            0.60,
          );
        }
      }

      // Off-road 4-wheel dirt clods, green grass spray & warm earthen dust plumes!
      if (carState.offTrack && !carState.airborne && Math.abs(carState.speed) > 4.5) {
        const wheelAnchors = [
          { sx: -1.56, sz: -2.25 },
          { sx: 1.56, sz: -2.25 },
          { sx: -1.52, sz: 1.95 },
          { sx: 1.52, sz: 1.95 },
        ];
        for (const w of wheelAnchors) {
          const wx = carState.x + fx * w.sz + rx * w.sx;
          const wy = carState.y + 0.16;
          const wz = carState.z + fz * w.sz + rz * w.sx;
          if (Math.random() < 0.72) {
            spawnOffroadClod(
              wx + (Math.random() - 0.5) * 0.25,
              wy + 0.06,
              wz + (Math.random() - 0.5) * 0.25,
              -fx * (4.5 + Math.random() * 5.5) + rx * (Math.sign(w.sx) * (1.2 + Math.random() * 2.2)),
              3.2 + Math.random() * 4.4,
              -fz * (4.5 + Math.random() * 5.5) + rz * (Math.sign(w.sx) * (1.2 + Math.random() * 2.2)),
            );
          }
          if (w.sz < 0 && Math.random() < 0.65) {
            spawnSmoke(
              wx,
              wy + 0.12,
              wz,
              -fx * 3.5 + (Math.random() - 0.5) * 2.0,
              1.1 + Math.random() * 1.1,
              -fz * 3.5 + (Math.random() - 0.5) * 2.0,
              1.1 + Math.random() * 0.45,
              '#a89070',
            );
          }
        }
      }

      // Wet-asphalt F1/GT3 rooster-tail water spray mist scaled smoothly by roadWetness + wet-drift front splashes!
      const spray = computeRainSprayProfile({
        roadWetness: carState.roadWetness,
        isRaining: carState.isRaining,
        speed: carState.speed,
        drifting: carState.drifting,
        airborne: carState.airborne,
        offTrack: carState.offTrack,
      });
      if (spray.active) {
        const spdRatio = Math.min(1.25, Math.abs(carState.speed) / 55);
        for (const side of [-1.32, 1.32]) {
          if (Math.random() < spray.rearChance) {
            const wx = carState.x - fx * 2.3 + rx * side;
            const wy = carState.y + 0.36;
            const wz = carState.z - fz * 2.3 + rz * side;
            spawnSmoke(
              wx + (Math.random() - 0.5) * 0.24,
              wy + Math.random() * 0.16,
              wz + (Math.random() - 0.5) * 0.24,
              -fx * (6.5 + spdRatio * 7.5) + rx * (Math.sign(side) * 0.8 + (Math.random() - 0.5) * 1.4),
              (1.4 + spdRatio * 1.8 + Math.random() * 0.9) * spray.loftScale,
              -fz * (6.5 + spdRatio * 7.5) + rz * (Math.sign(side) * 0.8 + (Math.random() - 0.5) * 1.4),
              0.95 * spray.sizeScale,
              '#dbeafe',
            );
          }
          if (spray.frontSplashChance > 0 && Math.random() < spray.frontSplashChance) {
            const fwx = carState.x + fx * 1.95 + rx * side;
            const fwz = carState.z + fz * 1.95 + rz * side;
            spawnSmoke(
              fwx,
              carState.y + 0.28,
              fwz,
              -fx * (3.5 + spdRatio * 4.0) + rx * (Math.sign(side) * 2.4),
              0.9 + Math.random() * 0.7,
              -fz * (3.5 + spdRatio * 4.0) + rz * (Math.sign(side) * 2.4),
              0.72 * spray.sizeScale,
              '#e0f2fe',
            );
          }
        }
      }

      // Aerodynamic Slipstream / Drafting air-stream wisps whipping past the fenders!
      if ((carState.slipstream || 0) > 0.22 && !carState.airborne) {
        for (const side of [-1.75, 1.75]) {
          if (Math.random() < 0.65) {
            const ax = carState.x + fx * (1.2 + Math.random() * 1.4) + rx * side;
            const ay = carState.y + 0.85 + Math.random() * 0.55;
            const az = carState.z + fz * (1.2 + Math.random() * 1.4) + rz * side;
            spawnPlasma(
              ax,
              ay,
              az,
              -fx * 22 + (Math.random() - 0.5) * 1.2,
              0.15 + Math.random() * 0.35,
              -fz * 22 + (Math.random() - 0.5) * 1.2,
              '#e0f2fe',
              0.68 + Math.random() * 0.25,
            );
          }
        }
      }

      // Trailing Nitro plasma glow puffs from dual rear exhausts
      if (carState.boostActive) {
        for (const ex of [-0.78, 0.78]) {
          const px = carState.x - fx * 4.0 + rx * ex;
          const py = carState.y + 0.61;
          const pz = carState.z - fz * 4.0 + rz * ex;
          spawnPlasma(
            px,
            py,
            pz,
            -fx * 13 + (Math.random() - 0.5) * 1.4,
            0.3 + Math.random() * 0.6,
            -fz * 13 + (Math.random() - 0.5) * 1.4,
            Math.random() < 0.45 ? '#bae6fd' : '#0ea5e9',
            1.1 + Math.random() * 0.4,
          );
        }
      }
    }

    // Integrate 3D off-road dirt clods & grass chunks
    for (let i = 0; i < CLOD_COUNT; i++) {
      const c = clodList[i];
      if (c.life > 0) {
        c.life -= dt;
        c.vel.y -= 22.0 * dt;
        c.pos.addScaledVector(c.vel, dt);
        if (c.pos.y < -0.24) {
          c.pos.y = -0.24;
          c.vel.y = Math.abs(c.vel.y) * 0.25;
          c.vel.x *= 0.65;
          c.vel.z *= 0.65;
        }
        c.mesh.position.copy(c.pos);
        c.mesh.rotation.x += c.rotVel.x * dt;
        c.mesh.rotation.y += c.rotVel.y * dt;
        c.mesh.rotation.z += c.rotVel.z * dt;
        const fade = Math.min(1, c.life / 0.25);
        c.mesh.scale.setScalar(Math.max(0.01, fade));
      } else {
        c.mesh.visible = false;
      }
    }

    // Integrate billowing volumetric tire smoke (1 GPU Points draw call)
    let activeSmokes = 0;
    for (let i = 0; i < SMOKE_COUNT; i++) {
      const p = smokes[i];
      if (p.life > 0) {
        p.life -= dt;
        const t = 1 - Math.max(0, p.life / p.maxLife);
        p.pos.addScaledVector(p.vel, dt);
        p.vel.multiplyScalar(1 - dt * 1.8);
        p.rot += p.rotSpeed * dt;
        const i3 = i * 3;
        smokeLayer.positions[i3] = p.pos.x;
        smokeLayer.positions[i3 + 1] = p.pos.y;
        smokeLayer.positions[i3 + 2] = p.pos.z;
        smokeLayer.sizes[i] = p.baseSize * (0.75 + t * 2.45);
        smokeLayer.rotations[i] = p.rot;
        smokeLayer.alphas[i] = t < 0.15 ? (t / 0.15) * 0.52 : (1 - t) * 0.52;
        activeSmokes += 1;
      } else {
        smokeLayer.alphas[i] = 0;
      }
    }
    smokeLayer.points.visible = activeSmokes > 0;
    if (activeSmokes > 0) {
      smokeLayer.posAttr.needsUpdate = true;
      smokeLayer.sizeAttr.needsUpdate = true;
      smokeLayer.alphaAttr.needsUpdate = true;
      smokeLayer.rotAttr.needsUpdate = true;
      if (smokeLayer.colorDirty) {
        smokeLayer.colAttr.needsUpdate = true;
        smokeLayer.colorDirty = false;
      }
    }

    // Integrate glowing additive sparks (1 GPU Points draw call)
    let activeSparks = 0;
    for (let i = 0; i < SPARK_COUNT; i++) {
      const p = sparks[i];
      if (p.life > 0) {
        p.life -= dt;
        const lifeRatio = Math.max(0, p.life / p.maxLife);
        p.vel.y -= 11 * dt;
        p.pos.addScaledVector(p.vel, dt);
        const i3 = i * 3;
        sparkLayer.positions[i3] = p.pos.x;
        sparkLayer.positions[i3 + 1] = p.pos.y;
        sparkLayer.positions[i3 + 2] = p.pos.z;
        sparkLayer.sizes[i] = p.size * (0.4 + lifeRatio * 0.9);
        sparkLayer.alphas[i] = lifeRatio;
        activeSparks += 1;
      } else {
        sparkLayer.alphas[i] = 0;
      }
    }
    sparkLayer.points.visible = activeSparks > 0;
    if (activeSparks > 0) {
      sparkLayer.posAttr.needsUpdate = true;
      sparkLayer.sizeAttr.needsUpdate = true;
      sparkLayer.alphaAttr.needsUpdate = true;
      if (sparkLayer.colorDirty) {
        sparkLayer.colAttr.needsUpdate = true;
        sparkLayer.colorDirty = false;
      }
    }

    // Integrate Nitro plasma trail puffs (1 GPU Points draw call)
    let activePlasmas = 0;
    for (let i = 0; i < PLASMA_COUNT; i++) {
      const p = plasmas[i];
      if (p.life > 0) {
        p.life -= dt;
        const lifeRatio = Math.max(0, p.life / p.maxLife);
        p.pos.addScaledVector(p.vel, dt);
        const i3 = i * 3;
        plasmaLayer.positions[i3] = p.pos.x;
        plasmaLayer.positions[i3 + 1] = p.pos.y;
        plasmaLayer.positions[i3 + 2] = p.pos.z;
        plasmaLayer.sizes[i] = p.size * (1.25 - lifeRatio * 0.45);
        plasmaLayer.alphas[i] = lifeRatio * 0.85;
        activePlasmas += 1;
      } else {
        plasmaLayer.alphas[i] = 0;
      }
    }
    plasmaLayer.points.visible = activePlasmas > 0;
    if (activePlasmas > 0) {
      plasmaLayer.posAttr.needsUpdate = true;
      plasmaLayer.sizeAttr.needsUpdate = true;
      plasmaLayer.alphaAttr.needsUpdate = true;
      if (plasmaLayer.colorDirty) {
        plasmaLayer.colAttr.needsUpdate = true;
        plasmaLayer.colorDirty = false;
      }
    }

    // Update tumbling 3D guardrail shatter debris with real gravity & ground bounce
    for (const d of debrisList) {
      if (d.life > 0) {
        d.life -= dt;
        d.vel.y -= 26.0 * dt;
        d.pos.addScaledVector(d.vel, dt);
        if (d.pos.y < d.groundY) {
          d.pos.y = d.groundY;
          if (!d.bounced && (d.kind === 'rail' || d.kind === 'post') && Math.abs(d.vel.y) > 4.0) {
            d.bounced = true;
            // Secondary metallic ground-scrape spark on first hard bounce!
            spawnSpark(
              d.pos.x,
              d.pos.y + 0.12,
              d.pos.z,
              d.vel.x * 0.35 + (Math.random() - 0.5) * 4,
              2.2 + Math.random() * 3.0,
              d.vel.z * 0.35 + (Math.random() - 0.5) * 4,
              '#fde047',
              0.42,
            );
          }
          d.vel.y = Math.abs(d.vel.y) * (d.kind === 'concrete' ? 0.28 : 0.42);
          d.vel.x *= 0.74;
          d.vel.z *= 0.74;
          d.rotVel.multiplyScalar(0.76);
        }
        d.mesh.position.copy(d.pos);
        d.mesh.rotation.x += d.rotVel.x * dt;
        d.mesh.rotation.y += d.rotVel.y * dt;
        d.mesh.rotation.z += d.rotVel.z * dt;
        const fade = Math.min(1, d.life / 0.45);
        d.mesh.scale.setScalar(Math.max(0.01, fade));
      } else {
        d.mesh.visible = false;
      }
    }
  }

  /**
   * Launches 28 tumbling 3D corrugated Armco W-beam rail sections, steel I-beam posts,
   * glowing safety reflectors & shattered concrete plinth rubble + hot sparks & impact dust
   * carried along the car's exact crash velocity vector!
   */
  function triggerGuardrailSmash(hit) {
    if (!hit) return;
    const nx = hit.nx ?? 1;
    const nz = hit.nz ?? 0;
    const tx = -nz;
    const tz = nx;
    const carryVx = (hit.vx ?? 0) * 0.42;
    const carryVz = (hit.vz ?? 0) * 0.42;
    const baseGroundY = Math.min(-0.18, (hit.y ?? 0.6) - 0.78);
    const railYaw = Math.atan2(tx, tz);

    for (let i = 0; i < 28; i++) {
      const d = debrisList[debrisCursor];
      debrisCursor = (debrisCursor + 1) % DEBRIS_COUNT;
      d.life = d.maxLife * (0.85 + Math.random() * 0.3);
      d.bounced = false;
      d.groundY = baseGroundY;

      // Distribute shards along the ~8m torn guardrail breach for a 1:1 visual handoff!
      const along = ((i / 27) - 0.5) * 7.8 + (Math.random() - 0.5) * 0.8;
      d.pos.set(
        hit.x + tx * along + nx * (Math.random() * 0.35),
        (hit.y ?? 0.6) + (d.kind === 'concrete' ? -0.35 : Math.random() * 0.55),
        hit.z + tz * along + nz * (Math.random() * 0.35),
      );

      const outSpd = d.kind === 'reflector' ? 14 + Math.random() * 14 : 9 + Math.random() * 16;
      const liftSpd = d.kind === 'concrete' ? 4.5 + Math.random() * 5.5 : 7.0 + Math.random() * 11.0;
      d.vel.set(
        nx * outSpd + carryVx + (Math.random() - 0.5) * 8,
        liftSpd,
        nz * outSpd + carryVz + (Math.random() - 0.5) * 8,
      );
      d.rotVel.set(
        (Math.random() - 0.5) * 15,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 15,
      );
      d.mesh.position.copy(d.pos);
      d.mesh.rotation.set(0, railYaw + (Math.random() - 0.5) * 0.4, 0);
      d.mesh.scale.setScalar(1);
      d.mesh.visible = true;
    }
    for (let s = 0; s < 30; s++) {
      const along = (Math.random() - 0.5) * 6.5;
      spawnSpark(
        hit.x + tx * along,
        (hit.y ?? 0.6) + 0.25 + Math.random() * 0.4,
        hit.z + tz * along,
        nx * (10 + Math.random() * 16) + carryVx * 0.55 + (Math.random() - 0.5) * 10,
        3.5 + Math.random() * 8.5,
        nz * (10 + Math.random() * 16) + carryVz * 0.55 + (Math.random() - 0.5) * 10,
        s % 2 === 0 ? '#fde047' : '#fb923c',
        0.72,
      );
    }
    for (let m = 0; m < 12; m++) {
      const along = (Math.random() - 0.5) * 6.5;
      spawnSmoke(
        hit.x + tx * along,
        (hit.y ?? 0.6) + 0.35,
        hit.z + tz * along,
        nx * (4 + Math.random() * 6) + carryVx * 0.25 + (Math.random() - 0.5) * 4,
        2.2 + Math.random() * 3.8,
        nz * (4 + Math.random() * 6) + carryVz * 0.25 + (Math.random() - 0.5) * 4,
        1.25 + Math.random() * 0.55,
        '#cbd5e1',
      );
    }
  }

  function triggerExplosion(x, y, z) {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 7 + Math.random() * 13;
      spawnSpark(
        x + (Math.random() - 0.5) * 1.1,
        y + 0.7 + Math.random() * 0.6,
        z + (Math.random() - 0.5) * 1.1,
        Math.cos(a) * spd,
        4.5 + Math.random() * 8.5,
        Math.sin(a) * spd,
        i % 2 === 0 ? '#fb923c' : '#fde047',
        0.78,
      );
    }
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * 5.5;
      spawnSmoke(
        x + (Math.random() - 0.5) * 1.2,
        y + 0.7 + Math.random() * 0.7,
        z + (Math.random() - 0.5) * 1.2,
        Math.cos(a) * spd,
        2.5 + Math.random() * 4.2,
        Math.sin(a) * spd,
        1.15,
        '#94a3b8',
      );
    }
  }

  /**
   * Fires hot orange-amber exhaust pop/backfire flashes & embers from both rear tailpipes
   * in exact sync with CarAudioEngine high-RPM overrun pops & PDK upshift barks.
   */
  function triggerBackfire(carState) {
    const visualHeading = carState.heading + (carState.driftAngle || 0);
    const fx = Math.sin(visualHeading);
    const fz = Math.cos(visualHeading);
    const rx = -fz;
    const rz = fx;

    for (const ex of [-0.78, 0.78]) {
      const px = carState.x - fx * 3.88 + rx * ex;
      const py = carState.y + 0.61;
      const pz = carState.z - fz * 3.88 + rz * ex;

      // Bright incandescent core pop flash
      spawnPlasma(px, py, pz, -fx * 8, 0.2, -fz * 8, '#fb923c', 1.56);
      // Hot ember sparks
      for (let k = 0; k < 2; k++) {
        spawnSpark(
          px,
          py,
          pz,
          -fx * (10 + Math.random() * 5) + (Math.random() - 0.5) * 2.5,
          0.6 + Math.random() * 1.4,
          -fz * (10 + Math.random() * 5) + (Math.random() - 0.5) * 2.5,
          k === 0 ? '#fde047' : '#f97316',
          0.38,
        );
      }
    }
  }

  return { update, triggerExplosion, triggerBackfire, triggerGuardrailSmash, resetSkids };
}
