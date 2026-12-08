import * as THREE from 'three';
import {
  createBarkTexture,
  createLeafClusterTexture,
  createPineBoughTexture,
  createRockTexture,
} from './foliageTextures.js';
import { buildEzTreeForest } from './ezTreeFlora.js';

/**
 * Rich Pixar / Forza Horizon-inspired procedural world art for Sunny Valley:
 * - Sculpted multi-octave alpine mountain range with vertex-colored rock & organic snowlines
 * - Layered Pixar broadleaf oaks (with sun-kissed highlights), alpine pines, and flowering Ipê/Sakura trees
 * - Reflective turquoise valley lake, festive LUMAIRAM race grandstands, spinning windmill, and soaring birds
 * Every prop is mathematically checked against all track samples to guarantee zero road invasion.
 */

export const GROUND_Y = -0.35;

export function isNearTrack(track, x, z, minDist) {
  const minDistSq = minDist * minDist;
  for (let k = 0; k < track.samples.length; k++) {
    const o = track.samples[k];
    const dx = x - o.x;
    const dz = z - o.z;
    if (dx * dx + dz * dz < minDistSq) return true;
  }
  return false;
}

/**
 * Deterministic 2D value noise, FBM, and Ridged Multifractal terrain generators
 * (the same mathematical foundation used in World Machine / Forza Horizon alpine ranges).
 */
function hash2D(ix, iz) {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2D(x, z, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise2D(x * freq, z * freq);
    norm += amp;
    freq *= 2.04;
    amp *= 0.5;
  }
  return sum / norm;
}

/**
 * Ridged multifractal noise: sharp glacial ridgelines, rugged granite crags, and alpine saddles.
 */
function ridgedMultifractal2D(x, z, octaves = 5) {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  let weight = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    let n = 1 - Math.abs(valueNoise2D(x * freq, z * freq) * 2 - 1);
    n = n * n * weight;
    weight = Math.max(0.25, Math.min(1, n * 1.65));
    sum += n * amp;
    norm += amp;
    freq *= 2.12;
    amp *= 0.48;
  }
  return sum / norm;
}

/**
 * Procedural 512x512 Alpine Granite & Stratified Rock Normal Map so sunlight
 * carves crisp rocky crevices and cliff faces across the mountain range.
 */
function createAlpineRockNormalMap() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Build heightfield with rocky strata + jagged granite grain
  const hField = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * 8;
      const v = (y / size) * 8;
      const strata = Math.sin(v * 5.2 + fbm2D(u, v, 3) * 3.5) * 0.35;
      const crag = ridgedMultifractal2D(u * 1.6, v * 1.6, 4) * 0.65;
      hField[y * size + x] = strata + crag;
    }
  }

  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      const dx = (hField[y * size + xp] - hField[y * size + xm]) * strength;
      const dy = (hField[yp * size + x] - hField[ym * size + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const idx = (y * size + x) * 4;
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
  tex.repeat.set(36, 12);
  return tex;
}

/**
 * Procedural 512x512 neutral-luminance Alpine Rock & Cliff Detail Albedo Map
 * (multiplied cleanly with slope-aware vertex colors to add crisp granite strata
 * and rocky grain without washing out snow or forest tones).
 */
function createAlpineDetailTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * 10;
      const v = (y / size) * 10;
      const strata = Math.sin(v * 5.8 + fbm2D(u, v, 3) * 3.8) * 0.5 + 0.5;
      const grain = ridgedMultifractal2D(u * 1.9, v * 1.9, 4);
      // Keep luminance centered around ~0.88 so vertex colors stay vibrant & rich
      const lum = Math.round((0.72 + strata * 0.14 + grain * 0.14) * 255);
      const idx = (y * size + x) * 4;
      data[idx] = Math.min(255, lum);
      data[idx + 1] = Math.min(255, lum);
      data[idx + 2] = Math.min(255, Math.round(lum * 1.02));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 12);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a continuous 360° Ridged-Multifractal Alpine Mountain Range & Rolling
 * Foothills surrounding Sunny Valley (single draw call, slope-aware realistic
 * snow/granite/forest coloring + rock strata detail & normal maps).
 */
