import test from 'node:test';
import assert from 'node:assert/strict';
import { mapGamepadState, mergeDriveInput } from '../src/input/gamepadInput.js';

function makeFakeGamepad(overrides = {}) {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  if (overrides.buttons) {
    for (const [idx, val] of Object.entries(overrides.buttons)) {
      buttons[Number(idx)] = typeof val === 'number' ? { pressed: val > 0.5, value: val } : val;
    }
  }
  return {
    connected: true,
    axes: overrides.axes ?? [0, 0, 0, 0],
    buttons,
  };
}

test('mapGamepadState applies stick deadzone and maps left/right steering accurately', () => {
  // Within deadzone -> zero steer
  const idle = mapGamepadState(makeFakeGamepad({ axes: [0.08, 0, 0, 0] }));
  assert.equal(idle.connected, true);
  assert.equal(idle.steerAxis, 0);
  assert.equal(idle.left, false);
  assert.equal(idle.right, false);

  // Full left stick (-1) -> +1 steerAxis (left in physics.js)
  const fullLeft = mapGamepadState(makeFakeGamepad({ axes: [-1.0, 0, 0, 0] }));
  assert.ok(fullLeft.steerAxis > 0.99);
  assert.equal(fullLeft.left, true);
  assert.equal(fullLeft.right, false);

  // Half right stick (+0.57) -> smooth negative analog steerAxis
  const halfRight = mapGamepadState(makeFakeGamepad({ axes: [0.57, 0, 0, 0] }));
  assert.ok(halfRight.steerAxis < -0.3 && halfRight.steerAxis > -0.7);
});

test('mapGamepadState maps analog triggers, drift, camera, horn, realign, and start buttons', () => {
  const gp = makeFakeGamepad({
    buttons: {
      7: 0.75, // RT analog throttle
      6: 0.5,  // LT analog brake
      1: 1,    // B / Circle -> Drift
      3: 1,    // Y / Triangle -> Camera
      4: 1,    // LB -> Horn
      8: 1,    // View/Share -> Realign
      9: 1,    // Start -> Start Race
    },
  });
  const state = mapGamepadState(gp);
  assert.equal(state.forward, true);
  assert.ok(state.throttle > 0.6 && state.throttle < 0.85);
  assert.equal(state.backward, true);
  assert.ok(state.brake > 0.35 && state.brake < 0.6);
  assert.equal(state.drift, true);
  assert.equal(state.cameraBtn, true);
  assert.equal(state.hornBtn, true);
  assert.equal(state.realignBtn, true);
  assert.equal(state.startBtn, true);
});

test('mergeDriveInput lets keyboard and gamepad coexist smoothly without conflict', () => {
  const kb = { forward: false, backward: false, left: false, right: false, drift: false };
  const pad = mapGamepadState(makeFakeGamepad({ axes: [-0.8, 0, 0, 0], buttons: { 0: 1, 5: 1 } }));
  const merged = mergeDriveInput(kb, pad);

  assert.equal(merged.forward, true);
  assert.equal(merged.throttle, 1);
  assert.equal(merged.drift, true);
  assert.ok(merged.steerAxis > 0.5);

  // Keyboard digital right overrides idle/left stick cleanly
  const kbRight = { forward: true, backward: false, left: false, right: true, drift: false };
  const mergedKb = mergeDriveInput(kbRight, pad);
  assert.equal(mergedKb.steerAxis, -1);
});
