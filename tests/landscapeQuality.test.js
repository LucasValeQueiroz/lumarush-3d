import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('scene.js uses seamless toroidal meadow PBR texture + normalMap + world-space macro breakup shader', () => {
  const src = fs.readFileSync(new URL('../src/render/scene.js', import.meta.url), 'utf8');
  assert.match(src, /createMeadowNormalMap/, 'meadow ground must have a seamless micro normalMap');
  assert.match(src, /vMeadowWorldPos/, 'meadow ground must apply world-space macro variation shader');
  assert.match(src, /drawWrappedCircle/, 'meadow albedo patches must wrap toroidally across tile edges');
});

test('grassField.js supports live setRenderDistance uniforms and worldArt.js models realistic alpine altitude biomes', () => {
  const grassSrc = fs.readFileSync(new URL('../src/render/grassField.js', import.meta.url), 'utf8');
  const worldSrc = fs.readFileSync(new URL('../src/render/worldArt.js', import.meta.url), 'utf8');
  assert.match(grassSrc, /uniform float uFadeEnd;/, 'grassField must use live GPU uFadeEnd uniform for Render Distance selector');
  assert.match(grassSrc, /function setRenderDistance\(/, 'grassField must export live setRenderDistance(fadeStart, fadeEnd)');
  assert.match(worldSrc, /segTheta\s*=\s*360/, 'alpine mountain ring must use 360 radial segments');
  assert.match(worldSrc, /segRad\s*=\s*78/, 'alpine mountain ring must use 78 depth rings');
  assert.match(worldSrc, /if\s*\(\s*elev\s*>=\s*0\.8\s*&&\s*elev\s*<=\s*28\s*\)/, 'trees must grow only on valley & lower mountain base (<= 28m)');
  assert.match(worldSrc, /if\s*\(\s*elev\s*<\s*22\s*\|\|\s*elev\s*>\s*54\s*\)/, 'mid-mountain sub-alpine scrub must stop at mid-mountain (54m) below bare rock/snow');
});
