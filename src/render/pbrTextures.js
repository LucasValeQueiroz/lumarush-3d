import * as THREE from 'three';

/**
 * Procedural Forza/NFS-inspired PBR texture generators for asphalt:
 * - Tangent-space Normal Map (fine aggregate grain + subtle longitudinal tire grooves)
 * - Roughness Map (polished tire-track sheen contrasting with rougher shoulders)
 */

function hash2D(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function createAsphaltNormalMap(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Build heightfield with asphalt aggregate + longitudinal micro-grooves
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const grain = hash2D(x, y) * 0.72 + hash2D(x >> 1, y >> 1) * 0.28;
      const groove = Math.sin((x / size) * Math.PI * 24) * 0.08;
      heights[y * size + x] = grain + groove;
    }
  }

  const strength = 2.2;
  for (let y = 0; y < size; y++) {
    const yUp = (y - 1 + size) % size;
    const yDn = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xLt = (x - 1 + size) % size;
      const xRt = (x + 1) % size;

      const dX = (heights[y * size + xRt] - heights[y * size + xLt]) * strength;
      const dY = (heights[yDn * size + x] - heights[yUp * size + x]) * strength;
      const nx = -dX;
      const ny = -dY;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createAsphaltRoughnessMap(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Base medium-high roughness
  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, size, size);

  // Subtle polished tire wear lanes across the 3 lanes (darker = glossier specular sheen!)
  const laneCenters = [size / 6, size / 2, (size * 5) / 6];
  for (const cx of laneCenters) {
    for (const trackOff of [-size * 0.055, size * 0.055]) {
      const grad = ctx.createLinearGradient(cx + trackOff - 10, 0, cx + trackOff + 10, 0);
      grad.addColorStop(0, 'rgba(130,130,130,0)');
      grad.addColorStop(0.5, 'rgba(105,105,105,0.55)');
      grad.addColorStop(1, 'rgba(130,130,130,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx + trackOff - 10, 0, 20, size);
    }
  }

  // Fine mineral sparkle variation
  for (let i = 0; i < 900; i++) {
    const x = (i * 97) % size;
    const y = (i * 53) % size;
    const v = 155 + (i % 75);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
