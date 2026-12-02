import * as THREE from 'three';
import { GROUND_Y, isNearTrack } from './worldArt.js';

/**
 * AAA wind-swept 3D meadow grass carpet + wildflowers using InstancedMesh +
 * custom vertex-shader rolling wind waves & sunlit tip sheen.
 * Scales seamlessly: 0 (Potato/Low) -> 8,000 (GTX 1050 Ti Medium) -> 18,000 (High) -> 36,000 (ULTRA FORZA RTX).
 */

const MAX_GRASS_BLADES = 36000;
const MAX_WILDFLOWERS = 2200;

/**
 * Creates a lush 6-blade arched meadow tuft whose root color seamlessly matches
 * the valley meadow floor (#50b83c) and rises into warm sunlit tips (#d4f76e).
 */
function createLushGrassTuftGeometry() {
  const positions = [];
  const colors = [];
  const indices = [];

  const cRoot = new THREE.Color('#4eb43b');
  const cMid = new THREE.Color('#66cc48');
  const cTip = new THREE.Color('#d2f468');

  const bladeDefs = [
    { angle: 0.0, lean: 0.34, height: 0.72, width: 0.16, ox: 0.08, oz: 0.04 },
    { angle: 1.05, lean: 0.38, height: 0.86, width: 0.15, ox: -0.06, oz: 0.09 },
    { angle: 2.1, lean: 0.30, height: 0.64, width: 0.16, ox: -0.1, oz: -0.05 },
    { angle: 3.15, lean: 0.40, height: 0.82, width: 0.14, ox: 0.05, oz: -0.1 },
    { angle: 4.2, lean: 0.32, height: 0.68, width: 0.15, ox: 0.11, oz: -0.02 },
    { angle: 5.25, lean: 0.36, height: 0.78, width: 0.14, ox: -0.03, oz: 0.11 },
  ];

  let v = 0;
  for (const b of bladeDefs) {
    const ca = Math.cos(b.angle);
    const sa = Math.sin(b.angle);
    const lx = sa;
    const lz = -ca;
    const hw = b.width * 0.5;
    const mh = b.height * 0.54;
    const mhw = hw * 0.64;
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

    indices.push(
      v, v + 1, v + 2,
      v + 1, v + 3, v + 2,
      v + 2, v + 3, v + 4,
    );
    v += 5;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  // Upward-biased normals give soft, sunlit Ghibli/Forza meadow shading with zero harsh dark blades!
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < normals.length; i += 3) {
    normals[i] = 0;
    normals[i + 1] = 1;
    normals[i + 2] = 0;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geo;
}

export function createGrassField(scene, track) {
  const geo = createLushGrassTuftGeometry();
  const timeUniform = { value: 0 };

  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  // Rolling Forza/Zelda wind waves across the entire valley carpet
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float worldX = instanceMatrix[3][0];
          float worldZ = instanceMatrix[3][2];
          float gust = sin(uTime * 1.9 + worldX * 0.05 + worldZ * 0.04) * 0.28
                     + cos(uTime * 1.15 + worldZ * 0.08 - worldX * 0.03) * 0.14;
          float bend = position.y * position.y;
          transformed.x += gust * bend;
          transformed.z += gust * 0.65 * bend;
          transformed.y -= abs(gust) * 0.09 * bend;
        #endif`,
      );
  };

  const mesh = new THREE.InstancedMesh(geo, mat, MAX_GRASS_BLADES);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;

  const flowerGeo = new THREE.DodecahedronGeometry(0.15, 0);
  const flowerMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const flowerMesh = new THREE.InstancedMesh(flowerGeo, flowerMat, MAX_WILDFLOWERS);
  flowerMesh.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const samples = track.samples;
  const n = samples.length;

  let seed = 88421;
  function rand() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  let placed = 0;
  let flowersPlaced = 0;
  let attempts = 0;
  const maxAttempts = MAX_GRASS_BLADES * 3;
  const clearance = track.halfWidth + 2.35;
  const flowerColors = ['#fef08a', '#ffffff', '#fda4af', '#c4b5fd', '#fdba74'];

  while (placed < MAX_GRASS_BLADES && attempts < maxAttempts) {
    attempts++;
    const s = samples[Math.floor(rand() * n)];
    const side = rand() < 0.5 ? -1 : 1;
    // Concentrate a thick, continuous velvet carpet within 2.5m..34m of the track barriers
    const dist = track.halfWidth + 2.5 + Math.pow(rand(), 1.65) * 34;
    const gx = s.x + s.rx * side * dist + (rand() - 0.5) * 3.5;
    const gz = s.z + s.rz * side * dist + (rand() - 0.5) * 3.5;

    if (isNearTrack(track, gx, gz, clearance)) continue;

    dummy.position.set(gx, GROUND_Y - 0.04, gz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const sc = 0.82 + rand() * 0.95;
    dummy.scale.set(sc * 1.35, sc * (0.72 + rand() * 0.58), sc * 1.35);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);

    // Rich sunlit meadow variation (warm golden-green to lush emerald)
    const patchWave = Math.sin(gx * 0.04) * Math.cos(gz * 0.04);
    color.setHSL(0.26 + patchWave * 0.03 + (rand() - 0.5) * 0.03, 0.55 + rand() * 0.14, 0.54 + rand() * 0.12);
    mesh.setColorAt(placed, color);
    placed++;

    if (flowersPlaced < MAX_WILDFLOWERS && rand() < 0.075) {
      dummy.position.set(gx + (rand() - 0.5) * 0.45, GROUND_Y + 0.42 + rand() * 0.25, gz + (rand() - 0.5) * 0.45);
      dummy.scale.setScalar(0.85 + rand() * 0.65);
      dummy.updateMatrix();
      flowerMesh.setMatrixAt(flowersPlaced, dummy.matrix);
      color.set(flowerColors[flowersPlaced % flowerColors.length]);
      flowerMesh.setColorAt(flowersPlaced, color);
      flowersPlaced++;
    }
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.count = 0;
  mesh.visible = false;
  scene.add(mesh);

  flowerMesh.instanceMatrix.needsUpdate = true;
  if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true;
  flowerMesh.count = 0;
  flowerMesh.visible = false;
  scene.add(flowerMesh);

  function setGrassCount(targetCount) {
    const c = Math.max(0, Math.min(placed, Math.floor(targetCount)));
    mesh.count = c;
    mesh.visible = c > 0;

    const fc = c > 0 ? Math.min(flowersPlaced, Math.floor((c / MAX_GRASS_BLADES) * flowersPlaced)) : 0;
    flowerMesh.count = fc;
    flowerMesh.visible = fc > 0;
  }

  function update(dt) {
    if (mesh.visible) {
      timeUniform.value += dt;
    }
  }

  return { setGrassCount, update, maxPlaced: placed };
}
