/**
 * Mobile Steering & Ergonomics Controller (LumaRush 3D):
 * - Smooth 4-orientation gyroscope tilt steering (`computeTiltSteer`) with deadzone & quadratic curve.
 * - Safe iOS 13+ permission request & headless Node compatibility.
 */

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export const TILT_SENSITIVITY_PRESETS = {
  low: { id: 'low', label: 'Suave', maxTiltDeg: 34, deadzoneDeg: 4.5 },
  medium: { id: 'medium', label: 'Normal', maxTiltDeg: 26, deadzoneDeg: 3.5 },
  high: { id: 'high', label: 'Pro (GT3)', maxTiltDeg: 19, deadzoneDeg: 2.5 },
};

/**
 * Pure helper converting DeviceOrientationEvent angles (`beta`, `gamma`) + screen
 * orientation (`0`, `90`, `-90`/`270`, `180`) into a smooth analog steering axis
 * in `[-1, +1]` where `+1` = full left steer and `-1` = full right steer.
 * Supports `zeroOffsetDeg` couch/seat calibration!
 */
export function computeTiltSteer({
  beta = 0,
  gamma = 0,
  orientationAngle = 90,
  deadzoneDeg = 3.5,
  maxTiltDeg = 28,
  zeroOffsetDeg = 0,
} = {}) {
  const angle = ((Number(orientationAngle) || 0) % 360 + 360) % 360;
  let tiltRightDeg = 0;

  if (angle === 90) {
    // Landscape-left (home/charge port on right): tilting phone left yields negative beta
    tiltRightDeg = Number(beta) || 0;
  } else if (angle === 270) {
    // Landscape-right (home/charge port on left): beta sign is inverted
    tiltRightDeg = -(Number(beta) || 0);
  } else if (angle === 180) {
    // Portrait upside-down
    tiltRightDeg = -(Number(gamma) || 0);
  } else {
    // Portrait upright (0 deg): tilting phone right yields positive gamma
    tiltRightDeg = Number(gamma) || 0;
  }

  tiltRightDeg -= Number(zeroOffsetDeg) || 0;

  const absTilt = Math.abs(tiltRightDeg);
  if (absTilt <= deadzoneDeg) return 0;

  const span = Math.max(1, maxTiltDeg - deadzoneDeg);
  const norm = clamp((absTilt - deadzoneDeg) / span, 0, 1);
  // Subtle quadratic-blended curve for fine center stability + crisp hairpin lock
  const curved = norm * (0.45 + 0.55 * norm);
  // Game convention: +1 = left steer, -1 = right steer
  return clamp((tiltRightDeg > 0 ? -1 : 1) * curved, -1, 1);
}

/**
 * Pure gravity-vector fallback (`DeviceMotionEvent.accelerationIncludingGravity`)
 * for Android Chrome / WebViews where `deviceorientation` reports null or is unavailable.
 */
export function computeTiltSteerFromGravity({
  ax = 0,
  ay = 0,
  az = -9.81,
  orientationAngle = 90,
  deadzoneDeg = 3.5,
  maxTiltDeg = 28,
  zeroOffsetDeg = 0,
} = {}) {
  const angle = ((Number(orientationAngle) || 0) % 360 + 360) % 360;
  const gx = Number(ax) || 0;
  const gy = Number(ay) || 0;
  const gz = Number(az) || 0;
  const radToDeg = 180 / Math.PI;
  let tiltRightDeg = 0;
  if (angle === 90) {
    tiltRightDeg = Math.atan2(-gy, Math.hypot(gx, gz) || 1) * radToDeg;
  } else if (angle === 270) {
    tiltRightDeg = Math.atan2(gy, Math.hypot(gx, gz) || 1) * radToDeg;
  } else if (angle === 180) {
    tiltRightDeg = Math.atan2(-gx, Math.hypot(gy, gz) || 1) * radToDeg;
  } else {
    tiltRightDeg = Math.atan2(gx, Math.hypot(gy, gz) || 1) * radToDeg;
  }
  tiltRightDeg -= Number(zeroOffsetDeg) || 0;
  const absTilt = Math.abs(tiltRightDeg);
  if (absTilt <= deadzoneDeg) return 0;
  const span = Math.max(1, maxTiltDeg - deadzoneDeg);
  const norm = clamp((absTilt - deadzoneDeg) / span, 0, 1);
  const curved = norm * (0.45 + 0.55 * norm);
  return clamp((tiltRightDeg > 0 ? -1 : 1) * curved, -1, 1);
}

/**
 * Browser controller listening to `deviceorientation` when tilt steering is active.
 */
