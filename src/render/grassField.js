import * as THREE from 'three';
import { GROUND_Y, getTerrainHeight, isNearTrack } from './worldArt.js';
import { computeSpatialChunkIndex } from '../core/renderMath.js';

/**
 * AAA Multi-Species Undergrowth & Meadow Ecosystem (inspired by Ghost of Tsushima /
 * Forza Horizon / SimonDev & al-ro instanced wind-shader architectures):
 *  1. Curved Sunlit Meadow Grass (36,000 GPU-instanced multi-blade arched tufts)
 *  2. Sculpted Woodland Ferns (1,400 GPU-instanced 6-frond radial drooping rosettes)
 *  3. Golden Wild Wheat / Alpine Feather Plumes (1,800 GPU-instanced tall arching stalks)
 *  4. Multi-Petal Botanical Wildflower Clusters (2,600 GPU-instanced daisies, lavender,
 *     buttercups, poppies & alpine bluebells grouped in natural pollinator patches)
 *  5. Low Broadleaf Berry Shrubs (650 GPU-instanced ground bushes bridging grass -> forest)
 *
 * All 5 species share a GPU vertex-shader rolling wind-wave system + reactive car
 * aerodynamic wake bending (`uCarPos`) and scale smoothly across all 5 graphics tiers.
 * Exports `flowerPatches` so `fauna.js` butterflies forage, land, and scatter organically!
 */

const MAX_GRASS_BLADES = 36000;
const MAX_FERNS = 1400;
const MAX_WHEAT_PLUMES = 1800;
const MAX_WILDFLOWERS = 2600;
const MAX_SHRUBS = 650;

/**
 * Shared AAA rolling meadow wind-wave + reactive car-slipstream vertex shader injector.
 */
function applyWindAndWakeShader(
  material,
  timeUniform,
  carPosUniform,
  windAmp = 0.28,
  wakeStrength = 0.85,
  fadeUniforms = { start: { value: 220.0 }, end: { value: 340.0 } },
) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.uniforms.uCarPos = carPosUniform;
    shader.uniforms.uFadeStart = fadeUniforms.start;
    shader.uniforms.uFadeEnd = fadeUniforms.end;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec3 uCarPos;
        uniform float uFadeStart;
        uniform float uFadeEnd;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float worldX = instanceMatrix[3][0];
          float worldZ = instanceMatrix[3][2];
          vec2 toFlora = vec2(worldX - uCarPos.x, worldZ - uCarPos.z);
          float distSq = dot(toFlora, toFlora);
          float fadeStartSq = uFadeStart * uFadeStart;
          float fadeEndSq = uFadeEnd * uFadeEnd;

          // Live GPU distance scale-fade & early degenerate collapse beyond uFadeEnd!
          if (distSq > fadeEndSq) {
            transformed *= 0.0;
          } else {
            if (distSq > fadeStartSq) {
              float dFade = sqrt(distSq);
              float tFade = clamp((uFadeEnd - dFade) / max(1.0, uFadeEnd - uFadeStart), 0.0, 1.0);
              transformed *= tFade * tFade * (3.0 - 2.0 * tFade);
            }
            float hClamp = clamp(position.y, 0.0, 2.2);
            float bend = hClamp * hClamp;
            float gust = sin(uTime * 1.95 + worldX * 0.048 + worldZ * 0.038) * ${windAmp.toFixed(3)}
                       + cos(uTime * 1.2 + worldZ * 0.078 - worldX * 0.032) * ${(windAmp * 0.48).toFixed(3)};
            transformed.x += gust * bend;
            transformed.z += gust * 0.65 * bend;
            transformed.y -= abs(gust) * 0.08 * bend;

            // Aerodynamic car slipstream wake: nearby flora bends away when a Luma701 roars past!
            if (distSq < 81.0 && distSq > 0.01) {
              float d = sqrt(distSq);
              float push = (1.0 - d / 9.0) * (1.0 - d / 9.0) * ${wakeStrength.toFixed(2)} * hClamp;
              vec2 dir = toFlora / d;
              transformed.x += dir.x * push;
              transformed.z += dir.y * push;
              transformed.y -= push * 0.22;
            }
          }
        #endif`,
      );
  };
}

