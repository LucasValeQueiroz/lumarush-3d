import * as THREE from 'three';
import { GROUND_Y, isNearTrack } from './worldArt.js';

/**
 * Natural arched 3D meadow grass + wildflower field using InstancedMesh +
 * vertex-shader wind sway. Scales smoothly from 0 (Potato/Low) to 3,500
 * (GTX 1050 Ti Medium), 7,500 (High), and 14,000 (ULTRA FORZA / RTX).
 */

const MAX_GRASS_BLADES = 14000;
const MAX_WILDFLOWERS = 1200;

/**
 * Creates a soft, naturally arched 4-blade grass tuft (2 segments per blade
 * so tips curve gracefully outward like real meadow grass, not stiff spikes).
 */
function createArchedGrassTuftGeometry() {
  const positions = [];
  const colors = [];
  const indices = [];

  const cRoot = new THREE.Color('#2f7d2f');
  const cMid = new THREE.Color('#4fb842');
  const cTip = new THREE.Color('#a8e654');

  const bladeDefs = [
    { angle: 0.0, lean: 0.24, height: 0.62, width: 0.11 },
    { angle: 1.55, lean: 0.28, height: 0.72, width: 0.10 },
    { angle: 3.12, lean: 0.22, height: 0.56, width: 0.11 },
    { angle: 4.7, lean: 0.30, height: 0.68, width: 0.095 },
  ];

  let v = 0;
  for (const b of bladeDefs) {
    const ca = Math.cos(b.angle);
    const sa = Math.sin(b.angle);
    // Outward lean direction perpendicular to blade width
    const lx = sa;
    const lz = -ca;
    const hw = b.width * 0.5;
    const mh = b.height * 0.52;
    const mhw = hw * 0.6;
    const mLean = b.lean * 0.35;

    // 0: base left, 1: base right, 2: mid left, 3: mid right, 4: arched tip
    positions.push(
      -hw * ca, 0, -hw * sa,
      hw * ca, 0, hw * sa,
      -mhw * ca + lx * mLean, mh, -mhw * sa + lz * mLean,
      mhw * ca + lx * mLean, mh, mhw * sa + lz * mLean,
      lx * b.lean, b.height, lz * b.lean,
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
  geo.computeVertexNormals();
  return geo;
}

export function createGrassField(scene, track) {
  const geo = createArchedGrassTuftGeometry();
  const timeUniform = { value: 0 };

  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  // Smooth rolling wind waves across the valley meadow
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
          float sway = sin(uTime * 2.2 + worldX * 0.065 + worldZ * 0.055) * 0.22
                     + cos(uTime * 1.4 + worldZ * 0.09) * 0.09;
          float bend = position.y * position.y;
          transformed.x += sway * bend;
          transformed.z += sway * 0.6 * bend;
        #endif`,
      );
  };

  const mesh = new THREE.InstancedMesh(geo, mat, MAX_GRASS_BLADES);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;

  // Wildflower blossoms scattered gently through the grass
  const flowerGeo = new THREE.DodecahedronGeometry(0.14, 0);
  const flowerMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const flowerMesh = new THREE.InstancedMesh(flowerGeo, flowerMat, MAX_WILDFLOWERS);
  flowerMesh.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const samples = track.samples;
  const n = samples.length;

  let seed = 4219;
  function rand() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  let placed = 0;
  let flowersPlaced = 0;
  let attempts = 0;
  const maxAttempts = MAX_GRASS_BLADES * 3;
  const clearance = track.halfWidth + 2.4;
  const flowerColors = ['#fef08a', '#ffffff', '#fda4af', '#c4b5fd', '#fdba74'];

  while (placed < MAX_GRASS_BLADES && attempts < maxAttempts) {
    attempts++;
    const s = samples[Math.floor(rand() * n)];
    const side = rand() < 0.5 ? -1 : 1;
    // Natural clustered meadow patches near the road and spreading outward
    const dist = track.halfWidth + 2.7 + Math.pow(rand(), 1.4) * 48;
    const gx = s.x + s.rx * side * dist + (rand() - 0.5) * 4.5;
    const gz = s.z + s.rz * side * dist + (rand() - 0.5) * 4.5;

    if (isNearTrack(track, gx, gz, clearance)) continue;

    dummy.position.set(gx, GROUND_Y - 0.03, gz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const sc = 0.65 + rand() * 0.9;
    dummy.scale.set(sc * 1.15, sc * (0.75 + rand() * 0.55), sc * 1.15);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);

    // Warm sunlit meadow harmony so grass blends naturally into the ground
    color.setHSL(0.28 + (rand() - 0.5) * 0.045, 0.52 + rand() * 0.16, 0.52 + rand() * 0.12);
    mesh.setColorAt(placed, color);
    placed++;

    // Sprinkle delicate wildflowers among grass tufts
    if (flowersPlaced < MAX_WILDFLOWERS && rand() < 0.09) {
      dummy.position.set(gx + (rand() - 0.5) * 0.4, GROUND_Y + 0.35 + rand() * 0.25, gz + (rand() - 0.5) * 0.4);
      dummy.scale.setScalar(0.8 + rand() * 0.7);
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