export function addAlpineRangeAndHills(scene, track) {
  const centerX = 112;
  const centerZ = 18;

  // High-resolution continuous 360° dual-zone Swiss Alps range (single draw call):
  // - Closer alpine ridge (v = 0.04..0.44): rich ridged crags, lush foothills vegetation
  //   climbing into moss/scree -> stratified granite -> organic snow-dusted peaks
  // - Distant towering massif (v = 0.38..1.0): grand glacial summits with progressive
  //   aerial perspective & detail falloff for cinematic horizon depth.
  const segTheta = 288;
  const segRad = 60;
  const rInner = 205;
  const rOuter = 645;

  const vertCount = (segRad + 1) * (segTheta + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const radFrac = new Float32Array(vertCount);
  const indices = [];

  for (let ir = 0; ir <= segRad; ir++) {
    const v = ir / segRad; // 0 = valley floor edge, 1 = outer horizon skirt
    const radius = rInner + v * (rOuter - rInner);

    const innerRamp = Math.min(1, v / 0.09);
    const outerFade = v > 0.88 ? Math.max(0, 1 - (v - 0.88) / 0.12) : 1;

    // Closer sculptural alpine ridge (peaks 65-95m with full vegetation -> rock -> snow transition!)
    const nearRidgeEnv =
      v < 0.52 ? Math.pow(Math.sin(Math.min(1, v / 0.52) * Math.PI), 1.15) * 96 : 0;
    // Distant towering Swiss Alps massif behind the closer ridge (170-210m glacial peaks)
    const farAlpineEnv =
      v > 0.32
        ? Math.pow(Math.sin(Math.min(1, (v - 0.32) / 0.66) * Math.PI), 1.06) * 204
        : 0;
    // Progressive detail attenuation with distance: sharp crags up close, softer silhouettes far away
    const nearDetailWeight = Math.max(0.18, 1 - Math.max(0, (v - 0.22) / 0.62));

    for (let it = 0; it <= segTheta; it++) {
      const u = it / segTheta;
      const theta = u * Math.PI * 2;
      const wx = centerX + Math.cos(theta) * radius;
      const wz = centerZ + Math.sin(theta) * radius;

      // Strong domain-warping creates sweeping alpine couloirs, saddles & natural ridges
      const warpX = fbm2D(wx * 0.0044 + 2.7, wz * 0.0044 - 1.9, 3) * 64;
      const warpZ = fbm2D(wx * 0.0044 - 3.8, wz * 0.0044 + 2.4, 3) * 64;
      const sx = (wx + warpX) * 0.0058;
      const sz = (wz + warpZ) * 0.0058;

      // Shared ridged-multifractal alpine crag logic for BOTH near and distant peaks
      const ridgePrimary = ridgedMultifractal2D(sx, sz, 5);
      const ridgeSecondary = ridgedMultifractal2D(sx * 1.95 + 7.2, sz * 1.95 - 4.1, 4);
      // High-frequency cliff/gully crags concentrated on the closer mountains, fading with distance
      const microCrag = ridgedMultifractal2D(sx * 3.6 - 2.3, sz * 3.6 + 5.7, 3) * 0.16 * nearDetailWeight;

      const nearMask = 0.42 + 0.58 * fbm2D(wx * 0.0062 - 4.1, wz * 0.0062 + 3.3, 3);
      const farMask = 0.48 + 0.52 * fbm2D(wx * 0.0029 + 9.4, wz * 0.0029 - 5.3, 3);

      const nearRidge = Math.min(0.95, Math.pow(ridgePrimary, 1.12) * 0.72 + ridgeSecondary * 0.32 + microCrag);
      const farRidge = Math.min(0.92, Math.pow(ridgePrimary, 1.18) * 0.8 + ridgeSecondary * 0.25 + microCrag * 0.4);

      const nearH = nearRidge * nearRidgeEnv * nearMask;
      const farH = farRidge * farAlpineEnv * farMask;
      let y = GROUND_Y + Math.max(nearH, farH * 0.94 + nearH * 0.25) * innerRamp * outerFade;

      if (v < 0.2 && isNearTrack(track, wx, wz, track.halfWidth + 28)) {
        y = GROUND_Y;
      }

      const idx = ir * (segTheta + 1) + it;
      positions[idx * 3] = wx;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = wz;
      uvs[idx * 2] = u * 34;
      uvs[idx * 2 + 1] = v * 14;
      radFrac[idx] = v;
    }
  }

  // Upward-facing winding (+Y normal verified: dTheta x dR)
  for (let ir = 0; ir < segRad; ir++) {
    for (let it = 0; it < segTheta; it++) {
      const a = ir * (segTheta + 1) + it;
      const b = a + 1;
      const c = (ir + 1) * (segTheta + 1) + it + 1;
      const d = (ir + 1) * (segTheta + 1) + it;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Multi-biome slope + elevation + distance-falloff shading:
  // 1) Valley meadow -> lush sub-alpine conifer forest -> olive alpine tundra moss
  // 2) Organic vegetation-to-rock scree transition -> rugged stratified alpine granite
  // 3) Slope-aware jagged snowline -> sunlit glacial snow summits (steep cliffs stay dark rock!)
  // 4) Progressive aerial-perspective blue haze on distant peaks so near peaks stay razor-crisp
  const normals = geo.attributes.normal;
  const colors = new Float32Array(vertCount * 3);

  const cMeadow = new THREE.Color('#4ca83e');
  const cForestDeep = new THREE.Color('#23542c');
  const cForestSun = new THREE.Color('#376f34');
  const cAlpineMoss = new THREE.Color('#536a3c');
  const cScree = new THREE.Color('#616960');
  const cGraniteDark = new THREE.Color('#394452');
  const cGraniteMid = new THREE.Color('#5b6776');
  const cGraniteWarm = new THREE.Color('#77818e');
  const cSnowShade = new THREE.Color('#c7d6e8');
  const cSnowLit = new THREE.Color('#eef5fc');
  const cFarHaze = new THREE.Color('#9db7d5');
  const tmp = new THREE.Color();
  const scratch = new THREE.Color();

  for (let i = 0; i < vertCount; i++) {
    const wx = positions[i * 3];
    const wy = positions[i * 3 + 1];
    const wz = positions[i * 3 + 2];
    const v = radFrac[i];
    const ny = Math.max(0, Math.min(1, normals.getY(i))); // 1 = flat, 0 = vertical cliff

    const nMacro = fbm2D(wx * 0.014, wz * 0.014, 3);
    const nFine = fbm2D(wx * 0.042 + 11.3, wz * 0.042 - 7.1, 3);
    const elev = Math.max(0, wy - GROUND_Y);

    // Organic treeline elevation varies naturally with noise & gentle slopes
    const treeLine = 26 + (nMacro - 0.5) * 14 + (ny - 0.65) * 12;
    const mossLine = treeLine + 16 + (nFine - 0.5) * 8;

    if (elev < 10) {
      // Valley floor meadow seamlessly climbing into lush alpine forest
      tmp.copy(cMeadow).lerp(cForestSun, Math.min(1, elev / 10) * 0.78);
    } else if (elev < treeLine) {
      // Rich forested mountain foothills with sunlit & shadowed conifer patches
      const t = (elev - 10) / Math.max(4, treeLine - 10);
      scratch.copy(cForestDeep).lerp(cForestSun, nFine * 0.85);
      tmp.copy(cForestSun).lerp(scratch, Math.min(1, t * 0.85 + 0.15));
    } else if (elev < mossLine) {
      // Natural vegetation -> alpine moss -> rocky scree transition zone!
      const t = (elev - treeLine) / Math.max(4, mossLine - treeLine);
      if (t < 0.5) {
        tmp.copy(cForestDeep).lerp(cAlpineMoss, t * 2);
      } else {
        tmp.copy(cAlpineMoss).lerp(cScree, (t - 0.5) * 2);
      }
    } else {
      // Craggy alpine granite strata
      const rockT = Math.min(1, (elev - mossLine) / 55);
      tmp.copy(cGraniteDark).lerp(cGraniteMid, Math.min(1, rockT * 0.7 + nMacro * 0.4));
      if (nFine > 0.52) {
        tmp.lerp(cGraniteWarm, (nFine - 0.52) * 0.9);
      }
    }

    // Steep cliff exposure: bare dark granite ribs break right through forest & scree on steep faces!
    const cliffFactor = Math.max(0, Math.min(1, (0.83 - ny) / 0.25));
    if (cliffFactor > 0 && elev > 6) {
      scratch.copy(cGraniteDark).lerp(cGraniteWarm, nFine * 0.55);
      tmp.lerp(scratch, cliffFactor * 0.88);
    }

    // Organic jagged snowline: closer peaks get snow caps around 52m+, distant giants around 72m+
    const isCloser = Math.max(0, 1 - Math.max(0, (v - 0.18) / 0.34));
    const baseSnowElev = 72 - isCloser * 22;
    const snowThreshold = baseSnowElev + (nMacro - 0.5) * 18 + (nFine - 0.5) * 9;
    if (elev > snowThreshold) {
      const elevSnow = Math.min(1, (elev - snowThreshold) / 20);
      // Snow clings to ridges, saddles & benches; slides off vertical cliff ribs!
      const slopeAllowance = Math.max(0, Math.min(1, (ny - 0.52) / 0.28));
      const snowMix = elevSnow * (0.18 + 0.82 * slopeAllowance);
      scratch.copy(cSnowShade).lerp(cSnowLit, Math.min(1, elevSnow * 0.65 + ny * 0.35));
      tmp.lerp(scratch, snowMix);
    }

    // Progressive atmospheric aerial perspective: distant mountains gently soften into alpine blue haze
    const hazeFactor = Math.max(0, Math.min(0.46, ((v - 0.42) / 0.58) * 0.46));
    if (hazeFactor > 0) {
      tmp.lerp(cFarHaze, hazeFactor);
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const rockDetailMap = createAlpineDetailTexture();
  const rockNormalMap = createAlpineRockNormalMap();
  const mountainMat = new THREE.MeshStandardMaterial({
    map: rockDetailMap,
    vertexColors: true,
    normalMap: rockNormalMap,
    normalScale: new THREE.Vector2(1.75, 1.75),
    roughness: 0.93,
    metalness: 0.03,
  });

  const alpineRing = new THREE.Mesh(geo, mountainMat);
  alpineRing.receiveShadow = true;
  scene.add(alpineRing);
}

function createSculptedRockGeometry(seed) {
  const geo = new THREE.IcosahedronGeometry(1.0, 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const cBase = new THREE.Color('#475569');
  const cStone = new THREE.Color('#7b8794');
  const cMoss = new THREE.Color('#4ea83b');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const n1 = Math.sin(x * 3.1 + seed) * Math.cos(z * 2.7 - seed) * 0.22;
    const n2 = Math.sin(y * 4.3 + x * 2.1 + seed * 1.4) * 0.12;
    const disp = 1 + n1 + n2;
    x *= disp;
    y *= disp * 0.72;
    z *= disp;
    pos.setXYZ(i, x, y, z);

    // Mossy green cap on top faces, darker wet stone at base
    if (y > 0.25) {
      tmp.copy(cStone).lerp(cMoss, Math.min(1, (y - 0.25) * 1.8));
    } else if (y < -0.15) {
      tmp.copy(cStone).lerp(cBase, Math.min(1, (-0.15 - y) * 1.6));
    } else {
      tmp.copy(cStone);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a lush AAA volumetric foliage canopy using the Spherical-Normal Leaf Cloud
 * technique (used in Zelda BotW / Ghibli / Forza): an inner shaded core surrounded
 * by 18 outward-oriented lacy alpha-cutout leaf puffs with spherical normals so the
 * canopy shades smoothly as one rich, sunlit organic volume (no harsh X-card seams!).
 */
function createVolumetricCanopyGeometry(radius = 2.4, puffCount = 18) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const cardSize = radius * 1.18;
  const half = cardSize * 0.5;
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3();
  const localUp = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const center = new THREE.Vector3();

  let vOff = 0;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < puffCount; i++) {
    // Fibonacci sphere distribution around canopy shell
    const y = 1 - (i / (puffCount - 1)) * 1.68; // fuller top, slightly tucked bottom
    const rAtY = Math.sqrt(Math.max(0.05, 1 - y * y));
    const theta = goldenAngle * i;

    const shellR = radius * (0.68 + (i % 3) * 0.14);
    dir.set(Math.cos(theta) * rAtY, y * 0.82, Math.sin(theta) * rAtY).normalize();
    center.copy(dir).multiplyScalar(shellR);

    // Tangent basis facing outward from canopy center
    if (Math.abs(dir.y) > 0.92) {
      right.set(1, 0, 0);
    } else {
      right.crossVectors(up, dir).normalize();
    }
    localUp.crossVectors(dir, right).normalize();

    // Slight random in-plane card roll so every puff breaks silhouette organically
    const roll = i * 1.37;
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const rx = right.x * cr + localUp.x * sr;
    const ry = right.y * cr + localUp.y * sr;
    const rz = right.z * cr + localUp.z * sr;
    const ux = -right.x * sr + localUp.x * cr;
    const uy = -right.y * sr + localUp.y * cr;
    const uz = -right.z * sr + localUp.z * cr;

    const corners = [
      [-half, -half, 0, 0],
      [half, -half, 1, 0],
      [half, half, 1, 1],
      [-half, half, 0, 1],
    ];

    // Spherical normal blended slightly upward for warm sunlit crown shading
    const nx = dir.x * 0.82;
    const ny = Math.min(1, dir.y * 0.72 + 0.38);
    const nz = dir.z * 0.82;
    const nLen = Math.hypot(nx, ny, nz) || 1;

    for (const [cx, cy, u, v] of corners) {
      positions.push(
        center.x + rx * cx + ux * cy,
        center.y + ry * cx + uy * cy,
        center.z + rz * cx + uz * cy,
      );
      normals.push(nx / nLen, ny / nLen, nz / nLen);
      uvs.push(u, v);
    }

    indices.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
    vOff += 4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds an organic curved tree trunk with flared root buttresses using CatmullRomCurve3 + TubeGeometry.
 */
function createCurvedTrunkGeometry(bendX = 0.35, bendZ = 0.2, height = 4.6) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(bendX * 0.35, height * 0.35, bendZ * 0.35),
    new THREE.Vector3(bendX, height * 0.72, bendZ),
    new THREE.Vector3(bendX * 0.65, height, bendZ * 0.8),
  ]);
  const geo = new THREE.TubeGeometry(curve, 10, 0.44, 10, false);
  // Taper trunk smoothly from flared roots at y=0 to slimmer upper trunk
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const hNorm = Math.max(0, Math.min(1, y / height));
    const pt = curve.getPoint(hNorm);
    const flare = hNorm < 0.2 ? 1.55 - hNorm * 2.75 : 1.0 - hNorm * 0.52;
    pos.setX(i, pt.x + (pos.getX(i) - pt.x) * flare);
    pos.setZ(i, pt.z + (pos.getZ(i) - pt.z) * flare);
  }
  geo.computeVertexNormals();
  return geo;
}

function createLeafBillboardCluster(leafMat, scale = 1.0) {
  const geo = createVolumetricCanopyGeometry(1.5 * scale, 10);
  const mesh = new THREE.Mesh(geo, leafMat);
  mesh.castShadow = true;
  return mesh;
}

export function addPixarVegetation(scene, detailGroup, track) {
  // Rich procedural botanical & rock textures
  const oakBarkTex = createBarkTexture('#784c2a', '#4a2b14');
  const pineBarkTex = createBarkTexture('#5b3820', '#382010');
  const rockTex = createRockTexture();

  const trunkMat = new THREE.MeshStandardMaterial({ map: oakBarkTex, roughness: 0.92 });
  const pineTrunkMat = new THREE.MeshStandardMaterial({ map: pineBarkTex, roughness: 0.94 });
  const rockMat = new THREE.MeshStandardMaterial({
    map: rockTex,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.04,
  });

  // Alpha-cutout lacy leaf cluster materials (Oak, Golden Ipê, Coral Sakura, Bush)
  const oakLeafMats = [
    createLeafClusterTexture(['#186a3b', '#27ae60', '#82e0aa']),
    createLeafClusterTexture(['#145a32', '#229954', '#a3e635']),
    createLeafClusterTexture(['#1e8449', '#2ecc71', '#bef264']),
  ].map(
    (tex) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        roughness: 0.78,
      }),
  );

  const blossomLeafMats = [
    createLeafClusterTexture(['#b45309', '#facc15', '#fef08a']), // Golden Ipê Amarelo
    createLeafClusterTexture(['#be123c', '#fb7185', '#fecdd3']), // Coral Sakura
  ].map(
    (tex) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        roughness: 0.72,
      }),
  );

  const pineBoughMats = [
    createPineBoughTexture('#114726', '#166534', '#228b49'),
    createPineBoughTexture('#0f3d2e', '#115e59', '#1d8348'),
  ].map(
    (tex) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.38,
        side: THREE.DoubleSide,
        roughness: 0.82,
      }),
  );

  const bushLeafMat = new THREE.MeshStandardMaterial({
    map: createLeafClusterTexture(['#196f3d', '#27ae60', '#58d68d']),
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.8,
  });

  const fernMat = new THREE.MeshStandardMaterial({
    color: '#2ecc71',
    roughness: 0.72,
    side: THREE.DoubleSide,
  });

  const flowerMats = ['#facc15', '#fb7185', '#ffffff', '#fb923c', '#c084fc'].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 }),
  );

  const curvedTrunkGeos = [
    createCurvedTrunkGeometry(0.32, 0.18, 4.6),
    createCurvedTrunkGeometry(-0.28, 0.25, 4.8),
    createCurvedTrunkGeometry(0.22, -0.3, 4.4),
  ];
  const pineTrunkGeo = new THREE.CylinderGeometry(0.18, 0.62, 7.6, 10);
  const branchGeo = new THREE.CylinderGeometry(0.11, 0.24, 2.4, 8);
  const pineBoughGeo = new THREE.ConeGeometry(2.6, 2.8, 14, 1, true);
  const volumetricCrownGeo = createVolumetricCanopyGeometry(2.65, 22);
  const volumetricSubCrownGeo = createVolumetricCanopyGeometry(1.9, 14);
  const coreShadowGeo = new THREE.SphereGeometry(1.65, 12, 10);
  const bushVolGeo = createVolumetricCanopyGeometry(1.2, 10);
  const flowerGeo = new THREE.SphereGeometry(0.22, 8, 8);
  const rockGeos = [1.1, 2.9, 4.7].map((s) => createSculptedRockGeometry(s));
  const fernBladeGeo = new THREE.PlaneGeometry(0.42, 1.45);
  fernBladeGeo.translate(0, 0.72, 0);

  const coreMats = {
    oak: new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.9 }),
    ipe: new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.85 }),
    sakura: new THREE.MeshStandardMaterial({ color: '#be123c', roughness: 0.85 }),
  };

  // 1. Rich AAA volumetric forest (instant procedural fallback -> upgraded seamlessly to @dgreenheck/ez-tree!)
  const proceduralTreesGroup = new THREE.Group();
  scene.add(proceduralTreesGroup);
  const ezPlacements = [];

  const treeStep = 6;
  for (let i = 0; i < track.samples.length; i += treeStep) {
    const s = track.samples[i];
    for (const side of [-1, 1]) {
      const hash = (i * 19 + (side > 0 ? 11 : 5)) % 23;
      const dist = track.halfWidth + 9.0 + hash * 1.4;
      const tx = s.x + s.rx * side * dist;
      const tz = s.z + s.rz * side * dist;

      if (isNearTrack(track, tx, tz, track.halfWidth + 7.5)) continue;

      const tree = new THREE.Group();
      const speciesRoll = (i + (side > 0 ? 2 : 0)) % 9;
      const scale = 0.92 + (hash % 6) * 0.14;
      const rotY = hash * 0.65;
      let ezSpecies = 'oak';

      if (speciesRoll === 0 || speciesRoll === 3 || speciesRoll === 6) {
        ezSpecies = 'pine';
        // 7-tier dense Alpine Pine with staggered jagged evergreen boughs
        const trunk = new THREE.Mesh(pineTrunkGeo, pineTrunkMat);
        trunk.position.y = 3.8;
        trunk.castShadow = true;
        tree.add(trunk);

        const pMat = pineBoughMats[hash % pineBoughMats.length];
        for (let tier = 0; tier < 7; tier++) {
          const cone = new THREE.Mesh(pineBoughGeo, pMat);
          const sTier = 1.24 - tier * 0.145;
          cone.scale.set(sTier, sTier * 0.84, sTier);
          cone.position.y = 2.1 + tier * 1.18;
          cone.rotation.y = tier * 0.95;
          cone.castShadow = true;
          tree.add(cone);
        }
      } else {
        // Volumetric AAA Oak, Ash, or Blossom Tree (Ipê Amarelo / Coral Sakura)
        const isBlossom = speciesRoll === 8;
        const blossomIdx = hash % blossomLeafMats.length;
        ezSpecies = isBlossom
          ? (blossomIdx === 0 ? 'ipe' : 'sakura')
          : speciesRoll % 2 === 1
            ? 'ash'
            : 'oak';
        const leafMat = isBlossom
          ? blossomLeafMats[blossomIdx]
          : oakLeafMats[hash % oakLeafMats.length];
        const innerCoreMat = isBlossom
          ? (blossomIdx === 0 ? coreMats.ipe : coreMats.sakura)
          : coreMats.oak;

        const trunk = new THREE.Mesh(curvedTrunkGeos[hash % curvedTrunkGeos.length], trunkMat);
        trunk.castShadow = true;
        tree.add(trunk);

        // 3 diverging bark branches reaching into the canopy
        const branchSpecs = [
          [0.75, 3.6, 0.25, 0, 0, -0.58],
          [-0.72, 3.4, -0.28, -0.25, 0, 0.54],
          [0.15, 3.8, -0.68, -0.52, 0.2, 0.12],
        ];
        for (const [bx, by, bz, rx, ry, rz] of branchSpecs) {
          const br = new THREE.Mesh(branchGeo, trunkMat);
          br.position.set(bx, by, bz);
          br.rotation.set(rx, ry, rz);
          tree.add(br);
        }

        // Inner shaded core gives lush foliage depth + main & secondary spherical-normal leaf clouds
        const core = new THREE.Mesh(coreShadowGeo, innerCoreMat);
        core.position.set(0.15, 5.1, 0.1);
        tree.add(core);

        const mainCloud = new THREE.Mesh(volumetricCrownGeo, leafMat);
        mainCloud.position.set(0.15, 5.2, 0.1);
        mainCloud.castShadow = true;
        tree.add(mainCloud);

        const sub1 = new THREE.Mesh(volumetricSubCrownGeo, leafMat);
        sub1.position.set(-1.55, 4.45, 0.55);
        sub1.rotation.y = 1.2;
        sub1.castShadow = true;
        tree.add(sub1);

        const sub2 = new THREE.Mesh(volumetricSubCrownGeo, leafMat);
        sub2.position.set(1.6, 4.7, -0.5);
        sub2.rotation.y = 2.6;
        sub2.castShadow = true;
        tree.add(sub2);
      }

      // Always plant firmly in the meadow ground (never float beside elevated track hills!)
      tree.position.set(tx, GROUND_Y - 0.12, tz);
      tree.scale.setScalar(scale);
      tree.rotation.y = rotY;
      proceduralTreesGroup.add(tree);

      ezPlacements.push({
        x: tx,
        y: GROUND_Y - 0.08,
        z: tz,
        scale,
        rotY,
        species: ezSpecies,
      });

      // Add a lush second & third deep-forest woodland layer behind the roadside trees
      // (zero extra draw calls thanks to GPU InstancedMesh!)
      const deepDist1 = dist + 14 + (hash % 7) * 3.2;
      const dx1 = s.x + s.rx * side * deepDist1 + s.tx * ((hash % 5) - 2) * 3.5;
      const dz1 = s.z + s.rz * side * deepDist1 + s.tz * ((hash % 5) - 2) * 3.5;
      if (!isNearTrack(track, dx1, dz1, track.halfWidth + 14)) {
        ezPlacements.push({
          x: dx1,
          y: GROUND_Y - 0.1,
          z: dz1,
          scale: scale * (1.06 + (hash % 4) * 0.1),
          rotY: rotY + 2.1,
          species: hash % 3 === 0 ? 'pine' : hash % 3 === 1 ? 'oak' : 'ash',
        });
      }

      if (i % 12 === 0) {
        const deepDist2 = dist + 34 + (hash % 9) * 4.0;
        const dx2 = s.x + s.rx * side * deepDist2;
        const dz2 = s.z + s.rz * side * deepDist2;
        if (!isNearTrack(track, dx2, dz2, track.halfWidth + 22)) {
          ezPlacements.push({
            x: dx2,
            y: GROUND_Y - 0.1,
            z: dz2,
            scale: 1.15 + (hash % 5) * 0.12,
            rotY: rotY + 4.0,
            species: hash % 2 === 0 ? 'pine' : 'oak',
          });
        }
      }
    }
  }

  // Upgrade the entire multi-species forest to GPU-instanced @dgreenheck/ez-tree (MIT)
  if (typeof window !== 'undefined' && ezPlacements.length > 0) {
    buildEzTreeForest(ezPlacements)
      .then((ezForestGroup) => {
        scene.add(ezForestGroup);
        proceduralTreesGroup.visible = false;
      })
      .catch(() => {
        // Keep procedural fallback forest cleanly if offline
      });
  }

  // 2. Roadside mossy boulder outcrops, leafy bushes & lush ferns (grounded on meadow)
  const bushStep = 5;
  for (let i = 2; i < track.samples.length; i += bushStep) {
    const s = track.samples[i];
    const side = i % 2 === 0 ? 1 : -1;
    const dist = track.halfWidth + 5.2 + (i % 3) * 1.5;
    const bx = s.x + s.rx * side * dist;
    const bz = s.z + s.rz * side * dist;

    if (isNearTrack(track, bx, bz, track.halfWidth + 4.8)) continue;

    if (i % 4 === 0) {
      // Sculpted mossy boulder outcrop + fern fronds tucked beside the rocks!
      const outcrop = new THREE.Group();
      const r1 = new THREE.Mesh(rockGeos[i % rockGeos.length], rockMat);
      r1.scale.set(1.35, 0.82, 1.1);
      r1.castShadow = true;
      r1.receiveShadow = true;
      const r2 = new THREE.Mesh(rockGeos[(i + 1) % rockGeos.length], rockMat);
      r2.scale.set(0.82, 0.62, 0.78);
      r2.position.set(1.05, -0.14, 0.45);
      r2.castShadow = true;
      outcrop.add(r1, r2);

      // Fern frond rosette beside boulder
      for (let f = 0; f < 6; f++) {
        const frond = new THREE.Mesh(fernBladeGeo, fernMat);
        frond.position.set(-0.9, -0.25, 0.55);
        frond.rotation.order = 'YXZ';
        frond.rotation.y = (f / 6) * Math.PI * 2;
        frond.rotation.x = 0.85;
        outcrop.add(frond);
      }

      outcrop.position.set(bx, GROUND_Y + 0.25, bz);
      outcrop.rotation.y = i * 0.7;
      detailGroup.add(outcrop);
    } else {
      // Volumetric leafy roadside bush with flower clusters
      const bush = new THREE.Group();
      const cl1 = new THREE.Mesh(bushVolGeo, bushLeafMat);
      cl1.position.y = 0.85;
      cl1.castShadow = true;
      const cl2 = new THREE.Mesh(bushVolGeo, bushLeafMat);
      cl2.scale.setScalar(0.72);
      cl2.position.set(0.85, 0.62, 0.3);
      bush.add(cl1, cl2);

      const fMat = flowerMats[i % flowerMats.length];
      for (const [fx, fy, fz] of [
        [-0.4, 1.05, 0.45],
        [0.35, 1.18, -0.35],
        [0.85, 0.85, 0.35],
      ]) {
        const flower = new THREE.Mesh(flowerGeo, fMat);
        flower.position.set(fx, fy, fz);
        bush.add(flower);
      }

      bush.position.set(bx, GROUND_Y - 0.05, bz);
      detailGroup.add(bush);
    }
  }
}

