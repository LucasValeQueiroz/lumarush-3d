import test from 'node:test';
import assert from 'node:assert/strict';
import {
  snapShadowCoord,
  computeSpatialChunkIndex,
} from '../src/core/renderMath.js';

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
