import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTiltSteer,
  computeTiltSteerFromGravity,
  computeWheelDragSteer,
  computeMobilePedalVisualState,
  createHapticsController,
  createTiltSteerController,
  HAPTIC_PATTERNS,
  TILT_SENSITIVITY_PRESETS,
  toggleFullscreenLandscape,
} from '../src/input/mobileControls.js';
import { MOBILE_STEER_MODES, normalizeSettings } from '../src/core/settings.js';

test('computeTiltSteer respects deadzone, 4 screen orientations, and smooth clamping [-1, +1]', () => {
  // Inside deadzone -> strictly 0
  assert.equal(computeTiltSteer({ beta: 2.5, gamma: 0, orientationAngle: 90 }), 0);

  // Landscape-left (90 deg): negative beta tilts left -> positive steerAxis (+left)
  const leftTurn = computeTiltSteer({ beta: -18, gamma: 0, orientationAngle: 90 });
  const rightTurn = computeTiltSteer({ beta: 18, gamma: 0, orientationAngle: 90 });
  assert.ok(leftTurn > 0.35 && leftTurn < 1.0, `expected smooth left steer, got ${leftTurn}`);
  assert.ok(rightTurn < -0.35 && rightTurn > -1.0, `expected smooth right steer, got ${rightTurn}`);
  assert.ok(Math.abs(leftTurn + rightTurn) < 1e-6, 'left/right tilt response must be symmetric');

  // Landscape-right (270 deg): sign inverts automatically so tilting left still steers left
  const leftTurn270 = computeTiltSteer({ beta: 18, gamma: 0, orientationAngle: 270 });
  assert.ok(leftTurn270 > 0.35, `expected +left steer at 270 deg, got ${leftTurn270}`);

  // Portrait (0 deg): gamma controls left/right tilt
  const portraitRight = computeTiltSteer({ beta: 45, gamma: 35, orientationAngle: 0 });
  assert.equal(portraitRight, -1, 'extreme right tilt clamps cleanly to -1');
});

test('settings normalize mobileSteerMode and hapticsEnabled safely', () => {
  assert.ok(MOBILE_STEER_MODES.tilt && MOBILE_STEER_MODES.wheel);
  const s1 = normalizeSettings({ mobileSteerMode: 'tilt', hapticsEnabled: false });
  assert.equal(s1.mobileSteerMode, 'tilt');
  assert.equal(s1.hapticsEnabled, false);

  const sFallback = normalizeSettings({ mobileSteerMode: 'invalid' });
  assert.equal(sFallback.mobileSteerMode, 'buttons');
  assert.equal(sFallback.hapticsEnabled, true);
});

test('createHapticsController fires motorsport patterns with cooldown throttling and mute toggle', () => {
  const calls = [];
  let now = 1000;
  const h = createHapticsController({
    enabled: true,
    minIntervalMs: 65,
    vibrateFn: (p) => calls.push(p),
    nowFn: () => now,
  });

  assert.equal(h.trigger('shift'), true);
  assert.deepEqual(calls[0], HAPTIC_PATTERNS.shift);

  // Within cooldown -> throttled
  now += 20;
  assert.equal(h.trigger('collision'), false);
  assert.equal(calls.length, 1);

  // Past cooldown -> fires cleanly
  now += 80;
  assert.equal(h.trigger('boost'), true);
  assert.deepEqual(calls[1], HAPTIC_PATTERNS.boost);

  // Disabled -> silent
  h.setEnabled(false);
  now += 200;
  assert.equal(h.trigger('takedown'), false);
  assert.equal(calls.length, 2);
});

test('computeWheelDragSteer maps horizontal touch drag cleanly with center deadzone and [-1, +1] clamping', () => {
  assert.equal(computeWheelDragSteer(2, 76), 0, 'tiny thumb jitter stays inside deadzone');
  const left = computeWheelDragSteer(-38, 76);
  const right = computeWheelDragSteer(38, 76);
  assert.ok(left > 0.4 && left < 0.6, `dragging left must produce +left steer, got ${left}`);
  assert.ok(Math.abs(left + right) < 1e-6, 'virtual wheel drag must be symmetric');
  assert.equal(computeWheelDragSteer(-200, 76), 1);
  assert.equal(computeWheelDragSteer(200, 76), -1);
});

test('toggleFullscreenLandscape enters fullscreen + locks landscape and exits cleanly', async () => {
  let entered = false;
  let exited = false;
  let locked = null;
  const mockDoc = {
    fullscreenElement: null,
    documentElement: {
      requestFullscreen: async () => {
        entered = true;
        mockDoc.fullscreenElement = mockDoc.documentElement;
      },
    },
    exitFullscreen: async () => {
      exited = true;
      mockDoc.fullscreenElement = null;
    },
  };
  const mockScr = {
    orientation: {
      lock: async (mode) => {
        locked = mode;
      },
    },
  };

  assert.equal(await toggleFullscreenLandscape(mockDoc, mockScr), true);
  assert.equal(entered, true);
  assert.equal(locked, 'landscape');

  assert.equal(await toggleFullscreenLandscape(mockDoc, mockScr), false);
  assert.equal(exited, true);
});

