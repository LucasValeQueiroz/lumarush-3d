import * as THREE from 'three';
import { createAsphaltNormalMap, createAsphaltRoughnessMap } from './pbrTextures.js';

/**
 * Generates procedural 3D road geometry, red/white racing curbs, colorful
 * guardrails, checkered start line, and the "LumaRush 3D • Lucas & Lumairam" start arch.
 */
export function buildTrackMesh(track) {
  const group = new THREE.Group();
  const samples = track.samples;
  const n = samples.length;

  // 1. Procedural asphalt texture + optional Forza PBR Normal & Roughness maps
  const roadTex = createRoadTexture();
  const roadRepeatY = Math.round(track.totalLength / 10);
  roadTex.repeat.set(1, roadRepeatY);

  const normalMap = createAsphaltNormalMap(256);
  normalMap.repeat.set(3, roadRepeatY * 2);

  const roughnessMap = createAsphaltRoughnessMap(256);
  roughnessMap.repeat.set(1, roadRepeatY);

  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.78,
    metalness: 0.08,
    normalScale: new THREE.Vector2(0.55, 0.55),
  });

  const roadMesh = buildRibbonMesh(samples, -(track.halfWidth + 0.15), track.halfWidth + 0.15, 0.06, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // 2. Sculpted 3D FIA beveled concrete curbs with PBR rumble-strip normal map & tire rubber wear
  const curbRepeatY = Math.round(track.totalLength / 4.2);
  const curbTex = createCurbTexture();
  curbTex.repeat.set(1, curbRepeatY);
  const curbNormalMap = createCurbNormalMap();
  curbNormalMap.repeat.set(1, curbRepeatY);

  const curbMat = new THREE.MeshStandardMaterial({
    map: curbTex,
    normalMap: curbNormalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.84,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const leftCurb = buildSculptedCurbMesh(
    samples,
    [
      { offset: -(track.halfWidth + 1.44), y: 0.02, u: 1.0 },
      { offset: -(track.halfWidth + 1.16), y: 0.175, u: 0.82 },
      { offset: -(track.halfWidth + 0.34), y: 0.165, u: 0.24 },
      { offset: -(track.halfWidth - 0.12), y: 0.064, u: 0.0 },
    ],
    curbMat,
  );
  const rightCurb = buildSculptedCurbMesh(
    samples,
    [
      { offset: track.halfWidth - 0.12, y: 0.064, u: 0.0 },
      { offset: track.halfWidth + 0.34, y: 0.165, u: 0.24 },
      { offset: track.halfWidth + 1.16, y: 0.175, u: 0.82 },
      { offset: track.halfWidth + 1.44, y: 0.02, u: 1.0 },
    ],
    curbMat,
  );
  leftCurb.castShadow = true;
  leftCurb.receiveShadow = true;
  rightCurb.castShadow = true;
  rightCurb.receiveShadow = true;
  group.add(leftCurb, rightCurb);

  // 3. Realistic Double-Tier Corrugated Armco Steel Guardrails + I-Beam Posts + Reflectors
  const armcoRepeatX = Math.round(track.totalLength / 4.5);
  const armcoTex = createArmcoSteelTexture();
  armcoTex.repeat.set(armcoRepeatX, 1);
  const armcoNormalMap = createArmcoNormalMap();
  armcoNormalMap.repeat.set(armcoRepeatX, 1);

  const armcoMat = new THREE.MeshStandardMaterial({
    map: armcoTex,
    normalMap: armcoNormalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    metalness: 0.76,
    roughness: 0.34,
    side: THREE.DoubleSide,
  });

  const leftGuardrail = buildArmcoGuardrailSystem(samples, -(track.halfWidth + 1.38), -1, armcoMat);
  const rightGuardrail = buildArmcoGuardrailSystem(samples, track.halfWidth + 1.38, 1, armcoMat);
  group.add(leftGuardrail, rightGuardrail);

  // 4. Start / Finish checkered strip & LUMAIRAM arch
  const startSample = samples[0];
  const startArch = buildStartArch(track, startSample);
  group.add(startArch);

  // 5. Thematic "LUMAIRAM" roadside billboards along scenic turns
  addRoadsideBillboards(group, track);

  // 6. Glowing Asphalt-style Boost Pads on the road surface
  const boostPadTextures = addBoostPads(group, track);

  group.userData.setAnisotropy = (value) => {
    roadTex.anisotropy = value;
    curbTex.anisotropy = value;
    curbNormalMap.anisotropy = value;
    armcoTex.anisotropy = value;
    armcoNormalMap.anisotropy = value;
    normalMap.anisotropy = value;
    roughnessMap.anisotropy = value;
    roadTex.needsUpdate = true;
    curbTex.needsUpdate = true;
    armcoTex.needsUpdate = true;
  };

  group.userData.setPbrEnabled = (enabled) => {
    roadMat.normalMap = enabled ? normalMap : null;
    roadMat.roughnessMap = enabled ? roughnessMap : null;
    roadMat.roughness = enabled ? 0.85 : 0.82;
    roadMat.needsUpdate = true;
    curbMat.normalMap = enabled ? curbNormalMap : null;
    curbMat.needsUpdate = true;
    armcoMat.normalMap = enabled ? armcoNormalMap : null;
    armcoMat.needsUpdate = true;
  };

  group.userData.updateAnimations = (dt) => {
    for (const tex of boostPadTextures) {
      tex.offset.y = (tex.offset.y - dt * 1.8) % 1;
    }
  };

  return group;
}

/**
 * Builds a sculpted 3D multi-point cross-section concrete racing curb ribbon
 * along the closed track spline (profile points ordered left-to-right for +Y normals).
 */
function buildSculptedCurbMesh(samples, profile, material) {
  const n = samples.length;
  const stride = profile.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const v = i / n;
    for (let p = 0; p < stride; p++) {
      const pt = profile[p];
      positions.push(s.x + s.rx * pt.offset, s.y + pt.y, s.z + s.rz * pt.offset);
      uvs.push(pt.u, v);
    }
    if (i < n) {
      const base = i * stride;
      for (let p = 0; p < stride - 1; p++) {
        indices.push(base + p, base + p + 1, base + stride + p);
        indices.push(base + p + 1, base + stride + p + 1, base + stride + p);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

function buildRibbonMesh(samples, leftOffset, rightOffset, yOffset, material) {
  const n = samples.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const v = i / n;

    const lx = s.x + s.rx * leftOffset;
    const lz = s.z + s.rz * leftOffset;
    const rx = s.x + s.rx * rightOffset;
    const rz = s.z + s.rz * rightOffset;
    const y = s.y + yOffset;

    positions.push(lx, y, lz, rx, y, rz);
    uvs.push(0, v, 1, v);

    if (i < n) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  return new THREE.Mesh(geo, material);
}

/**
 * Builds a realistic FIA / Nürburgring double-tier corrugated Armco galvanized steel
 * guardrail system with a concrete foundation plinth, GPU-instanced steel I-beam
 * support posts, and glowing roadside safety reflectors.
 */
function buildArmcoGuardrailSystem(samples, lateralOffset, sideSign, armcoMat) {
  const railGroup = new THREE.Group();
  const n = samples.length;

  // 1. Concrete safety base plinth extending below meadow ground (-0.55) so hills never float
  const plinthPos = [];
  const plinthIdx = [];
  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const x = s.x + s.rx * (lateralOffset + sideSign * 0.04);
    const z = s.z + s.rz * (lateralOffset + sideSign * 0.04);
    const y0 = Math.min(-0.55, s.y - 0.65);
    const y1 = s.y + 0.24;
    plinthPos.push(x, y0, z, x, y1, z);
    if (i < n) {
      const b = i * 2;
      plinthIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const plinthGeo = new THREE.BufferGeometry();
  plinthGeo.setAttribute('position', new THREE.Float32BufferAttribute(plinthPos, 3));
  plinthGeo.setIndex(plinthIdx);
  plinthGeo.computeVertexNormals();
  const plinthMesh = new THREE.Mesh(
    plinthGeo,
    new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.92, side: THREE.DoubleSide }),
  );
  plinthMesh.receiveShadow = true;
  railGroup.add(plinthMesh);

  // 2. Sculpted 3D Double-Tier W-Beam Corrugated Armco Steel Rail (y = 0.24 .. 1.04)
  const railProfile = [
    { dy: 0.24, dn: 0.0, v: 0.0 },
    { dy: 0.34, dn: -0.09, v: 0.14 },
    { dy: 0.44, dn: 0.02, v: 0.28 },
    { dy: 0.54, dn: -0.09, v: 0.42 },
    { dy: 0.62, dn: 0.03, v: 0.52 },
    { dy: 0.72, dn: -0.09, v: 0.66 },
    { dy: 0.84, dn: 0.02, v: 0.8 },
    { dy: 0.96, dn: -0.09, v: 0.93 },
    { dy: 1.03, dn: 0.05, v: 1.0 },
  ];
  const stride = railProfile.length;
  const railPos = [];
  const railUv = [];
  const railIdx = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const u = i / n;
    for (let p = 0; p < stride; p++) {
      const pt = railProfile[p];
      const off = lateralOffset + sideSign * pt.dn;
      railPos.push(s.x + s.rx * off, s.y + pt.dy, s.z + s.rz * off);
      railUv.push(u, pt.v);
    }
    if (i < n) {
      const base = i * stride;
      for (let p = 0; p < stride - 1; p++) {
        railIdx.push(base + p, base + p + 1, base + stride + p);
        railIdx.push(base + p + 1, base + stride + p + 1, base + stride + p);
      }
    }
  }

  const railGeo = new THREE.BufferGeometry();
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
  railGeo.setAttribute('uv', new THREE.Float32BufferAttribute(railUv, 2));
  railGeo.setIndex(railIdx);
  railGeo.computeVertexNormals();
  const railMesh = new THREE.Mesh(railGeo, armcoMat);
  railMesh.castShadow = true;
  railMesh.receiveShadow = true;
  railGroup.add(railMesh);

  // 3. GPU-Instanced Steel I-Beam Support Posts + Safety Reflectors along outer rail face
  const postStep = 2;
  const postCount = Math.floor(n / postStep);
  const postGeo = new THREE.BoxGeometry(0.14, 1.32, 0.16);
  const postMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    metalness: 0.72,
    roughness: 0.42,
  });
  const postsInst = new THREE.InstancedMesh(postGeo, postMat, postCount);
  postsInst.castShadow = true;
  postsInst.receiveShadow = true;

  const reflCount = Math.ceil(postCount / 2);
  const reflGeo = new THREE.BoxGeometry(0.08, 0.12, 0.22);
  const reflMat = new THREE.MeshStandardMaterial({
    color: sideSign > 0 ? '#ef4444' : '#f8fafc',
    emissive: sideSign > 0 ? '#dc2626' : '#facc15',
    emissiveIntensity: 0.65,
    roughness: 0.2,
  });
  const reflInst = new THREE.InstancedMesh(reflGeo, reflMat, reflCount);

  const dummy = new THREE.Object3D();
  let pIdx = 0;
  let rIdx = 0;
  for (let i = 0; i < n && pIdx < postCount; i += postStep) {
    const s = samples[i];
    const yaw = Math.atan2(s.tx, s.tz);
    const px = s.x + s.rx * (lateralOffset + sideSign * 0.14);
    const pz = s.z + s.rz * (lateralOffset + sideSign * 0.14);

    dummy.position.set(px, s.y + 0.44, pz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postsInst.setMatrixAt(pIdx, dummy.matrix);

    if (pIdx % 2 === 0 && rIdx < reflCount) {
      const rx = s.x + s.rx * (lateralOffset - sideSign * 0.04);
      const rz = s.z + s.rz * (lateralOffset - sideSign * 0.04);
      dummy.position.set(rx, s.y + 1.07, rz);
      dummy.updateMatrix();
      reflInst.setMatrixAt(rIdx, dummy.matrix);
      rIdx++;
    }
    pIdx++;
  }
  postsInst.instanceMatrix.needsUpdate = true;
  reflInst.instanceMatrix.needsUpdate = true;
  railGroup.add(postsInst, reflInst);

  return railGroup;
}

function createArmcoSteelTexture() {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#9aa5b1');
  grad.addColorStop(0.16, '#cfd8e3');
  grad.addColorStop(0.3, '#8894a2');
  grad.addColorStop(0.45, '#d5dee8');
  grad.addColorStop(0.54, '#3d4754');
  grad.addColorStop(0.66, '#d2dbe6');
  grad.addColorStop(0.8, '#8a96a4');
  grad.addColorStop(0.94, '#d8e1eb');
  grad.addColorStop(1.0, '#7c8796');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 900; i++) {
    const x = (i * 41) % w;
    const y = (i * 83) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
    ctx.fillRect(x, y, 16 + (i % 24), 1);
  }

  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.fillRect(w - 6, 0, 4, h);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(w - 2, 0, 2, h);

  for (const by of [36, 76, 114, 166, 206, 238]) {
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(w - 14, by, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(w - 14.8, by - 0.8, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.fillRect(42, 162, 68, 12);
  ctx.fillRect(145, 72, 54, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createArmcoNormalMap() {
  const w = 128;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const hf = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const v = y / h;
    const wave = Math.sin(v * Math.PI * 6) * 0.45;
    const gap = Math.abs(v - 0.52) < 0.04 ? -0.9 : 0;
    for (let x = 0; x < w; x++) {
      const seam = x > w - 4 ? -0.7 : 0;
      const brush = ((Math.sin(x * 3.1 + y * 47.3) * 43758.5) % 1) * 0.08;
      hf[y * w + x] = wave + gap + seam + brush;
    }
  }

  const strength = 2.0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const ym = Math.max(0, y - 1);
      const yp = Math.min(h - 1, y + 1);
      const dx = (hf[y * w + xp] - hf[y * w + xm]) * strength;
      const dy = (hf[yp * w + x] - hf[ym * w + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const idx = (y * w + x) * 4;
      data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function buildStartArch(track, s) {
  const arch = new THREE.Group();
  const halfSpan = track.halfWidth + 1.4;

  // Checkered finish strip on the asphalt
  const checkerTex = createCheckerTexture();
  const stripGeo = new THREE.PlaneGeometry(track.roadWidth, 3.2);
  const stripMat = new THREE.MeshStandardMaterial({
    map: checkerTex,
    roughness: 0.65,
  });
  const strip = new THREE.Mesh(stripGeo, stripMat);
  strip.rotation.x = -Math.PI / 2;
  strip.position.y = 0.08;
  arch.add(strip);

  // Two stylized pillars
  const pillarGeo = new THREE.CylinderGeometry(0.55, 0.7, 8.2, 12);
  const pillarMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
  const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
  leftPillar.position.set(-halfSpan, 4.1, 0);
  leftPillar.castShadow = true;

  const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
  rightPillar.position.set(halfSpan, 4.1, 0);
  rightPillar.castShadow = true;
  arch.add(leftPillar, rightPillar);

  // Top banner with "LumaRush 3D ★ LUMAIRAM"
  const bannerTex = createBannerTexture('LumaRush 3D  ★  LUMAIRAM');
  const bannerGeo = new THREE.BoxGeometry(halfSpan * 2 + 1.4, 2.3, 0.8);
  const sideMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.4 });
  const faceMat = new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.35 });
  const banner = new THREE.Mesh(bannerGeo, [
    sideMat,
    sideMat,
    sideMat,
    sideMat,
    faceMat,
    faceMat,
  ]);
  banner.position.set(0, 7.8, 0);
  banner.castShadow = true;
  arch.add(banner);

  arch.position.set(s.x, s.y, s.z);
  arch.rotation.y = Math.atan2(s.tx, s.tz);
  return arch;
}

function createRoadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle asphalt grain
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 600; i++) {
    ctx.fillRect((i * 73) % 512, (i * 97) % 256, 2, 2);
  }

  // Crisp white outer shoulder lines
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(14, 0, 8, 256);
  ctx.fillRect(490, 0, 8, 256);

  // Two golden/white dashed dividers creating 3 spacious racing lanes!
  const lane1X = Math.round(512 / 3) - 4;
  const lane2X = Math.round((512 * 2) / 3) - 4;
  ctx.fillStyle = '#fde047';
  for (const lx of [lane1X, lane2X]) {
    ctx.fillRect(lx, 18, 8, 92);
    ctx.fillRect(lx, 146, 8, 92);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-res weathered FIA concrete racing curb albedo:
 * painted crimson & sun-bleached concrete blocks, dark concrete expansion seams,
 * aggregate grit, chipped apex wear, and vulcanized tire rubber scuff marks.
 */
function createCurbTexture() {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // 1. Base weathered racing red & concrete off-white alternating blocks
  ctx.fillStyle = '#c4242b';
  ctx.fillRect(0, 0, w, 256);
  ctx.fillStyle = '#e2e5e9';
  ctx.fillRect(0, 256, w, 256);

  // 2. Subtle concrete aggregate grain & micro-speckle across entire curb
  for (let i = 0; i < 3200; i++) {
    const x = (i * 53 + 17) % w;
    const y = (i * 97 + 31) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // 3. Recessed concrete expansion seams between every painted block (y=0, y=256)
  for (const seamY of [0, 256]) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
    ctx.fillRect(0, seamY, w, 7);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(0, seamY + 7, w, 2);
  }

  // 4. Transverse anti-slip FIA rumble strip grooves (subtle dark shading)
  for (let y = 16; y < h; y += 24) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.fillRect(18, y, w - 36, 5);
  }

  // 5. Inner racing edge concrete wear & chipped paint (u = 0..0.38 is asphalt side)
  const edgeWear = ctx.createLinearGradient(0, 0, 90, 0);
  edgeWear.addColorStop(0, 'rgba(65, 72, 82, 0.45)');
  edgeWear.addColorStop(0.45, 'rgba(65, 72, 82, 0.15)');
  edgeWear.addColorStop(1, 'rgba(65, 72, 82, 0)');
  ctx.fillStyle = edgeWear;
  ctx.fillRect(0, 0, 95, h);

  // 6. Vulcanized dark tire rubber scuff streaks clipped along the racing inner half
  for (let s = 0; s < 14; s++) {
    const sx = 14 + (s * 19) % 115;
    const sy = (s * 67) % h;
    const sh = 70 + (s % 4) * 45;
    ctx.fillStyle = 'rgba(18, 22, 28, 0.16)';
    ctx.fillRect(sx, sy, 6 + (s % 5) * 3, sh);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural PBR Normal Map for FIA sawtooth rumble grooves, block expansion joints,
 * and rough poured-concrete aggregate texture.
 */
function createCurbNormalMap() {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const hf = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const seamDist = Math.min(y % 128, 128 - (y % 128));
    const seamDip = seamDist < 3 ? -0.85 : 0;
    // Sawtooth rumble strip ribs every 12 texels
    const ribPhase = (y % 12) / 12;
    const rib = ribPhase < 0.45 ? ribPhase * 1.3 : (1 - ribPhase) * 0.9;
    for (let x = 0; x < w; x++) {
      const grit = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) * 0.22;
      const inRibZone = x > 8 && x < w - 8 ? 1 : 0.2;
      hf[y * w + x] = seamDip + rib * 0.65 * inRibZone + grit;
    }
  }

  const strength = 2.4;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const ym = (y - 1 + h) % h;
      const yp = (y + 1) % h;
      const dx = (hf[y * w + xp] - hf[y * w + xm]) * strength;
      const dy = (hf[yp * w + x] - hf[ym * w + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const idx = (y * w + x) * 4;
      data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createCheckerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const sq = 16;
  for (let y = 0; y < 64; y += sq) {
    for (let x = 0; x < 256; x += sq) {
      ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#ffffff' : '#0f172a';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBannerTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#1d4ed8');
  grad.addColorStop(0.5, '#3b82f6');
  grad.addColorStop(1, '#ff6b6b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 160);

  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 1008, 144);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 46px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 512, 84);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addRoadsideBillboards(group, track) {
  const signs = [
    { frac: 0.14, side: -1, text: '★ COPA LUMAIRAM ★' },
    { frac: 0.36, side: 1, text: 'DRIFT: SEGURE SPACE!' },
    { frac: 0.62, side: -1, text: 'LUMAIRAM RACING 3D' },
    { frac: 0.84, side: 1, text: '★ VALE ENSOLARADO ★' },
  ];

  const postGeo = new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8);
  const postMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 });

  for (const cfg of signs) {
    const idx = Math.floor(cfg.frac * track.samples.length) % track.samples.length;
    const s = track.samples[idx];
    const dist = track.halfWidth + 4.0;

    const board = new THREE.Group();
    const p1 = new THREE.Mesh(postGeo, postMat);
    p1.position.set(-3.2, 1.3, 0);
    p1.castShadow = true;
    const p2 = new THREE.Mesh(postGeo, postMat);
    p2.position.set(3.2, 1.3, 0);
    p2.castShadow = true;
    board.add(p1, p2);

    const tex = createBannerTexture(cfg.text);
    const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 });
    const panel = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.1, 0.3), [
      frameMat,
      frameMat,
      frameMat,
      frameMat,
      faceMat,
      faceMat,
    ]);
    panel.position.set(0, 3.8, 0);
    panel.castShadow = true;
    board.add(panel);

    board.position.set(
      s.x + s.rx * cfg.side * dist,
      s.y,
      s.z + s.rz * cfg.side * dist,
    );
    // Face toward oncoming cars
    board.rotation.y = Math.atan2(s.tx, s.tz) + (cfg.side > 0 ? -0.32 : 0.32);
    group.add(board);
  }
}

function createBoostPadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, 0, 128, 256);

  // Glowing cyan/gold speed chevrons
  for (let i = 0; i < 3; i++) {
    const y = 30 + i * 82;
    ctx.fillStyle = i % 2 === 0 ? '#38bdf8' : '#fde047';
    ctx.beginPath();
    ctx.moveTo(64, y);
    ctx.lineTo(116, y + 48);
    ctx.lineTo(94, y + 48);
    ctx.lineTo(64, y + 20);
    ctx.lineTo(34, y + 48);
    ctx.lineTo(12, y + 48);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 122, 250);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addBoostPads(group, track) {
  const textures = [];
  if (!Array.isArray(track.boostPads)) return textures;

  const padGeo = new THREE.PlaneGeometry(5.0, 9.5);
  for (const pad of track.boostPads) {
    const idx = Math.floor(pad.t * track.samples.length) % track.samples.length;
    const s = track.samples[idx];
    const tex = createBoostPadTexture();
    textures.push(tex);

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: '#38bdf8',
      emissiveIntensity: 0.75,
      roughness: 0.25,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const mesh = new THREE.Mesh(padGeo, mat);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = Math.atan2(s.tx, s.tz);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(
      s.x + s.rx * (pad.lateralOffset ?? 0),
      s.y + 0.09,
      s.z + s.rz * (pad.lateralOffset ?? 0),
    );
    group.add(mesh);
  }
  return textures;
}
