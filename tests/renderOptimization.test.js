import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  snapShadowCoord,
  computeSpatialChunkIndex,
} from '../src/core/renderMath.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('snapShadowCoord snaps world coordinates to exact shadow-map texel increments', () => {
  // Frustum span 112m across 2048px -> texel size = 112 / 2048 = 0.0546875m
  const texel = 112 / 2048;
  const a = snapShadowCoord(10.01, 112, 2048);
  const b = snapShadowCoord(10.02, 112, 2048);
  assert.equal(a, b, 'Sub-texel movement should snap to the same texel center');
  assert.ok(Math.abs(a / texel - Math.round(a / texel)) < 1e-9);
});

test('computeSpatialChunkIndex partitions coordinates deterministically across a 4x4 grid', () => {
  assert.equal(computeSpatialChunkIndex(-100, -100, -100, -100, 100, 100, 4), 0);
  assert.equal(computeSpatialChunkIndex(99.9, 99.9, -100, -100, 100, 100, 4), 15);
  assert.equal(computeSpatialChunkIndex(0, 0, -100, -100, 100, 100, 4), 10);
  // Out-of-bounds values clamp safely within [0, gridDivs^2 - 1]
  assert.equal(computeSpatialChunkIndex(-999, -999, -100, -100, 100, 100, 4), 0);
  assert.equal(computeSpatialChunkIndex(999, 999, -100, -100, 100, 100, 4), 15);
});

test('carMesh.js uses pre-allocated THREE.Color .copy() in 120 FPS lighting hot loops (zero per-frame hex parsing)', () => {
  const code = fs.readFileSync(path.join(ROOT, 'src/render/carMesh.js'), 'utf8');
  assert.match(code, /const C_BRAKE_TAIL = new THREE\.Color/);
  assert.match(code, /m\.emissive\.copy\(C_AMBER_ON\)/);
  assert.match(code, /rm\.emissive\.copy\(isReversing \? C_REV_WHITE : C_REV_OFF\)/);
});
