import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTiltSteer } from '../src/input/mobileControls.js';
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