export function addValleyLandmarks(scene, detailGroup, track) {
  const animated = { windmillBlades: null, birds: [] };

  // 1. Reflective Turquoise Valley Lake in the central meadow (verified clear of track)
  const lakeCenter = { x: 96, z: 32 };
  if (!isNearTrack(track, lakeCenter.x, lakeCenter.z, track.halfWidth + 28)) {
    const lakeGroup = new THREE.Group();

    const shore = new THREE.Mesh(
      new THREE.CylinderGeometry(36, 39, 0.25, 32),
      new THREE.MeshStandardMaterial({ color: '#e9d5a1', roughness: 0.92 }),
    );
    shore.scale.set(1.35, 1, 0.82);
    shore.position.y = -0.3;

    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(33, 33, 0.28, 32),
      new THREE.MeshPhysicalMaterial({
        color: '#0ea5e9',
        roughness: 0.08,
        metalness: 0.15,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        transparent: true,
        opacity: 0.92,
      }),
    );
    water.scale.set(1.35, 1, 0.82);
    water.position.y = -0.24;

    lakeGroup.add(shore, water);
    lakeGroup.position.set(lakeCenter.x, 0, lakeCenter.z);
    scene.add(lakeGroup);
  }

  // 2. Festive LUMAIRAM Race Grandstands near Start/Finish straight
  const startS = track.samples[4];
  const standDist = track.halfWidth + 11.5;
  const sx = startS.x - startS.rx * standDist;
  const sz = startS.z - startS.rz * standDist;
  if (!isNearTrack(track, sx, sz, track.halfWidth + 7.0)) {
    const stand = new THREE.Group();
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.7 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.4 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.35 });

    for (let row = 0; row < 4; row++) {
      const tier = new THREE.Mesh(new THREE.BoxGeometry(22, 0.9, 2.2), concreteMat);
      tier.position.set(0, 0.5 + row * 0.9, -row * 1.6);
      tier.castShadow = true;
      tier.receiveShadow = true;
      stand.add(tier);
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(23, 0.45, 7.6), roofMat);
    roof.position.set(0, 7.2, -2.5);
    roof.rotation.x = 0.12;
    roof.castShadow = true;
    stand.add(roof);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(23.2, 0.45, 0.4), trimMat);
    trim.position.set(0, 6.9, 1.25);
    stand.add(trim);

    const poleGeo = new THREE.CylinderGeometry(0.18, 0.22, 7.2, 8);
    for (const px of [-10, 0, 10]) {
      const pole = new THREE.Mesh(poleGeo, concreteMat);
      pole.position.set(px, 3.6, -5.6);
      stand.add(pole);
    }

    // Cheerful colorful festival crowd dots
    const crowdColors = ['#ff5c77', '#38bdf8', '#fde047', '#4ade80', '#c084fc'];
    const headGeo = new THREE.SphereGeometry(0.35, 8, 8);
    for (let c = 0; c < 28; c++) {
      const row = c % 4;
      const col = (c * 2.3) % 19 - 9.5;
      const fan = new THREE.Mesh(
        headGeo,
        new THREE.MeshStandardMaterial({ color: crowdColors[c % crowdColors.length], roughness: 0.5 }),
      );
      fan.position.set(col, 1.25 + row * 0.9, -row * 1.6);
      stand.add(fan);
    }

    stand.position.set(sx, startS.y - 0.2, sz);
    stand.rotation.y = Math.atan2(startS.tx, startS.tz) - Math.PI / 2;
    detailGroup.add(stand);
  }

  // 3. Charming Pixar Windmill spinning on a scenic hillside
  const millPos = { x: -46, z: 128 };
  if (!isNearTrack(track, millPos.x, millPos.z, track.halfWidth + 16)) {
    const windmill = new THREE.Group();
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 3.6, 13, 14),
      new THREE.MeshStandardMaterial({ color: '#fff7ed', roughness: 0.8 }),
    );
    tower.position.y = 6.5;
    tower.castShadow = true;

    const dome = new THREE.Mesh(
      new THREE.ConeGeometry(2.7, 3.4, 14),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5 }),
    );
    dome.position.y = 14.6;
    dome.castShadow = true;

    const bladesGroup = new THREE.Group();
    bladesGroup.position.set(0, 11.4, 2.55);
    const bladeMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.6 });
    const hub = new THREE.Mesh(
      new THREE.SphereGeometry(0.65, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.7 }),
    );
    bladesGroup.add(hub);

    for (let b = 0; b < 4; b++) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7.6, 0.16), bladeMat);
      arm.position.y = 4.0;
      const pivot = new THREE.Group();
      pivot.rotation.z = (b * Math.PI) / 2;
      pivot.add(arm);
      bladesGroup.add(pivot);
    }

    windmill.add(tower, dome, bladesGroup);
    windmill.position.set(millPos.x, -0.3, millPos.z);
    windmill.rotation.y = 0.6;
    detailGroup.add(windmill);
    animated.windmillBlades = bladesGroup;
  }

  // 4. Stylized soaring valley birds high in the sky
  const birdMat = new THREE.MeshBasicMaterial({ color: '#1e293b', side: THREE.DoubleSide });
  const wingGeo = new THREE.PlaneGeometry(1.2, 0.35);
  for (let i = 0; i < 6; i++) {
    const bird = new THREE.Group();
    const lw = new THREE.Mesh(wingGeo, birdMat);
    lw.position.x = -0.55;
    lw.rotation.z = 0.25;
    const rw = new THREE.Mesh(wingGeo, birdMat);
    rw.position.x = 0.55;
    rw.rotation.z = -0.25;
    bird.add(lw, rw);
    detailGroup.add(bird);
    animated.birds.push({
      mesh: bird,
      lw,
      rw,
      radius: 58 + i * 11,
      height: 44 + (i % 3) * 7,
      speed: 0.28 + (i % 3) * 0.05,
      phase: i * 1.1,
    });
  }

  return animated;
}