test('computeMobilePedalVisualState tracks drift gold/super/boost glow tiers and brake highlight', () => {
  assert.deepEqual(computeMobilePedalVisualState({}), { driftTier: 'idle', brakeActive: false });
  assert.equal(computeMobilePedalVisualState({ drifting: true, driftLevel: 1 }).driftTier, 'gold');
  assert.equal(computeMobilePedalVisualState({ drifting: true, driftLevel: 2 }).driftTier, 'super');
  assert.equal(computeMobilePedalVisualState({ boostActive: true }).driftTier, 'boost');
  assert.equal(computeMobilePedalVisualState({ braking: true }).brakeActive, true);
});

test('computeTiltSteer supports zeroOffsetDeg seat calibration and TILT_SENSITIVITY_PRESETS scale monotonically', () => {
  assert.ok(TILT_SENSITIVITY_PRESETS.low.maxTiltDeg > TILT_SENSITIVITY_PRESETS.medium.maxTiltDeg);
  assert.ok(TILT_SENSITIVITY_PRESETS.medium.maxTiltDeg > TILT_SENSITIVITY_PRESETS.high.maxTiltDeg);
  // Holding phone at +10 deg neutral angle with zeroOffsetDeg: 10 yields exact straight-ahead 0!
  assert.equal(computeTiltSteer({ beta: 10, orientationAngle: 90, zeroOffsetDeg: 10 }), 0);
});

test('createTiltSteerController calibrates neutral center angle and switches sensitivity presets', async () => {
  const ctrl = createTiltSteerController({ sensitivity: 'low' });
  await ctrl.setEnabled(true);
  // Simulate holding phone tilted at +12 deg (couch angle), then calibrating center
  ctrl.handleOrientationSample({ beta: 12, gamma: 0 });
  assert.equal(ctrl.calibrateCenter(), 12);
  assert.equal(ctrl.getZeroOffsetDeg(), 12);
  ctrl.handleOrientationSample({ beta: 12, gamma: 0 });
  assert.equal(ctrl.getSteerAxis(), 0, 'calibrated neutral posture must steer straight ahead');

  assert.equal(ctrl.setSensitivity('high'), 'high');
  assert.equal(normalizeSettings({ tiltSensitivity: 'high' }).tiltSensitivity, 'high');
  assert.equal(normalizeSettings({ tiltSensitivity: 'bogus' }).tiltSensitivity, 'medium');
});

test('index.html organizes settings drawer into 4 touch-friendly tabs (garage, track, graphics, mobile)', async () => {
  const fs = await import('node:fs');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="settings-tabs-bar"/);
  for (const tab of ['garage', 'track', 'graphics', 'mobile']) {
    assert.match(html, new RegExp(`data-tab="${tab}"`));
    assert.match(html, new RegExp(`data-settings-tab="${tab}"`));
  }
});

test('main.js resets HUD telemetry immediately on startNewRace and prevents finishOverlay/settings overlap', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(src, /if \(timeValueEl\) timeValueEl\.textContent = '00:00\.0'/);
  assert.match(src, /if \(speedValueEl\) speedValueEl\.textContent = '0'/);
  assert.match(src, /function openSettingsPause\(\)[\s\S]{0,360}finishOverlay\.classList\.add\('hidden'\)/);
});

test('computeTiltSteerFromGravity & devicemotion fallback steer accurately when deviceorientation is absent', async () => {
  const left = computeTiltSteerFromGravity({ ax: 0, ay: 3.5, az: 9.1, orientationAngle: 90 });
  const right = computeTiltSteerFromGravity({ ax: 0, ay: -3.5, az: 9.1, orientationAngle: 90 });
  assert.ok(left > 0.35 && left < 1.0, `expected left steer from gravity tilt, got ${left}`);
  assert.ok(right < -0.35 && right > -1.0, `expected right steer from gravity tilt, got ${right}`);
  assert.ok(Math.abs(left + right) < 1e-6);

  const ctrl = createTiltSteerController({ sensitivity: 'medium' });
  await ctrl.setEnabled(true);
  ctrl.handleMotionSample({ accelerationIncludingGravity: { x: 0, y: 4.0, z: 8.9 } });
  assert.ok(ctrl.getSteerAxis() > 0.1, 'devicemotion fallback must drive tiltSteerController when orientation is absent');

  const fs = await import('node:fs');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="mobile-act-steer-mode"/);
  assert.match(html, /id="touch-tilt-gauge"/);
});
