import * as THREE from 'three';
import { GROUND_Y, isNearTrack } from './worldArt.js';

/**
 * High-performance wind-animated 3D grass field using a single InstancedMesh
 * with custom vertex-shader wind sway. Scales smoothly from 0 blades (Potato/Low)
 * to 3,500 (GTX 1050 Ti Medium), 7,500 (High), and 14,000 (ULTRA FORZA / RTX).
 */

const MAX_GRASS_BLADES = 14000;

function createGrassTuftGeometry() {
  // 2 crossed tapered blades per tuft (only 4 triangles per tuft = ultra GPU-friendly!)
  const positions = [];
  const colors = [];
  const indices = [];

  const cBase = new THREE.Color('#2d7a2d');
  const cTip = new THREE.Color('#9be54b');

  const angles = [0, Math.PI * 0.52, Math.PI * 1.04];
  let vertOffset = 0;

  for (const a of angles) {
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const halfW = 0.14;
    const h = 0.85;

    // Left base, right base, tapered tip
    positions.push(
      -halfW * ca, 0, -halfW * sa,
      halfW * ca, 0, halfW * sa,
      0.06 * sa, h, -0.06 * ca,
    );
    colors.push(
      cBase.r, cBase.g, cBase.b,
      cBase.r, cBase.g, cBase.b,
      cTip.r, cTip.g, cTip.b,
    );
    indices.push(vertOffset, vertOffset + 1, vertOffset + 2);
    vertOffset += 3;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createGrassField(scene, track) {
  const geo = createGrassTuftGeometry();
  const timeUniform = { value: 0 };

  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  // Inject smooth wind wave animation into vertex shader (only bends blade tips!)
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
          float sway = sin(uTime * 2.4 + worldX * 0.08 + worldZ * 0.06) * 0.18
                     + cos(uTime * 1.3 + worldZ * 0.11) * 0.08;
          float bend = position.y * position.y;
          transformed.x += sway * bend;
          transformed.z += sway * 0.55 * bend;
        #endif`,
      );
  };

  const mesh = new THREE.InstancedMesh(geo, mat, MAX_GRASS_BLADES);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;

  // Deterministic pseudo-random distribution hugging both sides of the entire 3-lane track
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
  let attempts = 0;
  const maxAttempts = MAX_GRASS_BLADES * 3;
  const clearance = track.halfWidth + 2.3;

  while (placed < MAX_GRASS_BLADES && attempts < maxAttempts) {
    attempts++;
    const s = samples[Math.floor(rand() * n)];
    const side = rand() < 0.5 ? -1 : 1;
    // Concentrate lush grass within 3m..42m of the barriers for maximum visual richness
    const dist = track.halfWidth + 2.6 + Math.pow(rand(), 1.35) * 44;
    const gx = s.x + s.rx * side * dist + (rand() - 0.5) * 4;
    const gz = s.z + s.rz * side * dist + (rand() - 0.5) * 4;

    if (isNearTrack(track, gx, gz, clearance)) continue;

    dummy.position.set(gx, GROUND_Y - 0.02, gz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const sc = 0.72 + rand() * 0.85;
    dummy.scale.set(sc, sc * (0.85 + rand() * 0.55), sc);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);

    // Subtle per-tuft sunlit hue variation
    color.setHSL(0.27 + (rand() - 0.5) * 0.05, 0.58 + rand() * 0.16, 0.48 + rand() * 0.14);
    mesh.setColorAt(placed, color);
    placed++;
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.count = 0;
  mesh.visible = false;
  scene.add(mesh);

  function setGrassCount(targetCount) {
    const c = Math.max(0, Math.min(placed, Math.floor(targetCount)));
    mesh.count = c;
    mesh.visible = c > 0;
  }

  function update(dt) {
    if (mesh.visible) {
      timeUniform.value += dt;
    }
  }

  return { setGrassCount, update, maxPlaced: placed };
}