/**
 * Species 1: Curved 6-blade arched meadow grass tuft with sunlit tip gradient.
 */
function createLushGrassTuftGeometry() {
  const positions = [];
  const colors = [];
  const indices = [];

  const cRoot = new THREE.Color('#3f9632');
  const cMid = new THREE.Color('#64c443');
  const cTip = new THREE.Color('#d8f56c');

  const bladeDefs = [
    { angle: 0.0, lean: 0.36, height: 0.72, width: 0.16, ox: 0.08, oz: 0.04 },
    { angle: 1.05, lean: 0.42, height: 0.88, width: 0.15, ox: -0.06, oz: 0.09 },
    { angle: 2.1, lean: 0.32, height: 0.64, width: 0.16, ox: -0.1, oz: -0.05 },
    { angle: 3.15, lean: 0.44, height: 0.84, width: 0.14, ox: 0.05, oz: -0.1 },
    { angle: 4.2, lean: 0.34, height: 0.68, width: 0.15, ox: 0.11, oz: -0.02 },
    { angle: 5.25, lean: 0.38, height: 0.78, width: 0.14, ox: -0.03, oz: 0.11 },
  ];

  let v = 0;
  for (const b of bladeDefs) {
    const ca = Math.cos(b.angle);
    const sa = Math.sin(b.angle);
    const lx = sa;
    const lz = -ca;
    const hw = b.width * 0.5;
    const mh = b.height * 0.54;
    const mhw = hw * 0.62;
    const mLean = b.lean * 0.36;

    positions.push(
      b.ox - hw * ca, 0, b.oz - hw * sa,
      b.ox + hw * ca, 0, b.oz + hw * sa,
      b.ox - mhw * ca + lx * mLean, mh, b.oz - mhw * sa + lz * mLean,
      b.ox + mhw * ca + lx * mLean, mh, b.oz + mhw * sa + lz * mLean,
      b.ox + lx * b.lean, b.height, b.oz + lz * b.lean,
    );

    colors.push(
      cRoot.r, cRoot.g, cRoot.b,
      cRoot.r, cRoot.g, cRoot.b,
      cMid.r, cMid.g, cMid.b,
      cMid.r, cMid.g, cMid.b,
      cTip.r, cTip.g, cTip.b,
    );

    indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 3, v + 4);
    v += 5;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < normals.length; i += 3) {
    normals[i + 1] = 1;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geo;
}

/**
 * Species 2: Sculpted 6-frond radial drooping Woodland Fern rosette.
 */
