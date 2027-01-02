import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAR_PRESETS,
  GRAPHICS_PRESETS,
  RESOLUTION_PRESETS,
  RENDER_DISTANCE_PRESETS,
  DIFFICULTY_PRESETS,
  MOBILE_STEER_MODES,
  FPS_CAP_PRESETS,
  WHEEL_FINISH_PRESETS,
  TOUCH_OPACITY_PRESETS,
  TOUCH_SCALE_PRESETS,
  AUDIO_VOLUME_PRESETS,
  computeMinFrameIntervalMs,
  WEATHER_PRESETS,
  DEFAULT_SETTINGS,
  normalizeSettings,
  loadSettings,
  saveSettings,
} from '../src/core/settings.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test('normalizeSettings falls back to safe defaults for invalid values', () => {
  const clean = normalizeSettings({
    carPreset: 'unknown',
    graphics: 'ultra-99',
    difficulty: null,
    soundEnabled: 'yes',
  });
  assert.deepEqual(clean, DEFAULT_SETTINGS);
});

test('saveSettings and loadSettings round-trip valid customization choices', () => {
  const storage = createMemoryStorage();
  const custom = {
    carPreset: 'coral',
    graphics: 'ultra',
    resolutionScale: '150',
    renderDistance: 'cinema',
    difficulty: 'kids',
    weather: 'rain',
    players: 2,
    gameMode: 'arcade',
    playerName: 'Marcelo',
    language: 'en',
    soundEnabled: false,
    autoAccelerate: true,
    mobileSteerMode: 'tilt',
    tiltSensitivity: 'high',
    hapticsEnabled: false,
    telemetryEnabled: true,
    fpsCap: '60',
    wheelFinish: 'gold',
    touchOpacity: 'low',
    touchScale: 'large',
    compactHud: true,
    steeringAssist: true,
    audioVolume: 'cinema',
    speedUnit: 'mph',
  };

  saveSettings(custom, storage);
  const loaded = loadSettings(storage);

  assert.deepEqual(loaded, custom);
  assert.ok(CAR_PRESETS[loaded.carPreset]);
  assert.ok(GRAPHICS_PRESETS[loaded.graphics]);
  assert.ok(RESOLUTION_PRESETS[loaded.resolutionScale]);
  assert.equal(RESOLUTION_PRESETS['200'].scale, 2.0);
  assert.ok(RENDER_DISTANCE_PRESETS[loaded.renderDistance]);
  assert.ok(RENDER_DISTANCE_PRESETS.cinema.cameraFar >= 2000, 'Cinema render distance must reach >= 2000m alpine horizon');
  assert.ok(DIFFICULTY_PRESETS[loaded.difficulty]);
  assert.ok(WEATHER_PRESETS[loaded.weather]);
  assert.ok(WEATHER_PRESETS.rain.gripFactor < WEATHER_PRESETS.sunny.gripFactor);
  assert.equal(WEATHER_PRESETS.rain.rain, true);
  assert.equal(WEATHER_PRESETS.sunset.rain, false);
});

