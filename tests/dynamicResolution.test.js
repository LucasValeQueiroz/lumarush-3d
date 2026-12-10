import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDynamicResolutionGovernor,
  detectRecommendedGraphicsPreset,
} from '../src/core/dynamicResolution.js';

test('DRS stays locked at 1.0 under steady 60 FPS frame times', () => {
  const drs = createDynamicResolutionGovernor();
  let changedCount = 0;
  for (let i = 0; i < 240; i++) {
    const res = drs.step(16.6);
    if (res.changed) changedCount++;
  }
  assert.equal(drs.getScale(), 1.0);
  assert.equal(changedCount, 0);
});

test('DRS scales down smoothly under sustained GPU load and clamps at minScale', () => {
  const drs = createDynamicResolutionGovernor({ minScale: 0.72 });
  let drops = 0;
  for (let i = 0; i < 600; i++) {
    const res = drs.step(28);
    if (res.changed) drops++;
  }
  assert.ok(drops >= 2, 'Expected multiple smooth scale-down steps');
  assert.equal(drs.getScale(), 0.72);
});

test('DRS recovers back to 1.0 when GPU headroom returns and ignores tab-switch spikes', () => {
  const drs = createDynamicResolutionGovernor({ minScale: 0.72 });
  // Push scale down first
  for (let i = 0; i < 300; i++) drs.step(28);
  assert.ok(drs.getScale() < 1.0);

  // Tab switch spike (>100ms) must be ignored
  const beforeSpike = drs.getScale();
  const spikeRes = drs.step(450);
  assert.equal(spikeRes.changed, false);
  assert.equal(drs.getScale(), beforeSpike);

  // Sustained fast frames recover back to 1.0
  for (let i = 0; i < 2400; i++) drs.step(10);
  assert.equal(drs.getScale(), 1.0);
});

test('DRS reset immediately restores full 1.0 scale', () => {
  const drs = createDynamicResolutionGovernor();
  for (let i = 0; i < 200; i++) drs.step(30);
  assert.ok(drs.getScale() < 1.0);

  const r = drs.reset();
  assert.equal(r.changed, true);
  assert.equal(r.scale, 1.0);
  assert.equal(drs.getScale(), 1.0);
});

test('detectRecommendedGraphicsPreset picks safe tiers across mobile and desktop devices', () => {
  assert.equal(
    detectRecommendedGraphicsPreset({ isMobile: true, hardwareConcurrency: 4, deviceMemory: 2, maxTextureSize: 4096 }),
    'low',
  );
  assert.equal(
    detectRecommendedGraphicsPreset({ isMobile: true, hardwareConcurrency: 8, deviceMemory: 6, maxTextureSize: 8192 }),
    'medium',
  );
  assert.equal(
    detectRecommendedGraphicsPreset({ isMobile: false, hardwareConcurrency: 4, deviceMemory: 4, maxTextureSize: 8192 }),
    'medium',
  );
  assert.equal(
    detectRecommendedGraphicsPreset({ isMobile: false, hardwareConcurrency: 8, deviceMemory: 16, maxTextureSize: 16384 }),
    'high',
  );
  assert.equal(
    detectRecommendedGraphicsPreset({ isMobile: true, hardwareConcurrency: 8, deviceMemory: 8, maxTextureSize: 2048 }),
    'potato',
  );
});