export function createTiltSteerController({ sensitivity = 'medium' } = {}) {
  let enabled = false;
  let steerAxis = 0;
  let smoothAxis = 0;
  let listening = false;
  let zeroOffsetDeg = 0;
  let lastRawTiltDeg = 0;
  let lastOrientationAt = 0;
  let activePreset = TILT_SENSITIVITY_PRESETS[sensitivity] || TILT_SENSITIVITY_PRESETS.medium;

  function getScreenAngle() {
    if (typeof window === 'undefined') return 90;
    if (window.screen?.orientation && typeof window.screen.orientation.angle === 'number') {
      return window.screen.orientation.angle;
    }
    if (typeof window.orientation === 'number') {
      return window.orientation;
    }
    return window.innerWidth >= window.innerHeight ? 90 : 0;
  }

  function extractRawTiltDeg(beta, gamma, angle) {
    const a = ((Number(angle) || 0) % 360 + 360) % 360;
    if (a === 90) return Number(beta) || 0;
    if (a === 270) return -(Number(beta) || 0);
    if (a === 180) return -(Number(gamma) || 0);
    return Number(gamma) || 0;
  }

  function handleOrientationSample(e) {
    if (!enabled) return;
    if (e.beta == null && e.gamma == null) return;
    lastOrientationAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const angle = getScreenAngle();
    lastRawTiltDeg = extractRawTiltDeg(e.beta ?? 0, e.gamma ?? 0, angle);
    const raw = computeTiltSteer({
      beta: e.beta ?? 0,
      gamma: e.gamma ?? 0,
      orientationAngle: angle,
      deadzoneDeg: activePreset.deadzoneDeg,
      maxTiltDeg: activePreset.maxTiltDeg,
      zeroOffsetDeg,
    });
    smoothAxis += (raw - smoothAxis) * 0.35;
    steerAxis = Math.abs(smoothAxis) < 0.01 ? 0 : smoothAxis;
  }

  function handleMotionSample(e) {
    if (!enabled) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - lastOrientationAt < 250) return;
    const g = e?.accelerationIncludingGravity;
    if (!g || (g.x == null && g.y == null)) return;
    const angle = getScreenAngle();
    const radToDeg = 180 / Math.PI;
    const gx = Number(g.x) || 0;
    const gy = Number(g.y) || 0;
    const gz = Number(g.z) || 0;
    const a = ((Number(angle) || 0) % 360 + 360) % 360;
    lastRawTiltDeg =
      a === 90
        ? Math.atan2(-gy, Math.hypot(gx, gz) || 1) * radToDeg
        : a === 270
          ? Math.atan2(gy, Math.hypot(gx, gz) || 1) * radToDeg
          : a === 180
            ? Math.atan2(-gx, Math.hypot(gy, gz) || 1) * radToDeg
            : Math.atan2(gx, Math.hypot(gy, gz) || 1) * radToDeg;
    const raw = computeTiltSteerFromGravity({
      ax: gx,
      ay: gy,
      az: gz,
      orientationAngle: angle,
      deadzoneDeg: activePreset.deadzoneDeg,
      maxTiltDeg: activePreset.maxTiltDeg,
      zeroOffsetDeg,
    });
    smoothAxis += (raw - smoothAxis) * 0.35;
    steerAxis = Math.abs(smoothAxis) < 0.01 ? 0 : smoothAxis;
  }

  function onDeviceOrientation(e) {
    handleOrientationSample(e);
  }

  function onDeviceMotion(e) {
    handleMotionSample(e);
  }

  function setSensitivity(presetId) {
    activePreset = TILT_SENSITIVITY_PRESETS[presetId] || TILT_SENSITIVITY_PRESETS.medium;
    return activePreset.id;
  }

  function calibrateCenter() {
    zeroOffsetDeg = lastRawTiltDeg;
    smoothAxis = 0;
    steerAxis = 0;
    return zeroOffsetDeg;
  }

  async function setEnabled(flag) {
    enabled = Boolean(flag);
    if (!enabled) {
      steerAxis = 0;
      smoothAxis = 0;
      return true;
    }
    if (typeof window === 'undefined') return false;
    if (
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function'
    ) {
      try {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') {
          enabled = false;
          return false;
        }
      } catch {
        enabled = false;
        return false;
      }
    }
    if (!listening) {
      window.addEventListener('deviceorientation', onDeviceOrientation, { passive: true });
      window.addEventListener('devicemotion', onDeviceMotion, { passive: true });
      listening = true;
    }
    return true;
  }

  function getSteerAxis() {
    return enabled ? steerAxis : 0;
  }

  function dispose() {
    if (listening && typeof window !== 'undefined') {
      window.removeEventListener('deviceorientation', onDeviceOrientation);
      window.removeEventListener('devicemotion', onDeviceMotion);
      listening = false;
    }
  }

  return {
    setEnabled,
    setSensitivity,
    calibrateCenter,
    getZeroOffsetDeg: () => zeroOffsetDeg,
    handleOrientationSample,
    handleMotionSample,
    getSteerAxis,
    dispose,
  };
}

/**
 * Tactile motorsport vibration patterns (ms) for mobile devices (`navigator.vibrate`).
 */
export const HAPTIC_PATTERNS = {
  curb: 8,
  shift: 12,
  drift: 16,
  boost: [28, 22, 42],
  landing: [35, 18, 24],
  collision: [45, 25, 35],
  checkpoint: [18, 16, 18],
  takedown: [55, 25, 70],
};

