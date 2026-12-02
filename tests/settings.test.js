import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAR_PRESETS,
  GRAPHICS_PRESETS,
  DIFFICULTY_PRESETS,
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
  const clean = normalizeSettings({ carPreset: 'unknown', graphics: 'ultra-99', difficulty: null });
  assert.deepEqual(clean, DEFAULT_SETTINGS);
});

test('saveSettings and loadSettings round-trip valid customization choices', () => {
  const storage = createMemoryStorage();
  const custom = { carPreset: 'coral', graphics: 'medium', difficulty: 'kids' };

  saveSettings(custom, storage);
  const loaded = loadSettings(storage);

  assert.deepEqual(loaded, custom);
  assert.ok(CAR_PRESETS[loaded.carPreset]);
  assert.ok(GRAPHICS_PRESETS[loaded.graphics]);
  assert.ok(DIFFICULTY_PRESETS[loaded.difficulty]);
});
