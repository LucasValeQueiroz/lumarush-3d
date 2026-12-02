import * as THREE from 'three';

/**
 * Procedural botanical & geological textures for Pixar/Forza-style nature:
 * - Organic tree bark (vertical ridges + mossy base tint)
 * - Alpha-cutout leaf clusters (hundreds of layered leaves letting sunlight through)
 * - Pine needle boughs (jagged evergreen tips)
 * - Granite & mossy boulder texture
 */

export function createBarkTexture(baseHex = '#6e4527', darkHex = '#432713') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Vertical organic bark fissures
  for (let i = 0; i < 160; i++) {
    const x = (i * 37) % 256;
    const y = (i * 71) % 256;
    const w = 2 + (i % 5);
    const h = 28 + (i % 64);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 224, 185, 0.14)' : darkHex;
    ctx.globalAlpha = i % 3 === 0 ? 0.45 : 0.42;
    ctx.fillRect(x, y, w, h);
  }
  ctx.globalAlpha = 1;

  // Subtle green moss gradient near root base
  const mossGrad = ctx.createLinearGradient(0, 210, 0, 256);
  mossGrad.addColorStop(0, 'rgba(65, 130, 55, 0)');
  mossGrad.addColorStop(1, 'rgba(65, 130, 55, 0.45)');
  ctx.fillStyle = mossGrad;
  ctx.fillRect(0, 210, 256, 46);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLeafClusterTexture(palette = ['#1b7a3d', '#2ecc71', '#82e0aa']) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Paint ~130 layered stylized leaves in a lush circular cluster with lacy edges
  for (let i = 0; i < 135; i++) {
    const angle = i * 2.39996; // Golden angle spiral
    const radius = Math.sqrt(i / 135) * 102;
    const cx = 128 + Math.cos(angle) * radius;
    const cy = 128 + Math.sin(angle) * radius;

    const shadeIdx = radius < 45 ? 0 : radius < 82 ? 1 : 2;
    ctx.fillStyle = palette[(shadeIdx + (i % 2 === 0 ? 0 : 1)) % palette.length];

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle + (i % 5) * 0.25);
    ctx.beginPath();
    ctx.ellipse(0, 0, 17 + (i % 7), 9 + (i % 5), 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp leaf highlight vein
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPineBoughTexture(darkHex = '#14532d', midHex = '#166534', lightHex = '#228b49') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Dense evergreen needle clusters with serrated bottom edge (for cone wraps)
  ctx.fillStyle = darkHex;
  ctx.fillRect(0, 0, 256, 175);

  for (let i = 0; i < 240; i++) {
    const x = (i * 29) % 256;
    const y = (i * 47) % 235;
    const len = 18 + (i % 22);
    ctx.strokeStyle = i % 3 === 0 ? lightHex : i % 2 === 0 ? midHex : darkHex;
    ctx.lineWidth = 3 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + ((i % 7) - 3) * 2.5, y + len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRockTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#7b8794';
  ctx.fillRect(0, 0, 256, 256);

  // Mineral speckles & strata cracks
  for (let i = 0; i < 700; i++) {
    const x = (i * 67) % 256;
    const y = (i * 113) % 256;
    const sz = 2 + (i % 6);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(226,232,240,0.22)' : 'rgba(30,41,59,0.25)';
    ctx.fillRect(x, y, sz, sz);
  }

  // Subtle rock crevices
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 2;
  for (let c = 0; c < 12; c++) {
    ctx.beginPath();
    const sx = (c * 43) % 256;
    const sy = (c * 59) % 256;
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 24, sy + 12);
    ctx.lineTo(sx + 42, sy + 4);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