function createFernRosetteGeometry() {
  const positions = [];
  const colors = [];
  const indices = [];

  const cStem = new THREE.Color('#1f5129');
  const cMid = new THREE.Color('#2f7d3a');
  const cTip = new THREE.Color('#6db84b');

  let v = 0;
  for (let f = 0; f < 6; f++) {
    const a = (f / 6) * Math.PI * 2 + (f % 2) * 0.14;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const px = -sa;
    const pz = ca;
    const len = 1.05 + (f % 2) * 0.22;
    const wMid = 0.24;

    // 4-segment arching frond rising then drooping gracefully outward
    positions.push(
      -px * 0.04, 0.02, -pz * 0.04,
      px * 0.04, 0.02, pz * 0.04,
      ca * len * 0.35 - px * wMid, 0.48, sa * len * 0.35 - pz * wMid,
      ca * len * 0.35 + px * wMid, 0.48, sa * len * 0.35 + pz * wMid,
      ca * len * 0.72 - px * (wMid * 0.7), 0.62, sa * len * 0.72 - pz * (wMid * 0.7),
      ca * len * 0.72 + px * (wMid * 0.7), 0.62, sa * len * 0.72 + pz * (wMid * 0.7),
      ca * len, 0.34, sa * len,
    );

    colors.push(
      cStem.r, cStem.g, cStem.b,
      cStem.r, cStem.g, cStem.b,
      cMid.r, cMid.g, cMid.b,
      cMid.r, cMid.g, cMid.b,
      cMid.r, cMid.g, cMid.b,
      cMid.r, cMid.g, cMid.b,
      cTip.r, cTip.g, cTip.b,
    );

    indices.push(
      v, v + 1, v + 2, v + 1, v + 3, v + 2,
      v + 2, v + 3, v + 4, v + 3, v + 5, v + 4,
      v + 4, v + 5, v + 6,
    );
    v += 7;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Species 3: Tall Golden Wild Wheat / Alpine Feather Grass plumes (3 stalks per cluster).
 */
function createWheatPlumeGeometry() {
  const positions = [];
  const colors = [];
  const indices = [];

  const cBase = new THREE.Color('#6b8e35');
  const cMid = new THREE.Color('#c2b84a');
  const cPlume = new THREE.Color('#f7df7d');

  const stalks = [
    { angle: 0.2, ox: 0.0, oz: 0.0, h: 1.55, lean: 0.55 },
    { angle: 2.3, ox: 0.14, oz: -0.08, h: 1.38, lean: 0.48 },
    { angle: 4.3, ox: -0.12, oz: 0.1, h: 1.46, lean: 0.52 },
  ];

  let v = 0;
  for (const s of stalks) {
    const ca = Math.cos(s.angle);
    const sa = Math.sin(s.angle);
    const lx = sa;
    const lz = -ca;

    positions.push(
      s.ox - 0.04 * ca, 0, s.oz - 0.04 * sa,
      s.ox + 0.04 * ca, 0, s.oz + 0.04 * sa,
      s.ox - 0.03 * ca + lx * s.lean * 0.35, s.h * 0.58, s.oz - 0.03 * sa + lz * s.lean * 0.35,
      s.ox + 0.03 * ca + lx * s.lean * 0.35, s.h * 0.58, s.oz + 0.03 * sa + lz * s.lean * 0.35,
      // Feathered wider seed head near tip
      s.ox - 0.11 * ca + lx * s.lean * 0.82, s.h * 0.88, s.oz - 0.11 * sa + lz * s.lean * 0.82,
      s.ox + 0.11 * ca + lx * s.lean * 0.82, s.h * 0.88, s.oz + 0.11 * sa + lz * s.lean * 0.82,
      s.ox + lx * s.lean, s.h, s.oz + lz * s.lean,
    );

    colors.push(
      cBase.r, cBase.g, cBase.b,
      cBase.r, cBase.g, cBase.b,
      cMid.r, cMid.g, cMid.b,
      cMid.r, cMid.g, cMid.b,
      cPlume.r, cPlume.g, cPlume.b,
      cPlume.r, cPlume.g, cPlume.b,
      cPlume.r, cPlume.g, cPlume.b,
    );

    indices.push(
      v, v + 1, v + 2, v + 1, v + 3, v + 2,
      v + 2, v + 3, v + 4, v + 3, v + 5, v + 4,
      v + 4, v + 5, v + 6,
    );
    v += 7;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < normals.length; i += 3) normals[i + 1] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geo;
}

/**
 * Species 4: Botanical 5-petal wildflower blossom perched on a slender green stem.
 */
function createWildflowerBlossomGeometry() {
  const positions = [];
  const colors = [];
  const indices = [];

  const cStem = new THREE.Color('#3b7a30');
  const cPetal = new THREE.Color('#ffffff'); // Tinted per-instance via setColorAt!
  const cCenter = new THREE.Color('#facc15');

  let v = 0;
  // Slender vertical stem
  positions.push(
    -0.025, 0, 0,
    0.025, 0, 0,
    -0.02, 0.62, 0,
    0.02, 0.62, 0,
  );
  colors.push(
    cStem.r, cStem.g, cStem.b,
    cStem.r, cStem.g, cStem.b,
    cStem.r, cStem.g, cStem.b,
    cStem.r, cStem.g, cStem.b,
  );
  indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
  v += 4;

  // 5 cupped flower petals radiating around golden pollen center
  const centerIdx = v;
  positions.push(0, 0.66, 0);
  colors.push(cCenter.r, cCenter.g, cCenter.b);
  v += 1;

  for (let p = 0; p < 5; p++) {
    const a0 = (p / 5) * Math.PI * 2;
    const a1 = a0 + 0.52;
    const aMid = a0 + 0.26;
    const r = 0.22;
    positions.push(
      Math.cos(a0) * r * 0.65, 0.64, Math.sin(a0) * r * 0.65,
      Math.cos(aMid) * r, 0.69, Math.sin(aMid) * r,
      Math.cos(a1) * r * 0.65, 0.64, Math.sin(a1) * r * 0.65,
    );
    colors.push(
      cPetal.r, cPetal.g, cPetal.b,
      cPetal.r, cPetal.g, cPetal.b,
      cPetal.r, cPetal.g, cPetal.b,
    );
    indices.push(centerIdx, v, v + 1, centerIdx, v + 1, v + 2);
    v += 3;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < normals.length; i += 3) normals[i + 1] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geo;
}

/**
 * Species 5: Low broadleaf meadow shrub cluster (bridges short grass -> tall trees).
 */
function createLowShrubGeometry() {
  const geo = new THREE.IcosahedronGeometry(0.68, 1);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cBottom = new THREE.Color('#1c4d25');
  const cTop = new THREE.Color('#4ca83e');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const bump = 0.82 + 0.34 * Math.sin(x * 5.2 + z * 4.1) * Math.cos(y * 4.7);
    const nx = x * bump * 1.28;
    const ny = Math.max(0, (y + 0.52) * bump * 0.72);
    const nz = z * bump * 1.28;
    pos.setXYZ(i, nx, ny, nz);

    tmp.copy(cBottom).lerp(cTop, Math.min(1, ny / 0.85));
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export function createGrassField(scene, track, options = {}) {
  const isMobile = Boolean(options.isMobile);
  const grassFadeStart = isMobile ? 150.0 : 220.0;
  const grassFadeEnd = isMobile ? 230.0 : 340.0;
  const fadeUniforms = {
    start: { value: grassFadeStart },
    end: { value: grassFadeEnd },
  };
  const timeUniform = { value: 0 };
  const carPosUniform = { value: new THREE.Vector3(9999, 0, 9999) };

  const grassMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#143d14', emissiveIntensity: 0.48 });
  applyWindAndWakeShader(grassMat, timeUniform, carPosUniform, 0.28, 0.9, fadeUniforms);

  const fernMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#103814', emissiveIntensity: 0.45 });
  applyWindAndWakeShader(fernMat, timeUniform, carPosUniform, 0.16, 0.55, fadeUniforms);

  const wheatMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#3b2e0e', emissiveIntensity: 0.4 });
  applyWindAndWakeShader(wheatMat, timeUniform, carPosUniform, 0.34, 1.05, fadeUniforms);

  const flowerMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#262626', emissiveIntensity: 0.32 });
  applyWindAndWakeShader(flowerMat, timeUniform, carPosUniform, 0.22, 0.75, fadeUniforms);

  const shrubMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });

  const grassGeo = createLushGrassTuftGeometry();
  const fernMesh = new THREE.InstancedMesh(createFernRosetteGeometry(), fernMat, MAX_FERNS);
  const wheatMesh = new THREE.InstancedMesh(createWheatPlumeGeometry(), wheatMat, MAX_WHEAT_PLUMES);
  const flowerMesh = new THREE.InstancedMesh(createWildflowerBlossomGeometry(), flowerMat, MAX_WILDFLOWERS);
  const shrubMesh = new THREE.InstancedMesh(createLowShrubGeometry(), shrubMat, MAX_SHRUBS);

  for (const m of [fernMesh, wheatMesh, flowerMesh, shrubMesh]) {
    m.frustumCulled = false;
    m.count = 0;
    m.visible = false;
    scene.add(m);
  }
  shrubMesh.receiveShadow = !isMobile;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const samples = track.samples;
  const n = samples.length;
  const clearance = track.halfWidth + 2.35;

  let seed = 88421;
  function rand() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  // 1. Pre-seed 64 rich Pollinator Wildflower Patches along the trackside meadow
  //    (shared with fauna.js so butterflies actively forage, land, and scatter from real flowers!)
  const flowerPatches = [];
  const flowerPalettes = [
    ['#ffffff', '#fef08a'], // Alpine daisies & buttercups
    ['#c4b5fd', '#a78bfa'], // Wild mountain lavender
    ['#fda4af', '#fb7185'], // Valley poppies & pink campion
    ['#7dd3fc', '#bae6fd'], // Alpine bluebells
    ['#fdba74', '#fde047'], // Golden marigolds
  ];
  for (let p = 0; p < 64; p++) {
    const s = samples[(p * 5 + 3) % n];
    const side = p % 2 === 0 ? 1 : -1;
    const dist = track.halfWidth + 3.4 + (p % 4) * 2.8 + rand() * 3.0;
    const px = s.x + s.rx * side * dist;
    const pz = s.z + s.rz * side * dist;
    if (isNearTrack(track, px, pz, clearance + 0.5)) continue;
    flowerPatches.push({
      x: px,
      z: pz,
      palette: flowerPalettes[p % flowerPalettes.length],
    });
  }

  // Populate multi-petal wildflowers densely inside pollinator patches + scattered accents
  let flowersPlaced = 0;
  for (const patch of flowerPatches) {
    const countInPatch = 32;
    for (let k = 0; k < countInPatch && flowersPlaced < MAX_WILDFLOWERS; k++) {
      const a = rand() * Math.PI * 2;
      const r = Math.pow(rand(), 0.7) * 3.8;
      const fx = patch.x + Math.cos(a) * r;
      const fz = patch.z + Math.sin(a) * r;
      if (isNearTrack(track, fx, fz, clearance)) continue;

      dummy.position.set(fx, getTerrainHeight(fx, fz, track) - 0.03, fz);
      dummy.rotation.set((rand() - 0.5) * 0.18, rand() * Math.PI * 2, (rand() - 0.5) * 0.18);
      const sc = 0.85 + rand() * 0.75;
      dummy.scale.set(sc, sc * (0.85 + rand() * 0.45), sc);
      dummy.updateMatrix();
      flowerMesh.setMatrixAt(flowersPlaced, dummy.matrix);
      color.set(patch.palette[k % patch.palette.length]);
      flowerMesh.setColorAt(flowersPlaced, color);
      flowersPlaced++;
    }
  }

  // 2. Scatter Curved Meadow Grass Carpet partitioned into a 4x4 spatial frustum-culled grid
  const grassEntries = [];
  let minGX = Infinity, maxGX = -Infinity, minGZ = Infinity, maxGZ = -Infinity;
  let attempts = 0;
  const maxAttempts = MAX_GRASS_BLADES * 3;
  while (grassEntries.length < MAX_GRASS_BLADES && attempts < maxAttempts) {
    attempts++;
    const s = samples[Math.floor(rand() * n)];
    const side = rand() < 0.5 ? -1 : 1;
    const dist = track.halfWidth + 2.45 + Math.pow(rand(), 1.45) * 62;
    const gx = s.x + s.rx * side * dist + (rand() - 0.5) * 3.6;
    const gz = s.z + s.rz * side * dist + (rand() - 0.5) * 3.6;
    if (isNearTrack(track, gx, gz, clearance)) continue;

    const gy = getTerrainHeight(gx, gz, track) - 0.04;
    const ry = rand() * Math.PI * 2;
    const sc = 0.8 + rand() * 0.95;
    const sy = sc * (0.7 + rand() * 0.58);
    const patchWave = Math.sin(gx * 0.045) * Math.cos(gz * 0.045) + Math.sin((gx + gz) * 0.022) * 0.5;
    const h = 0.265 + patchWave * 0.028 + (rand() - 0.5) * 0.025;
    const sat = 0.56 + rand() * 0.15;
    const lig = 0.52 + rand() * 0.14;

    if (gx < minGX) minGX = gx;
    if (gx > maxGX) maxGX = gx;
    if (gz < minGZ) minGZ = gz;
    if (gz > maxGZ) maxGZ = gz;
    grassEntries.push({ gx, gy, gz, ry, sxz: sc * 1.32, sy, h, sat, lig });
  }

  const placed = grassEntries.length;
  const GRID_DIVS = 4;
  const buckets = Array.from({ length: GRID_DIVS * GRID_DIVS }, () => []);
  for (let i = 0; i < placed; i++) {
    const e = grassEntries[i];
    const idx = computeSpatialChunkIndex(e.gx, e.gz, minGX, minGZ, maxGX, maxGZ, GRID_DIVS);
    buckets[idx].push(e);
  }

  const grassChunks = [];
  for (const list of buckets) {
    if (list.length === 0) continue;
    const chunkMesh = new THREE.InstancedMesh(grassGeo, grassMat, list.length);
    const box = new THREE.Box3();
    const pt = new THREE.Vector3();
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      dummy.position.set(e.gx, e.gy, e.gz);
      dummy.rotation.set(0, e.ry, 0);
      dummy.scale.set(e.sxz, e.sy, e.sxz);
      dummy.updateMatrix();
      chunkMesh.setMatrixAt(i, dummy.matrix);
      color.setHSL(e.h, e.sat, e.lig);
      chunkMesh.setColorAt(i, color);
      pt.set(e.gx, e.gy + 1.0, e.gz);
      box.expandByPoint(pt);
    }
    box.expandByScalar(2.5);
    chunkMesh.boundingBox = box;
    chunkMesh.boundingSphere = new THREE.Sphere();
    box.getBoundingSphere(chunkMesh.boundingSphere);
    chunkMesh.frustumCulled = true;
    chunkMesh.receiveShadow = !isMobile;
    chunkMesh.matrixAutoUpdate = false;
    chunkMesh.updateMatrix();
    chunkMesh.count = 0;
    chunkMesh.visible = false;
    chunkMesh.instanceMatrix.needsUpdate = true;
    if (chunkMesh.instanceColor) chunkMesh.instanceColor.needsUpdate = true;
    scene.add(chunkMesh);
    grassChunks.push({
      mesh: chunkMesh,
      maxCount: list.length,
      activeCount: 0,
      cx: chunkMesh.boundingSphere.center.x,
      cz: chunkMesh.boundingSphere.center.z,
      radius: chunkMesh.boundingSphere.radius,
      maxDistSq: (grassFadeEnd + chunkMesh.boundingSphere.radius) ** 2,
    });
  }

  // 3. Scatter Sculpted Woodland Ferns along forest edges & outer roadside embankments
  let fernsPlaced = 0;
  for (let i = 0; i < MAX_FERNS * 2 && fernsPlaced < MAX_FERNS; i++) {
    const s = samples[Math.floor(rand() * n)];
    const side = rand() < 0.5 ? -1 : 1;
    const dist = track.halfWidth + 3.2 + Math.pow(rand(), 1.2) * 28;
    const fx = s.x + s.rx * side * dist + (rand() - 0.5) * 4.5;
    const fz = s.z + s.rz * side * dist + (rand() - 0.5) * 4.5;
    if (isNearTrack(track, fx, fz, clearance + 0.4)) continue;

    dummy.position.set(fx, getTerrainHeight(fx, fz, track) - 0.02, fz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const sc = 0.85 + rand() * 0.8;
    dummy.scale.set(sc, sc * (0.8 + rand() * 0.4), sc);
    dummy.updateMatrix();
    fernMesh.setMatrixAt(fernsPlaced, dummy.matrix);
    color.setHSL(0.32 + (rand() - 0.5) * 0.04, 0.52 + rand() * 0.14, 0.42 + rand() * 0.12);
    fernMesh.setColorAt(fernsPlaced, color);
    fernsPlaced++;
  }

  // 4. Scatter Golden Wild Wheat / Alpine Feather Plumes in scenic sunlit pockets
  let wheatPlaced = 0;
  for (let i = 0; i < MAX_WHEAT_PLUMES * 2 && wheatPlaced < MAX_WHEAT_PLUMES; i++) {
    const s = samples[Math.floor(rand() * n)];
    const side = rand() < 0.5 ? -1 : 1;
    const dist = track.halfWidth + 2.8 + Math.pow(rand(), 1.45) * 22;
    const wx = s.x + s.rx * side * dist + (rand() - 0.5) * 3.2;
    const wz = s.z + s.rz * side * dist + (rand() - 0.5) * 3.2;
    if (isNearTrack(track, wx, wz, clearance + 0.2)) continue;

    dummy.position.set(wx, getTerrainHeight(wx, wz, track) - 0.03, wz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const sc = 0.85 + rand() * 0.65;
    dummy.scale.set(sc, sc * (0.9 + rand() * 0.35), sc);
    dummy.updateMatrix();
    wheatMesh.setMatrixAt(wheatPlaced, dummy.matrix);
    color.setHSL(0.14 + rand() * 0.06, 0.55 + rand() * 0.15, 0.58 + rand() * 0.12);
    wheatMesh.setColorAt(wheatPlaced, color);
    wheatPlaced++;
  }

  // 5. Scatter Low Broadleaf Berry Shrubs bridging meadow grass into the ez-tree forest
  let shrubsPlaced = 0;
  for (let i = 0; i < MAX_SHRUBS * 3 && shrubsPlaced < MAX_SHRUBS; i++) {
    const s = samples[Math.floor(rand() * n)];
    const side = rand() < 0.5 ? -1 : 1;
    const dist = track.halfWidth + 5.2 + Math.pow(rand(), 1.15) * 30;
    const bx = s.x + s.rx * side * dist + (rand() - 0.5) * 5.0;
    const bz = s.z + s.rz * side * dist + (rand() - 0.5) * 5.0;
    if (isNearTrack(track, bx, bz, clearance + 2.2)) continue;

    dummy.position.set(bx, getTerrainHeight(bx, bz, track) - 0.06, bz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const sc = 0.9 + rand() * 1.15;
    dummy.scale.set(sc * 1.15, sc * (0.75 + rand() * 0.45), sc * 1.15);
    dummy.updateMatrix();
    shrubMesh.setMatrixAt(shrubsPlaced, dummy.matrix);
    color.setHSL(0.29 + (rand() - 0.5) * 0.05, 0.48 + rand() * 0.15, 0.38 + rand() * 0.12);
    shrubMesh.setColorAt(shrubsPlaced, color);
    shrubsPlaced++;
  }

  for (const m of [fernMesh, wheatMesh, flowerMesh, shrubMesh]) {
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }

  let grassActive = false;

  function setGrassCount(targetCount) {
    const c = Math.max(0, Math.min(placed, Math.floor(targetCount)));
    const ratio = placed > 0 ? c / placed : 0;
    grassActive = c > 0;

    for (const chunk of grassChunks) {
      const chunkCount = grassActive ? Math.min(chunk.maxCount, Math.ceil(chunk.maxCount * ratio)) : 0;
      chunk.activeCount = chunkCount;
      chunk.mesh.count = chunkCount;
      chunk.mesh.visible = chunkCount > 0;
    }

    const tierRatio = c / MAX_GRASS_BLADES;
    flowerMesh.count = c > 0 ? Math.min(flowersPlaced, Math.floor(tierRatio * flowersPlaced)) : 0;
    flowerMesh.visible = flowerMesh.count > 0;

    fernMesh.count = c > 0 ? Math.min(fernsPlaced, Math.floor(tierRatio * fernsPlaced)) : 0;
    fernMesh.visible = fernMesh.count > 0;

    wheatMesh.count = c > 0 ? Math.min(wheatPlaced, Math.floor(tierRatio * wheatPlaced)) : 0;
    wheatMesh.visible = wheatMesh.count > 0;

    shrubMesh.count = c > 0 ? Math.min(shrubsPlaced, Math.floor(tierRatio * shrubsPlaced)) : 0;
    shrubMesh.visible = shrubMesh.count > 0;
  }

  function update(dt, carX = 9999, carZ = 9999) {
    if (grassActive) {
      timeUniform.value += dt;
      carPosUniform.value.set(carX, GROUND_Y, carZ);
      // O(16) CPU spatial chunk culling: skip GPU vertex work for distant grass chunks beyond fadeEnd
      for (let i = 0; i < grassChunks.length; i++) {
        const chunk = grassChunks[i];
        if (chunk.activeCount <= 0) {
          chunk.mesh.visible = false;
          continue;
        }
        const dx = chunk.cx - carX;
        const dz = chunk.cz - carZ;
        chunk.mesh.visible = dx * dx + dz * dz <= chunk.maxDistSq;
      }
    }
  }

  function setRenderDistance(fadeStart, fadeEnd) {
    const start = Math.max(60, Number.isFinite(fadeStart) ? fadeStart : grassFadeStart);
    const end = Math.max(start + 40, Number.isFinite(fadeEnd) ? fadeEnd : grassFadeEnd);
    fadeUniforms.start.value = start;
    fadeUniforms.end.value = end;
    for (let i = 0; i < grassChunks.length; i++) {
      grassChunks[i].maxDistSq = (end + grassChunks[i].radius) ** 2;
    }
  }

  return { setGrassCount, setRenderDistance, update, maxPlaced: placed, flowerPatches };
}
