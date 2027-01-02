/**
 * Pure deterministic Dynamic Weather Engine (Sunny -> Golden Sunset -> Reflective Rain -> Sunny).
 * Reuses the exact 3 calibrated WEATHER_PRESETS and blends lighting, fog, road wetness,
 * tire grip, rain density, and sunset god-rays smoothly over a 90-second cinematic loop.
 */

export const DYNAMIC_CYCLE_SECONDS = 90;

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function parseHex(hex) {
  const clean = String(hex || '#ffffff').replace('#', '');
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean.padEnd(6, '0').slice(0, 6);
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function lerpHex(hexA, hexB, t) {
  const [r1, g1, b1] = parseHex(hexA);
  const [r2, g2, b2] = parseHex(hexB);
  const r = Math.round(lerp(r1, r2, t)).toString(16).padStart(2, '0');
  const g = Math.round(lerp(g1, g2, t)).toString(16).padStart(2, '0');
  const b = Math.round(lerp(b1, b2, t)).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`;
}

/**
 * Samples a smoothly interpolated weather state for `elapsedSec` across
 * `sunny -> sunset -> rain -> sunny` (30s per stage, smooth ease in the final 40% of each stage).
 */
export function sampleDynamicWeather(elapsedSec, presets) {
  const sunny = presets.sunny;
  const sunset = presets.sunset;
  const rain = presets.rain;

  const safeElapsed = Math.max(0, Number.isFinite(elapsedSec) ? elapsedSec : 0);
  const cyclePos = (safeElapsed % DYNAMIC_CYCLE_SECONDS) / DYNAMIC_CYCLE_SECONDS; // [0, 1)
  const stageScaled = cyclePos * 3; // [0, 3)
  const stageIdx = Math.floor(stageScaled) % 3; // 0 = sunny->sunset, 1 = sunset->rain, 2 = rain->sunny
  const stageFrac = stageScaled - Math.floor(stageScaled);

  // Hold each weather steady for the first 55% of its slot, then cross-fade smoothly over the remaining 45%
  const blend = smoothstep(0.55, 1.0, stageFrac);

  const stages = [
    { from: sunny, to: sunset, fromId: 'sunny', toId: 'sunset' },
    { from: sunset, to: rain, fromId: 'sunset', toId: 'rain' },
    { from: rain, to: sunny, fromId: 'rain', toId: 'sunny' },
  ];
  const { from, to, fromId, toId } = stages[stageIdx];
  const dominantPhase = blend >= 0.5 ? toId : fromId;

  const rainFrom = fromId === 'rain' ? 1 : 0;
  const rainTo = toId === 'rain' ? 1 : 0;
  const rainIntensity = lerp(rainFrom, rainTo, blend);

  const sunsetFrom = fromId === 'sunset' ? 1 : 0;
  const sunsetTo = toId === 'sunset' ? 1 : 0;
  const sunsetGlow = lerp(sunsetFrom, sunsetTo, blend);

  return {
    id: 'dynamic',
    dominantPhase,
    label: dominantPhase === 'rain'
      ? '🌦️ Dinâmico (Chuva)'
      : dominantPhase === 'sunset'
        ? '🌦️ Dinâmico (Pôr do Sol)'
        : '🌦️ Dinâmico (Sol)',
    gripFactor: lerp(from.gripFactor, to.gripFactor, blend),
    wetness: lerp(from.wetness, to.wetness, blend),
    sunColor: lerpHex(from.sunColor, to.sunColor, blend),
    sunIntensity: lerp(from.sunIntensity, to.sunIntensity, blend),
    hemiSky: lerpHex(from.hemiSky, to.hemiSky, blend),
    hemiGround: lerpHex(from.hemiGround, to.hemiGround, blend),
    hemiIntensity: lerp(from.hemiIntensity, to.hemiIntensity, blend),
    fogColor: lerpHex(from.fogColor, to.fogColor, blend),
    fogNear: lerp(from.fogNear, to.fogNear, blend),
    fogFar: lerp(from.fogFar, to.fogFar, blend),
    rainIntensity,
    sunsetGlow,
    rain: rainIntensity > 0.12,
  };
}

/**
 * Pure helper computing F1/GT3 hydroplane tire water spray density & loft
 * smoothly scaled by road wetness (works seamlessly in Dynamic Weather too!)
 * plus front-wheel lateral splash during wet drifts.
 */
export function computeRainSprayProfile({
  roadWetness = 0,
  isRaining = false,
  speed = 0,
  drifting = false,
  airborne = false,
  offTrack = false,
} = {}) {
  const absSpeed = Math.abs(Number(speed) || 0);
  const wet = Math.max(isRaining ? 1 : 0, Math.min(1, Math.max(0, Number(roadWetness) || 0)));
  if (airborne || offTrack || wet < 0.15 || absSpeed <= 10) {
    return { active: false, rearChance: 0, frontSplashChance: 0, loftScale: 0, sizeScale: 0 };
  }
  const speedRatio = Math.min(1.25, absSpeed / 55);
  return {
    active: true,
    rearChance: Number(Math.min(0.88, (0.35 + speedRatio * 0.45) * wet).toFixed(3)),
    frontSplashChance: drifting ? Number(Math.min(0.65, 0.48 * wet * speedRatio).toFixed(3)) : 0,
    loftScale: Number((0.65 + wet * 0.55) * (0.75 + speedRatio * 0.55)),
    sizeScale: Number((0.8 + speedRatio * 0.55) * (0.75 + wet * 0.35)),
  };
}