test('graphics presets scale monotonically from potato ("Tá Liso") up to ultra Forza', () => {
  const order = ['potato', 'low', 'medium', 'high', 'ultra'];
  for (let i = 1; i < order.length; i++) {
    const prev = GRAPHICS_PRESETS[order[i - 1]];
    const curr = GRAPHICS_PRESETS[order[i]];
    assert.ok(curr.pixelRatioCap >= prev.pixelRatioCap, `${curr.id} pixelRatioCap >= ${prev.id}`);
    assert.ok(curr.anisotropy >= prev.anisotropy, `${curr.id} anisotropy >= ${prev.id}`);
    assert.ok(curr.shadowFrustum >= prev.shadowFrustum, `${curr.id} shadowFrustum >= ${prev.id}`);
    assert.ok(curr.shadowRadius >= prev.shadowRadius, `${curr.id} shadowRadius >= ${prev.id}`);
    assert.ok(curr.envMapIntensity >= prev.envMapIntensity, `${curr.id} envMapIntensity >= ${prev.id}`);
    assert.ok(curr.exposureBoost >= prev.exposureBoost, `${curr.id} exposureBoost >= ${prev.id}`);
    assert.ok(curr.rimLightIntensity >= prev.rimLightIntensity, `${curr.id} rimLightIntensity >= ${prev.id}`);
    assert.ok(curr.drawDistance >= prev.drawDistance, `${curr.id} drawDistance >= ${prev.id}`);
    assert.ok(curr.grassCount >= prev.grassCount, `${curr.id} grassCount >= ${prev.id}`);
  }
  assert.equal(GRAPHICS_PRESETS.potato.shadows, false);
  assert.equal(GRAPHICS_PRESETS.potato.foliageDetail, false);
  assert.equal(GRAPHICS_PRESETS.potato.cloudsVisible, false);
  assert.equal(GRAPHICS_PRESETS.potato.cinemaGrading, false);
  assert.equal(GRAPHICS_PRESETS.potato.grassCount, 0);
  assert.ok(GRAPHICS_PRESETS.potato.drawDistance <= 520);
  assert.equal(GRAPHICS_PRESETS.medium.physicalSky, true);
  assert.equal(GRAPHICS_PRESETS.medium.pbrRoad, true);
  assert.ok(GRAPHICS_PRESETS.medium.grassCount >= 3000);
  assert.equal(GRAPHICS_PRESETS.ultra.bloom, true);
  assert.ok(GRAPHICS_PRESETS.ultra.bloomStrength <= 0.18, 'Ultra bloom must stay subtle without white paint glare');
  assert.ok(GRAPHICS_PRESETS.ultra.bloomThreshold >= 1.45, 'Ultra bloom threshold must only bloom true emissives');
  assert.equal(GRAPHICS_PRESETS.ultra.cinemaGrading, true);
  assert.equal(GRAPHICS_PRESETS.ultra.shadowMapSize, 4096);
  assert.ok(GRAPHICS_PRESETS.ultra.shadowFrustum >= 80);
  assert.ok(GRAPHICS_PRESETS.ultra.envMapIntensity >= 1.2);
  assert.ok(GRAPHICS_PRESETS.ultra.drawDistance >= 1200);
  assert.ok(GRAPHICS_PRESETS.ultra.grassCount >= 30000);
});

test('FPS_CAP_PRESETS and computeMinFrameIntervalMs scale battery-saver 30 -> 60 -> 120 FPS cleanly', () => {
  assert.ok(FPS_CAP_PRESETS['30'] && FPS_CAP_PRESETS['60'] && FPS_CAP_PRESETS['120']);
  assert.ok(Math.abs(computeMinFrameIntervalMs('30') - 1000 / 30) < 0.01);
  assert.ok(Math.abs(computeMinFrameIntervalMs('60') - 1000 / 60) < 0.01);
  assert.ok(Math.abs(computeMinFrameIntervalMs('120') - 1000 / 120) < 0.01);
  assert.ok(Math.abs(computeMinFrameIntervalMs('invalid') - 1000 / 120) < 0.01);
  assert.equal(normalizeSettings({ fpsCap: 30 }).fpsCap, '30');
  assert.equal(normalizeSettings({ fpsCap: '999' }).fpsCap, '120');
  assert.ok(WHEEL_FINISH_PRESETS.gold && WHEEL_FINISH_PRESETS.bronze && WHEEL_FINISH_PRESETS.obsidian);
  assert.equal(normalizeSettings({ wheelFinish: 'bronze' }).wheelFinish, 'bronze');
  assert.equal(normalizeSettings({ wheelFinish: 'invalid' }).wheelFinish, 'silver');
  assert.ok(TOUCH_OPACITY_PRESETS.low.opacity < TOUCH_OPACITY_PRESETS.high.opacity);
  assert.equal(normalizeSettings({ touchOpacity: 'high' }).touchOpacity, 'high');
  assert.equal(normalizeSettings({ touchOpacity: 'bogus' }).touchOpacity, 'medium');
  assert.ok(TOUCH_SCALE_PRESETS.compact.scale < TOUCH_SCALE_PRESETS.large.scale);
  assert.equal(normalizeSettings({ touchScale: 'compact' }).touchScale, 'compact');
  assert.equal(normalizeSettings({ touchScale: 'huge' }).touchScale, 'medium');
  assert.equal(normalizeSettings({ compactHud: true }).compactHud, true);
  assert.equal(normalizeSettings({ compactHud: 'yes' }).compactHud, false);
  assert.equal(normalizeSettings({ steeringAssist: true }).steeringAssist, true);
  assert.equal(normalizeSettings({ steeringAssist: 1 }).steeringAssist, false);
  assert.ok(AUDIO_VOLUME_PRESETS.quiet.gain < AUDIO_VOLUME_PRESETS.cinema.gain);
  assert.equal(normalizeSettings({ audioVolume: 'loud' }).audioVolume, 'loud');
  assert.equal(normalizeSettings({ audioVolume: 'invalid' }).audioVolume, 'normal');
});
