import * as THREE from 'three';

/**
 * Generates procedural 3D road geometry, red/white racing curbs, colorful
 * guardrails, checkered start line, and the "LumaRush 3D • Lucas & Lumairam" start arch.
 */
export function buildTrackMesh(track) {
  const group = new THREE.Group();
  const samples = track.samples;
  const n = samples.length;

  // 1. Procedural asphalt texture with crisp center dashed line
  const roadTex = createRoadTexture();
  roadTex.repeat.set(1, Math.round(track.totalLength / 10));

  const roadMesh = buildRibbonMesh(samples, -track.halfWidth, track.halfWidth, 0.05, new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.82,
    metalness: 0.05,
  }));
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // 2. Red & white stylized curbs along both sides
  const curbTex = createCurbTexture();
  curbTex.repeat.set(1, Math.round(track.totalLength / 4));
  const curbMat = new THREE.MeshStandardMaterial({
    map: curbTex,
    roughness: 0.7,
  });

  const leftCurb = buildRibbonMesh(samples, -track.halfWidth - 1.2, -track.halfWidth, 0.09, curbMat);
  const rightCurb = buildRibbonMesh(samples, track.halfWidth, track.halfWidth + 1.2, 0.09, curbMat);
  leftCurb.receiveShadow = true;
  rightCurb.receiveShadow = true;
  group.add(leftCurb, rightCurb);

  // 3. Colorful low Pixar-style barriers along track edges
  const leftBarrier = buildBarrierWall(samples, -(track.halfWidth + 1.35), '#38bdf8');
  const rightBarrier = buildBarrierWall(samples, track.halfWidth + 1.35, '#ff6b6b');
  group.add(leftBarrier, rightBarrier);

  // 4. Start / Finish checkered strip & Lucas & Lumairam arch
  const startSample = samples[0];
  const startArch = buildStartArch(track, startSample);
  group.add(startArch);

  return group;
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

function buildBarrierWall(samples, lateralOffset, colorHex) {
  const n = samples.length;
  const height = 0.9;
  const positions = [];
  const indices = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const x = s.x + s.rx * lateralOffset;
    const z = s.z + s.rz * lateralOffset;
    const y0 = s.y;
    const y1 = s.y + height;

    positions.push(x, y0, z, x, y1, z);
    if (i < n) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.45,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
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

  // Top banner with "LumaRush 3D • Lucas & Lumairam"
  const bannerTex = createBannerTexture('LumaRush 3D  ★  LUCAS & LUMAIRAM');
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
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle asphalt grain
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 400; i++) {
    ctx.fillRect((i * 53) % 256, (i * 97) % 256, 2, 2);
  }

  // White edge lines
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(10, 0, 6, 256);
  ctx.fillRect(240, 0, 6, 256);

  // Golden center dashes
  ctx.fillStyle = '#fde047';
  ctx.fillRect(124, 18, 8, 96);
  ctx.fillRect(124, 146, 8, 96);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCurbTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ef4444';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 64, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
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
