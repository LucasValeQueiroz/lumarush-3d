import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('scene.js uses seamless toroidal meadow PBR texture + normalMap + world-space macro breakup shader', () => {
  const src = fs.readFileSync(new URL('../src/render/scene.js', import.meta.url), 'utf8');
  assert.match(src, /createMeadowNormalMap/, 'meadow ground must have a seamless micro normalMap');
  assert.match(src, /vMeadowWorldPos/, 'meadow ground must apply world-space macro variation shader');
  assert.match(src, /drawWrappedCircle/, 'meadow albedo patches must wrap toroidally across tile edges');
});

test('grassField.js extends foliage render distance (>= 220m start / 340m fade) and worldArt.js increases mountain resolution', () => {
  const grassSrc = fs.readFileSync(new URL('../src/render/grassField.js', import.meta.url), 'utf8');
  const worldSrc = fs.readFileSync(new URL('../src/render/worldArt.js', import.meta.url), 'utf8');
  assert.match(grassSrc, /grassFadeStart\s*=\s*isMobile\s*\?\s*150\.0\s*:\s*220\.0/, 'desktop grass fadeStart must reach 220m');
  assert.match(grassSrc, /grassFadeEnd\s*=\s*isMobile\s*\?\s*230\.0\s*:\s*340\.0/, 'desktop grass fadeEnd must reach 340m');
  assert.match(worldSrc, /segTheta\s*=\s*360/, 'alpine mountain ring must use 360 radial segments');
  assert.match(worldSrc, /segRad\s*=\s*78/, 'alpine mountain ring must use 78 depth rings');
});
