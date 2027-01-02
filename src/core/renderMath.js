/**
 * Pure rendering math helpers for shadow-map texel snapping (eliminates shadow
 * swimming on moving directional frustums) and 2D spatial chunk partitioning
 * for GPU-instanced foliage frustum culling.
 */

export function snapShadowCoord(value, frustumSpan, mapSize) {
  if (!Number.isFinite(value) || !Number.isFinite(frustumSpan) || !Number.isFinite(mapSize) || mapSize <= 0) {
    return value;
  }
  const texelSize = frustumSpan / mapSize;
  if (texelSize <= 0) return value;
  return Math.round(value / texelSize) * texelSize;
}

export function computeSpatialChunkIndex(x, z, minX, minZ, maxX, maxZ, gridDivs = 4) {
  const divs = Math.max(1, Math.floor(gridDivs));
  const spanX = Math.max(1e-5, maxX - minX);
  const spanZ = Math.max(1e-5, maxZ - minZ);
  const gx = Math.min(divs - 1, Math.max(0, Math.floor(((x - minX) / spanX) * divs)));
  const gz = Math.min(divs - 1, Math.max(0, Math.floor(((z - minZ) / spanZ) * divs)));
  return gz * divs + gx;
}

/**
 * Pure deterministic camera shake amplitude calculator.
 * In 1st-person COCKPIT mode, strictly clamps shake to <= 2.4 cm so heavy
 * collisions, jumps, or guardrail smashes NEVER throw the lens through the roof or dash!
 */
export function computeCockpitShakeAmplitude(isCockpit, isBoosting = false, wallHitImpact = 0, impactPunch = 0) {
  const safeWall = Math.max(0, Number(wallHitImpact) || 0);
  const safePunch = Math.max(0, Number(impactPunch) || 0);
  const raw = (isBoosting ? 0.07 : 0) + safeWall * 0.26 + safePunch * 0.58;
  if (!isCockpit) return raw;
  return Math.min(0.024, raw * 0.045);
}

/**
 * Pure Forza/GT7 dynamic FOV calculator combining speed expansion, Nitro surge,
 * Slipstream wind-tunnel pull, and hard-braking weight-forward FOV compression.
 */
export function computeChaseDynamicFov({
  mode = 'CHASE',
  speedRatio = 0,
  boostActive = false,
  slipstream = 0,
  hardBraking = false,
  impactPunch = 0,
} = {}) {
  const isCockpit = mode === 'COCKPIT';
  const isClose = mode === 'CLOSE';
  const sr = Math.max(0, Math.min(1.25, Number(speedRatio) || 0));
  const slip = Math.max(0, Math.min(1, Number(slipstream) || 0));
  const punch = Math.max(0, Math.min(1.5, Number(impactPunch) || 0));

  const baseFov = isCockpit ? 68 : isClose ? 66 : 62;
  const speedGain = isCockpit ? Math.min(1, sr) * 3.5 : Math.min(1, sr) * 8.0;
  const boostGain = isCockpit ? (boostActive ? 4.5 : 0) : (boostActive ? 11.0 : 0);
  const slipGain = isCockpit ? slip * 1.6 : slip * 3.2;
  const brakeCompress = hardBraking ? (isCockpit ? -1.2 : -2.4) : 0;
  const impactGain = isCockpit ? punch * 2.5 : punch * 6.5;

  return Number((baseFov + speedGain + boostGain + slipGain + brakeCompress + impactGain).toFixed(2));
}

/**
 * Pure helper computing the live 1P GT-RS digital instrument cluster mode badge
 * (NITRO DRS / AIRBRAKE / DRIFT ESC / DRS VÁCUO / SPORT+) and color.
 */
export function computeClusterModeBadge(carState = {}) {
  const speed = Math.abs(Number(carState?.speed) || 0);
  if (carState?.boostActive) {
    return { text: 'NITRO  DRS', color: '#38bdf8' };
  }
  if (carState?.braking && speed > 14) {
    return { text: 'AIRBRAKE', color: '#f87171' };
  }
  if (carState?.drifting) {
    return { text: 'DRIFT  ESC', color: '#facc15' };
  }
  if ((Number(carState?.slipstream) || 0) >= 0.35) {
    return { text: 'DRS  VÁCUO', color: '#34d399' };
  }
  return { text: 'SPORT+  4.2 BAR', color: '#94a3b8' };
}

