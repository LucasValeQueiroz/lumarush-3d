/**
 * Standard Web Gamepad API manager for Xbox, PlayStation (DualSense/DS4),
 * Switch Pro, and Bluetooth/USB mobile & PC controllers.
 *
 * Pure polling logic is separated (`mapGamepadState`) so it can be unit-tested
 * directly in Node without browser globals.
 */

const STICK_DEADZONE = 0.14;
const TRIGGER_DEADZONE = 0.08;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function applyStickDeadzone(raw) {
  if (Math.abs(raw) <= STICK_DEADZONE) return 0;
  const sign = raw > 0 ? 1 : -1;
  const norm = (Math.abs(raw) - STICK_DEADZONE) / (1 - STICK_DEADZONE);
  // Subtle precision curve: silky minor corrections near center, full lock at edge
  return sign * clamp(norm * 0.65 + norm * norm * 0.35, 0, 1);
}

function readButtonValue(gp, idx) {
  const b = gp?.buttons?.[idx];
  if (!b) return 0;
  if (typeof b === 'number') return b;
  if (typeof b.value === 'number' && b.value > 0) return b.value;
  return b.pressed ? 1 : 0;
}

function isPressed(gp, idx, threshold = 0.35) {
  return readButtonValue(gp, idx) >= threshold;
}

/**
 * Maps a raw standard W3C Gamepad snapshot to LumaRush 3D driving controls +
 * edge-triggered action buttons.
 *
 * Note on steering sign: in `physics.js`, `+1` = steer LEFT, `-1` = steer RIGHT.
 * On W3C Standard Gamepads, `axes[0] < 0` is LEFT and `axes[0] > 0` is RIGHT,
 * so we negate `axes[0]`.
 */
export function mapGamepadState(gp) {
  if (!gp) {
    return {
      connected: false,
      forward: false,
      backward: false,
      left: false,
      right: false,
      drift: false,
      throttle: 0,
      brake: 0,
      steerAxis: 0,
      cameraBtn: false,
      hornBtn: false,
      realignBtn: false,
      startBtn: false,
    };
  }

  const rawStickX = typeof gp.axes?.[0] === 'number' ? gp.axes[0] : 0;
  const analogSteer = -applyStickDeadzone(rawStickX) || 0; // +1 left, -1 right
  const dpadLeft = isPressed(gp, 14);
  const dpadRight = isPressed(gp, 15);
  const steerAxis = dpadLeft ? 1 : dpadRight ? -1 : analogSteer;

  const rt = readButtonValue(gp, 7); // RT / R2
  const lt = readButtonValue(gp, 6); // LT / L2
  const btnA = isPressed(gp, 0);     // A / Cross
  const btnB = isPressed(gp, 1);     // B / Circle
  const btnX = isPressed(gp, 2);     // X / Square
  const btnY = isPressed(gp, 3);     // Y / Triangle
  const btnLB = isPressed(gp, 4);    // LB / L1
  const btnRB = isPressed(gp, 5);    // RB / R1
  const btnBack = isPressed(gp, 8);  // View / Share / Select
  const btnStart = isPressed(gp, 9); // Menu / Options / Start
  const btnL3 = isPressed(gp, 10);   // Left Stick Click

  const throttle = btnA ? 1 : rt > TRIGGER_DEADZONE ? clamp((rt - TRIGGER_DEADZONE) / (1 - TRIGGER_DEADZONE), 0, 1) : 0;
  const brake = btnX ? 1 : lt > TRIGGER_DEADZONE ? clamp((lt - TRIGGER_DEADZONE) / (1 - TRIGGER_DEADZONE), 0, 1) : 0;

  return {
    connected: true,
    forward: throttle > 0.05,
    backward: brake > 0.05,
    left: steerAxis > 0.25,
    right: steerAxis < -0.25,
    drift: btnB || btnRB,
    throttle,
    brake,
    steerAxis,
    cameraBtn: btnY,
    hornBtn: btnLB || btnL3,
    realignBtn: btnBack,
    startBtn: btnStart,
  };
}

/**
 * Merges keyboard/touch input with a Gamepad snapshot so either device works
 * seamlessly without fighting each other.
 */
export function mergeDriveInput(baseInput, padState) {
  if (!padState || !padState.connected) return baseInput;
  const digitalSteer = (baseInput.left ? 1 : 0) - (baseInput.right ? 1 : 0);
  return {
    forward: Boolean(baseInput.forward || padState.forward),
    backward: Boolean(baseInput.backward || padState.backward),
    left: Boolean(baseInput.left || padState.left),
    right: Boolean(baseInput.right || padState.right),
    drift: Boolean(baseInput.drift || padState.drift),
    throttle: baseInput.forward ? 1 : padState.throttle,
    brake: baseInput.backward ? 1 : padState.brake,
    steerAxis: digitalSteer !== 0 ? digitalSteer : padState.steerAxis,
  };
}

/**
 * Creates a live browser Gamepad manager supporting up to 2 controllers
 * (P1 = pad 0, P2 = pad 1 in Split-Screen) + safe dual-rumble haptics.
 */
export function createGamepadManager(callbacks = {}) {
  const onStatusChange = callbacks.onStatusChange ?? (() => {});
  const prevButtons = [
    { cameraBtn: false, hornBtn: false, realignBtn: false, startBtn: false },
    { cameraBtn: false, hornBtn: false, realignBtn: false, startBtn: false },
  ];
  let lastConnectedCount = -1;
  let lastRumbleAt = [0, 0];

  function getConnectedPads() {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return [];
    }
    const raw = navigator.getGamepads();
    if (!raw) return [];
    const list = [];
    for (let i = 0; i < raw.length; i++) {
      if (raw[i] && raw[i].connected) {
        list.push(raw[i]);
      }
    }
    return list;
  }

  function poll(slotIndex = 0) {
    const pads = getConnectedPads();
    if (pads.length !== lastConnectedCount) {
      lastConnectedCount = pads.length;
      onStatusChange({
        count: pads.length,
        names: pads.map((p) => p.id || 'Gamepad'),
      });
    }

    const gp = pads[slotIndex] ?? null;
    const mapped = mapGamepadState(gp);
    const prev = prevButtons[slotIndex] || prevButtons[0];

    const edges = {
      cameraPressed: mapped.cameraBtn && !prev.cameraBtn,
      hornPressed: mapped.hornBtn && !prev.hornBtn,
      realignPressed: mapped.realignBtn && !prev.realignBtn,
      startPressed: mapped.startBtn && !prev.startBtn,
    };

    prev.cameraBtn = mapped.cameraBtn;
    prev.hornBtn = mapped.hornBtn;
    prev.realignBtn = mapped.realignBtn;
    prev.startBtn = mapped.startBtn;

    return { ...mapped, ...edges };
  }

  function rumble(slotIndex = 0, strongMagnitude = 0.5, weakMagnitude = 0.35, durationMs = 120) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - (lastRumbleAt[slotIndex] || 0) < Math.min(85, durationMs * 0.65)) return;
    const pads = getConnectedPads();
    const gp = pads[slotIndex];
    const actuator = gp?.vibrationActuator;
    if (!actuator || typeof actuator.playEffect !== 'function') return;
    lastRumbleAt[slotIndex] = now;
    try {
      actuator.playEffect('dual-rumble', {
        startDelay: 0,
        duration: durationMs,
        strongMagnitude: clamp(strongMagnitude, 0, 1),
        weakMagnitude: clamp(weakMagnitude, 0, 1),
      });
    } catch {
      // Ignore browsers that reject dual-rumble calls
    }
  }

  return { poll, rumble, getConnectedPads };
}
