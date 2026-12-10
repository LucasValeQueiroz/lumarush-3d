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

/**
 * Pure deterministic rig parameters for real Three.js environment-interacting lights
 * (dual front SpotLights + rear Brake/Reverse PointLight + Amber Turn-Signal spill PointLight).
 */
export function computeEnvironmentLightRig(lightSnap, { weatherId = 'sunny', enabled = true } = {}) {
  if (!enabled || !lightSnap) {
    return {
      headlights: { active: false, intensity: 0, distance: 0, angle: 0.44, penumbra: 0.58, targetZ: 24, targetY: -0.9, color: '#e0f2fe' },
      rear: { active: false, intensity: 0, distance: 0, color: '#ff142c' },
      blinker: { active: false, intensity: 0, distance: 0, offsetX: 0, color: '#ff9500' },
    };
  }

  const hlLevel = lightSnap.headlightLevel ?? 0;
  const isSunset = weatherId === 'sunset';
  const isRain = weatherId === 'rain';
  const envBoost = isRain ? 1.18 : isSunset ? 1.08 : 0.85;

  const headlights =
    hlLevel >= 2
      ? {
          active: true,
          intensity: Math.round(185 * envBoost),
          distance: 135,
          angle: 0.56,
          penumbra: 0.48,
          targetZ: 42,
          targetY: -0.35,
          color: '#ffffff',
        }
      : hlLevel === 1
        ? {
            active: true,
            intensity: Math.round(98 * envBoost),
            distance: 76,
            angle: 0.45,
            penumbra: 0.58,
            targetZ: 24,
            targetY: -0.9,
            color: isSunset ? '#fef3c7' : '#e0f2fe',
          }
        : {
            active: false,
            intensity: 0,
            distance: 0,
            angle: 0.45,
            penumbra: 0.58,
            targetZ: 24,
            targetY: -0.9,
            color: '#e0f2fe',
          };

  const brakeLvl = lightSnap.brakeLevel ?? 0;
  let rear = { active: false, intensity: 0, distance: 0, color: '#ff142c' };
  if (lightSnap.reversing) {
    rear = { active: true, intensity: Math.round(44 * envBoost), distance: 18, color: '#ffffff' };
  } else if (brakeLvl >= 2) {
    rear = { active: true, intensity: Math.round(56 * envBoost), distance: 20, color: '#ff0e24' };
  } else if (brakeLvl === 1) {
    rear = { active: true, intensity: Math.round(36 * envBoost), distance: 16, color: '#ff1830' };
  } else if (hlLevel > 0) {
    rear = { active: true, intensity: Math.round(10 * envBoost), distance: 9, color: '#ff142c' };
  }

  const leftOn = Boolean(lightSnap.leftBlink);
  const rightOn = Boolean(lightSnap.rightBlink);
  let blinker = { active: false, intensity: 0, distance: 0, offsetX: 0, color: '#ff9500' };
  if (leftOn || rightOn) {
    // Driver's LEFT is +X, Driver's RIGHT is -X in car-local space (nose = +Z)
    const offsetX = leftOn && rightOn ? 0 : leftOn ? 1.15 : -1.15;
    blinker = {
      active: true,
      intensity: Math.round((leftOn && rightOn ? 32 : 24) * envBoost),
      distance: 13,
      offsetX,
      color: '#ff9500',
    };
  }

  return { headlights, rear, blinker };
}
