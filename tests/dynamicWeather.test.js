import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { WEATHER_PRESETS, normalizeSettings } from '../src/core/settings.js';
import { DYNAMIC_CYCLE_SECONDS, sampleDynamicWeather, computeRainSprayProfile } from '../src/core/dynamicWeather.js';

test('WEATHER_PRESETS supports dynamic weather mode and normalizeSettings preserves it', () => {
  assert.ok(WEATHER_PRESETS.dynamic, 'dynamic weather preset must exist');
  const norm = normalizeSettings({ weather: 'dynamic' });
  assert.equal(norm.weather, 'dynamic');
});

test('sampleDynamicWeather smoothly transitions sunny -> sunset -> rain -> sunny across full cycle', () => {
  const t0 = sampleDynamicWeather(0, WEATHER_PRESETS);
  assert.equal(t0.dominantPhase, 'sunny');
  assert.equal(t0.rain, false);
  assert.equal(t0.wetness, 0);

  const tSunset = sampleDynamicWeather(32, WEATHER_PRESETS);
  assert.equal(tSunset.dominantPhase, 'sunset');
  assert.ok(tSunset.sunsetGlow > 0.9, `expected strong sunset glow, got ${tSunset.sunsetGlow}`);

  const tRain = sampleDynamicWeather(62, WEATHER_PRESETS);
  assert.equal(tRain.dominantPhase, 'rain');
  assert.equal(tRain.rain, true);
  assert.ok(tRain.wetness > 0.9, `expected high rain wetness, got ${tRain.wetness}`);
  assert.ok(tRain.gripFactor < 0.8, `expected wet rain grip reduction, got ${tRain.gripFactor}`);

  // Wraps cleanly back to sunny at full cycle
  const tWrap = sampleDynamicWeather(DYNAMIC_CYCLE_SECONDS, WEATHER_PRESETS);
  assert.equal(tWrap.dominantPhase, 'sunny');
  assert.equal(tWrap.rain, false);
});

test('carMesh.js aligns headlight beams, SpotLights & ground pools flush to Luma701 lenses and road', () => {
  const src = fs.readFileSync(new URL('../src/render/carMesh.js', import.meta.url), 'utf8');
  assert.match(
    src,
    /for\s*\(\s*const\s+hx\s+of\s*\[\s*-0\.64\s*,\s*0\.64\s*\]\s*\)/,
    'headlight cones & SpotLights must align to ±0.64m oval projector lens centers',
  );
  assert.match(
    src,
    /groundHeadlightPool\.position\.set\(\s*0\s*,\s*0\.032\s*,/,
    'groundHeadlightPool must sit flush at y=0.032 inside bodyGroup (world +0.087m above +0.06m road)',
  );
  assert.match(
    src,
    /const\s+poolScale\s*=\s*hasRealLights\s*\?\s*0\.48\s*:\s*1\.0/,
    'hybrid ground light pools must remain visibly active across desktop & mobile tiers',
  );
});

test('trackMesh.js darkens wet asphalt & curbs without shader recompile and scene.js uses atmospheric storm sky in rain', () => {
  const trackSrc = fs.readFileSync(new URL('../src/render/trackMesh.js', import.meta.url), 'utf8');
  assert.match(trackSrc, /wetRoadColor/, 'setRoadWetness must darken asphalt albedo realistically when soaked');
  assert.match(trackSrc, /curbMat\.roughness\s*=\s*0\.84\s*-\s*w\s*\*\s*0\.56/, 'curbs must also turn glossy wet in rain');
  const sceneSrc = fs.readFileSync(new URL('../src/render/scene.js', import.meta.url), 'utf8');
  assert.match(
    sceneSrc,
    /currentWeatherId === 'rain'[\s\S]{0,280}physicalSky\.visible = true/,
    'rain weather must render atmospheric storm sky instead of a flat single-color void',
  );
});

test('computeRainSprayProfile scales rooster-tail spray smoothly by roadWetness and adds wet-drift front splash', () => {
  assert.equal(computeRainSprayProfile({ roadWetness: 0, speed: 50 }).active, false);
  assert.equal(computeRainSprayProfile({ roadWetness: 0.9, speed: 50, airborne: true }).active, false);

  const damp = computeRainSprayProfile({ roadWetness: 0.4, speed: 45, drifting: false });
  const soakedDrift = computeRainSprayProfile({ roadWetness: 1.0, speed: 55, drifting: true });
  assert.equal(damp.active, true);
  assert.equal(damp.frontSplashChance, 0);
  assert.ok(soakedDrift.rearChance > damp.rearChance, 'soaked road must emit denser rooster-tails than damp road');
  assert.ok(soakedDrift.frontSplashChance > 0.3, 'wet drift must emit front-wheel lateral splash mist');
});
