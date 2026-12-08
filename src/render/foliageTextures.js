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

export function createLeafClusterTexture(palette = ['#1b5e30', '#2d7a3e', '#58a84a']) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Organic jittered botanical leaf sprays (zero artificial spiral swirl!)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Soft shadowed inner foliage volume so canopies look dense & natural
  const coreGrad = ctx.createRadialGradient(128, 132, 12, 128, 128, 92);
  coreGrad.addColorStop(0, palette[0]);
  coreGrad.addColorStop(0.7, palette[1]);
  coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(128, 128, 92, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  for (let i = 0; i < 210; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.pow(rand(), 0.58) * 102;
    const cx = 128 + Math.cos(a) * r + (rand() - 0.5) * 14;
    const cy = 128 + Math.sin(a) * r + (rand() - 0.5) * 14;

    // Darker shadowed leaves near bottom/center, brighter sunlit leaves near upper crown
    const shadeIdx = cy > 155 ? 0 : r < 52 ? 1 : rand() > 0.35 ? 2 : 1;
    ctx.fillStyle = palette[shadeIdx % palette.length];

    const leafLen = 10 + rand() * 10;
    const leafWid = 5 + rand() * 4.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rand() * Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(-leafLen, 0);
    ctx.quadraticCurveTo(0, -leafWid, leafLen, 0);
    ctx.quadraticCurveTo(0, leafWid, -leafLen, 0);
    ctx.fill();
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