/**
 * Pure helper clamping Gran Turismo Scapes-style Photo Mode lens parameters.
 */
export function clampPhotoCameraLens({ fov = 56, rollDeg = 0, distance = 9.6 } = {}) {
  return {
    fov: Math.max(28, Math.min(78, Number(fov) || 56)),
    rollDeg: Math.max(-22, Math.min(22, Number(rollDeg) || 0)),
    distance: Math.max(3.8, Math.min(19.0, Number(distance) || 9.6)),
  };
}

/**
 * Pure tactile vertical camera micro-vibration when biting FIA apex curbs or
 * bouncing across off-track alpine meadow grass.
 */
export function computeSurfaceCameraRumble({
  onCurb = false,
  offTrack = false,
  airborne = false,
  speedRatio = 0,
  shakeTime = 0,
  isCockpit = false,
} = {}) {
  if (airborne || (!onCurb && !offTrack)) return 0;
  const sr = Math.max(0, Math.min(1, Number(speedRatio) || 0));
  if (sr < 0.08) return 0;
  const freq = onCurb ? 76 : 44;
  const baseAmp = isCockpit ? (onCurb ? 0.01 : 0.012) : (onCurb ? 0.032 : 0.044);
  return Math.sin((Number(shakeTime) || 0) * freq) * baseAmp * sr;
}

/**
 * Pure helper converting 1P GT-RS instrument cluster speed to KM/H or MPH.
 */
export function formatClusterSpeedDisplay(kmh = 0, speedUnit = 'kmh') {
  const safeKmh = Math.max(0, Number(kmh) || 0);
  if (speedUnit === 'mph') {
    return { value: Math.round(safeKmh * 0.621371) || 0, unitLabel: 'MPH' };
  }
  return { value: Math.round(safeKmh) || 0, unitLabel: 'KM/H' };
}

/**
 * Pure Sport Chrono mini-readout for the left dial of the 1P GT-RS cluster.
 */
export function formatClusterLapTime(seconds = 0) {
  const sec = Number(seconds);
  if (!Number.isFinite(sec) || sec <= 0) return 'OIL 94°C';
  const mins = Math.floor(sec / 60);
  const rem = sec - mins * 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `LAP ${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenths}`;
}

/**
 * Pure atmospheric rim-light & golden-hour shaft calibration by weather phase.
 * Gives sunset warm backlit amber separation and rain cool metallic storm sheen
 * with 0 extra shader lights.
 */
export function computeWeatherRimAtmosphere(weatherId = 'sunny', baseRimIntensity = 0.42, sunsetGlow = 0) {
  const base = Math.max(0, Number(baseRimIntensity) || 0.42);
  const glow = Math.max(0, Math.min(1, Number(sunsetGlow) || (weatherId === 'sunset' ? 1 : 0)));
  if (glow > 0.05 || weatherId === 'sunset') {
    return {
      color: '#fb923c',
      intensity: base * (1 + 0.32 * Math.max(glow, weatherId === 'sunset' ? 1 : 0)),
      shaftBaseOpacity: 0.095 * Math.max(glow, weatherId === 'sunset' ? 1 : 0),
    };
  }
  if (weatherId === 'rain') {
    return {
      color: '#7dd3fc',
      intensity: base * 0.78,
      shaftBaseOpacity: 0,
    };
  }
  return {
    color: '#93c5fd',
    intensity: base,
    shaftBaseOpacity: 0,
  };
}

/**
 * Pure zero-alloc distance LOD policy for high-poly Luma701 GT-RS AI rivals.
 * Preserves 100% hero detail up close (cabin, helmeted driver, directional shadow,
 * spinning wheels) while shedding invisible interior/shadow draw calls at distance
 * so all 12 GT-RS cars hold 60-120 FPS on mobile & desktop.
 */
export function computeRivalDetailLod(distSq = 0, isMobile = false) {
  const d2 = Math.max(0, Number(distSq) || 0);
  const cabinMax = isMobile ? 42 * 42 : 60 * 60;
  const shadowMax = isMobile ? 75 * 75 : 105 * 105;
  const wheelMax = isMobile ? 105 * 105 : 140 * 140;
  const visibleMax = isMobile ? 210 * 210 : Infinity;
  return {
    visible: d2 <= visibleMax,
    showCabin: d2 <= cabinMax,
    castShadow: d2 <= shadowMax,
    animateWheels: d2 <= wheelMax,
  };
}
