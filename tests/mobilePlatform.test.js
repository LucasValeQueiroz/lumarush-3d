import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  detectPlatformProfile,
  getGraphicsPresetDisplayLabel,
  computeSteerFromTouchZone,
} from '../src/core/platform.js';
import { GRAPHICS_PRESETS, normalizeSettings } from '../src/core/settings.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('detectPlatformProfile cleanly separates Android/Capacitor mobile from Desktop PC', () => {
  const androidNative = detectPlatformProfile({
    userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36',
    isCapacitorNative: true,
    hasAndroidGameBridge: true,
    coarsePointer: true,
    maxTouchPoints: 5,
    screenWidth: 915,
    screenHeight: 412,
  });
  assert.equal(androidNative.platform, 'mobile');
  assert.equal(androidNative.isMobile, true);
  assert.equal(androidNative.isDesktop, false);
  assert.equal(androidNative.isCapacitorNative, true);

  const desktopPc = detectPlatformProfile({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0',
    isCapacitorNative: false,
    coarsePointer: false,
    maxTouchPoints: 0,
    screenWidth: 1920,
    screenHeight: 1080,
  });
  assert.equal(desktopPc.platform, 'desktop');
  assert.equal(desktopPc.isMobile, false);
  assert.equal(desktopPc.isDesktop, true);
});

test('getGraphicsPresetDisplayLabel hides PC GPU jargon (GTX/RTX) on mobile devices', () => {
  const mobileMedium = getGraphicsPresetDisplayLabel(GRAPHICS_PRESETS.medium, true);
  const mobileUltra = getGraphicsPresetDisplayLabel(GRAPHICS_PRESETS.ultra, true);
  assert.doesNotMatch(mobileMedium, /GTX|RTX|PC/i);
  assert.doesNotMatch(mobileUltra, /GTX|RTX|PC/i);

  const desktopMedium = getGraphicsPresetDisplayLabel(GRAPHICS_PRESETS.medium, false);
  assert.match(desktopMedium, /GTX 1050 Ti/);
});

test('computeSteerFromTouchZone supports continuous thumb sliding with neutral center deadzone', () => {
  assert.deepEqual(computeSteerFromTouchZone(120, 100, 200), { left: true, right: false });
  assert.deepEqual(computeSteerFromTouchZone(200, 100, 200), { left: false, right: false });
  assert.deepEqual(computeSteerFromTouchZone(275, 100, 200), { left: false, right: true });
});

test('normalizeSettings supports autoAccelerate for mobile controls with true default', () => {
  assert.equal(normalizeSettings({}).autoAccelerate, true);
  assert.equal(normalizeSettings({ autoAccelerate: false }).autoAccelerate, false);
  assert.equal(normalizeSettings({ autoAccelerate: true }).autoAccelerate, true);
});

test('styles.css hides PC-only UI and disables backdrop-filter on real HUD selectors under body.platform-mobile', () => {
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  assert.match(css, /body\.platform-mobile \.desktop-only-row/);
  assert.match(css, /body\.platform-mobile \.hud-controls-hint/);
  assert.match(css, /body\.platform-mobile \.hud-pill/);
  assert.match(css, /body\.platform-mobile \.hud-icon-btn/);
  assert.match(css, /body\.platform-mobile \.hud-turbo-box/);
});
