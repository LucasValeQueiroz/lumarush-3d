/**
 * Pure automotive lighting state machine for the Luma701:
 * - Left / Right Turn Signals (Q / E) with authentic steering auto-cancel
 * - 4-Way Hazard Flashers (X)
 * - Headlights (L): Auto (Rain/Sunset) / Low Beam / High Beam / Off
 * - Brake Lights (normal + emergency hard-brake) & White Reverse Lights
 * - Exact 1.5 Hz automotive flasher clock with mechanical relay tick/tock edge events
 */

export const HEADLIGHT_MODES = ['auto', 'low', 'high', 'off'];
const FLASHER_PERIOD_SEC = 1 / 1.5; // Authentic 90 flashes/min (1.5 Hz) automotive flasher

export function createVehicleLightsState() {
  return {
    headlightMode: 'auto', // 'auto' | 'low' | 'high' | 'off'
    turnSignal: 0, // -1 = left, 0 = off, +1 = right
    hazard: false,
    armedAutoCancel: false,
    blinkTimer: 0,
    prevBlinkOn: false,
  };
}

export function toggleLeftTurn(lights) {
  lights.hazard = false;
  lights.turnSignal = lights.turnSignal === -1 ? 0 : -1;
  lights.armedAutoCancel = false;
  lights.blinkTimer = 0;
  lights.prevBlinkOn = false;
  return lights.turnSignal;
}

export function toggleRightTurn(lights) {
  lights.hazard = false;
  lights.turnSignal = lights.turnSignal === 1 ? 0 : 1;
  lights.armedAutoCancel = false;
  lights.blinkTimer = 0;
  lights.prevBlinkOn = false;
  return lights.turnSignal;
}

export function toggleHazard(lights) {
  lights.hazard = !lights.hazard;
  if (lights.hazard) {
    lights.turnSignal = 0;
    lights.armedAutoCancel = false;
  }
  lights.blinkTimer = 0;
  lights.prevBlinkOn = false;
  return lights.hazard;
}

export function cycleHeadlights(lights) {
  const idx = HEADLIGHT_MODES.indexOf(lights.headlightMode);
  lights.headlightMode = HEADLIGHT_MODES[(idx + 1) % HEADLIGHT_MODES.length];
  return lights.headlightMode;
}

export function stepVehicleLights(
  lights,
  { dt = 1 / 60, steerInput = 0, weatherId = 'sunny', braking = false, hardBraking = false, reversing = false } = {},
) {
  const safeDt = Math.max(0, Math.min(0.1, dt));

  // Steering auto-cancel: in physics.js steerInput > 0 is LEFT, steerInput < 0 is RIGHT
  if (!lights.hazard && lights.turnSignal !== 0) {
    const turningSignaledWay =
      (lights.turnSignal === -1 && steerInput > 0.35) ||
      (lights.turnSignal === 1 && steerInput < -0.35);
    if (turningSignaledWay) {
      lights.armedAutoCancel = true;
    } else if (lights.armedAutoCancel && Math.abs(steerInput) < 0.12) {
      lights.turnSignal = 0;
      lights.armedAutoCancel = false;
    }
  }

  const anyFlasherActive = lights.hazard || lights.turnSignal !== 0;
  let blinkOn = false;
  let relayTick = null;

  if (anyFlasherActive) {
    const phase = (lights.blinkTimer % FLASHER_PERIOD_SEC) / FLASHER_PERIOD_SEC;
    blinkOn = phase < 0.52;
    if (blinkOn !== lights.prevBlinkOn) {
      relayTick = blinkOn ? 'tick' : 'tock';
    }
    lights.prevBlinkOn = blinkOn;
    lights.blinkTimer += safeDt;
  } else {
    lights.blinkTimer = 0;
    lights.prevBlinkOn = false;
  }

  let headlightLevel = 0; // 0 = off, 1 = low beam, 2 = high beam
  if (lights.headlightMode === 'high') {
    headlightLevel = 2;
  } else if (lights.headlightMode === 'low') {
    headlightLevel = 1;
  } else if (lights.headlightMode === 'auto') {
    headlightLevel = weatherId === 'rain' || weatherId === 'sunset' ? 1 : 0;
  }

  const leftBlink = blinkOn && (lights.hazard || lights.turnSignal === -1);
  const rightBlink = blinkOn && (lights.hazard || lights.turnSignal === 1);
  const brakeLevel = hardBraking ? 2 : braking ? 1 : 0;

  return {
    headlightMode: lights.headlightMode,
    headlightLevel,
    drlOn: true,
    leftSignalActive: lights.hazard || lights.turnSignal === -1,
    rightSignalActive: lights.hazard || lights.turnSignal === 1,
    leftBlink,
    rightBlink,
    hazard: lights.hazard,
    brakeLevel,
    reversing: Boolean(reversing),
    relayTick,
  };
}