/**
 * Cooldown-throttled mobile haptics controller (100% crash-free on desktop & iOS).
 */
export function createHapticsController({
  enabled = true,
  minIntervalMs = 65,
  vibrateFn = null,
  nowFn = () => Date.now(),
} = {}) {
  let isEnabled = Boolean(enabled);
  let lastTriggerMs = -1e9;

  function setEnabled(flag) {
    isEnabled = Boolean(flag);
  }

  function trigger(eventKey) {
    if (!isEnabled) return false;
    const pattern = HAPTIC_PATTERNS[eventKey];
    if (!pattern) return false;
    const now = nowFn();
    if (now - lastTriggerMs < minIntervalMs) return false;

    const fn =
      typeof vibrateFn === 'function'
        ? vibrateFn
        : typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
          ? (p) => navigator.vibrate(p)
          : null;
    if (!fn) return false;

    lastTriggerMs = now;
    try {
      fn(pattern);
      return true;
    } catch {
      return false;
    }
  }

  return { setEnabled, trigger, isEnabled: () => isEnabled };
}

/**
 * Pure helper converting horizontal touch drag (`deltaX` px) on the virtual steering wheel
 * into a smooth analog steering axis in `[-1, +1]` (`+1` = left, `-1` = right).
 */
export function computeWheelDragSteer(deltaX, maxDragPx = 76) {
  const safeMax = Math.max(20, Number(maxDragPx) || 76);
  const raw = clamp(-(Number(deltaX) || 0) / safeMax, -1, 1);
  if (Math.abs(raw) < 0.05) return 0;
  const sign = Math.sign(raw);
  const mag = (Math.abs(raw) - 0.05) / 0.95;
  return clamp(sign * mag, -1, 1);
}

/**
 * Interactive touch-drag Virtual GT-RS Steering Wheel controller for mobile devices.
 */
export function createVirtualWheelController({ wheelEl = null, rimEl = null, maxDragPx = 76 } = {}) {
  let steerAxis = 0;
  let activePointerId = null;
  let originX = 0;

  function applyVisual() {
    if (rimEl) {
      rimEl.style.transform = `rotate(${(-steerAxis * 65).toFixed(1)}deg)`;
    }
  }

  function reset() {
    activePointerId = null;
    steerAxis = 0;
    applyVisual();
  }

  if (wheelEl && typeof wheelEl.addEventListener === 'function') {
    wheelEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      activePointerId = e.pointerId;
      originX = e.clientX;
      steerAxis = 0;
      wheelEl.setPointerCapture?.(e.pointerId);
      applyVisual();
    });
    wheelEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activePointerId) return;
      e.preventDefault();
      steerAxis = computeWheelDragSteer(e.clientX - originX, maxDragPx);
      applyVisual();
    });
    wheelEl.addEventListener('pointerup', (e) => {
      if (e.pointerId !== activePointerId) return;
      reset();
    });
    wheelEl.addEventListener('pointercancel', (e) => {
      if (e.pointerId !== activePointerId) return;
      reset();
    });
  }

  return {
    getSteerAxis: () => steerAxis,
    reset,
  };
}

/**
 * One-tap Fullscreen + Landscape Orientation Lock helper for mobile & desktop immersion.
 */
export async function toggleFullscreenLandscape(
  doc = typeof document !== 'undefined' ? document : null,
  scr = typeof screen !== 'undefined' ? screen : null,
) {
  if (!doc) return false;
  const activeEl = doc.fullscreenElement || doc.webkitFullscreenElement || null;
  if (activeEl) {
    try {
      const exitFn = doc.exitFullscreen || doc.webkitExitFullscreen;
      if (typeof exitFn === 'function') await exitFn.call(doc);
    } catch {
      // ignore exit rejection
    }
    return false;
  }

  const rootEl = doc.documentElement;
  const reqFn = rootEl?.requestFullscreen || rootEl?.webkitRequestFullscreen;
  if (typeof reqFn === 'function') {
    try {
      await reqFn.call(rootEl);
    } catch {
      return false;
    }
  } else {
    return false;
  }

  try {
    if (scr?.orientation && typeof scr.orientation.lock === 'function') {
      await scr.orientation.lock('landscape');
    }
  } catch {
    // Orientation lock is optional on desktop & iOS Safari
  }
  return true;
}

/**
 * Pure helper computing tactile visual feedback classes for mobile touch pedals
 * (glowing gold/cyan Drift/Nitro readiness + brake active highlight).
 */
export function computeMobilePedalVisualState({
  drifting = false,
  driftLevel = 0,
  boostActive = false,
  braking = false,
} = {}) {
  const driftTier = boostActive ? 'boost' : drifting && driftLevel >= 2 ? 'super' : drifting && driftLevel >= 1 ? 'gold' : 'idle';
  return {
    driftTier,
    brakeActive: Boolean(braking),
  };
}
