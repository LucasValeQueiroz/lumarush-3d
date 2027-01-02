import test from 'node:test';
import assert from 'node:assert/strict';
import { createMinimap, computeMinimapHeadingAngle } from '../src/ui/minimap.js';

function createMockCanvas(width = 160, height = 160) {
  let ops = 0;
  const ctx = {
    clearRect: () => { ops++; },
    beginPath: () => { ops++; },
    moveTo: () => { ops++; },
    lineTo: () => { ops++; },
    closePath: () => { ops++; },
    stroke: () => { ops++; },
    fill: () => { ops++; },
    fillRect: () => { ops++; },
    arc: () => { ops++; },
    save: () => { ops++; },
    restore: () => { ops++; },
    translate: () => { ops++; },
    rotate: () => { ops++; },
    drawImage: () => { ops++; },
    getOps: () => ops,
  };
  return {
    width,
    height,
    getContext: () => ctx,
    ctx,
  };
}

test('computeMinimapHeadingAngle maps Three.js heading cleanly to top-down canvas rotation', () => {
  assert.equal(computeMinimapHeadingAngle(0), 0);
  assert.ok(Math.abs(computeMinimapHeadingAngle(Math.PI / 2) - (-Math.PI / 2)) < 1e-6);
  assert.ok(Math.abs(Math.abs(computeMinimapHeadingAngle(Math.PI)) - Math.PI) < 1e-6);
});

test('createMinimap renders checkered start line, rivals, optional ghost marker, and directional player arrow', () => {
  const canvas = createMockCanvas();
  const track = {
    samples: [
      { x: 0, z: 0 },
      { x: 0, z: 50 },
      { x: 50, z: 50 },
      { x: 50, z: 0 },
    ],
    boostPads: [{ t: 0.25 }],
  };
  const minimap = createMinimap(canvas, track);
  minimap.draw(
    { x: 10, z: 20, heading: 0.4, driftAngle: 0.1, boostActive: true },
    [{ x: 30, z: 40, primaryColor: '#ef4444' }],
    '#38bdf8',
    { x: 20, z: 30 },
  );
  assert.ok(canvas.ctx.getOps() > 30, 'minimap draw should emit track, checkered line, ghost, rival, and player arrow ops');
});
