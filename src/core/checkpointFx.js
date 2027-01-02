/**
 * Pure deterministic animation & grounding math for AAA Checkpoint Portal Gates:
 * - Wind-waving motorsport sector flags (pinned rigidly at mast edge u=0)
 * - Rhythmic FIA sector LED pulses & emerald crossing flash decay
 * - Concrete anchor pier depth from elevated road shoulders to meadow floor
 */

export const CHECKPOINT_FLASH_DURATION = 1.85;

/**
 * Computes the vertical concrete foundation pier height below road level
 * so elevated checkpoint pylons never float above the valley terrain.
 */
export function computeCheckpointPierHeight(roadY, meadowFloorY = -0.35) {
  const safeRoadY = Number.isFinite(roadY) ? roadY : 0;
  const drop = Math.max(0, safeRoadY - meadowFloorY);
  return Math.max(0.6, drop + 0.55);
}

/**
 * Computes rhythmic sector LED & top marshal beacon intensities for a checkpoint gate.
 * When `flashTimer > 0` (player just crossed this sector), blends smoothly from bright
 * emerald green flash back into the steady motorsport pulse.
 */
export function computeCheckpointPulse(elapsedSec = 0, gateIndex = 0, flashTimer = 0) {
  const t = Number.isFinite(elapsedSec) ? elapsedSec : 0;
  const phase = gateIndex * 1.35;
  const wave = 0.5 + 0.5 * Math.sin(t * 3.6 + phase);
  const beaconWave = 0.5 + 0.5 * Math.sin(t * 6.2 + phase * 1.4);

  const clampedFlash = Math.max(0, Math.min(CHECKPOINT_FLASH_DURATION, Number.isFinite(flashTimer) ? flashTimer : 0));
  const flashMix = clampedFlash > 0 ? Math.min(1, clampedFlash / CHECKPOINT_FLASH_DURATION) : 0;
  const isFlashing = flashMix > 0.01;

  const baseLed = 1.85 + wave * 1.25;
  const ledIntensity = baseLed + flashMix * 2.9;

  const baseBeacon = 1.65 + beaconWave * 1.65;
  const beaconIntensity = baseBeacon + flashMix * 2.4;

  return {
    ledIntensity,
    beaconIntensity,
    isFlashing,
    flashMix,
  };
}

/**
 * Pure reference cloth-wave displacement matching the GPU vertex shader on checkpoint flags.
 * `u` in [0, 1] is normalized distance from the bolted mast edge (0) to the free trailing edge (1).
 * `v` in [0, 1] is vertical UV along the flag height.
 */
export function computeFlagWindDisplacement(u, v, elapsedSec = 0, phase = 0) {
  const cu = Math.max(0, Math.min(1, u));
  const cv = Math.max(0, Math.min(1, v));
  const pinMask = cu * cu;
  const primaryWave = Math.sin(cu * 6.4 - elapsedSec * 5.4 + phase) * 0.26 * pinMask;
  const flutterWave = Math.sin(cu * 13.5 - elapsedSec * 9.2 + cv * 3.1 + phase) * 0.055 * cu;
  const liftY = Math.cos(cu * 4.8 - elapsedSec * 4.2 + phase) * 0.045 * pinMask;
  return {
    dz: primaryWave + flutterWave + 0,
    dy: liftY + 0,
  };
}

/**
 * Tracks personal-best sector split times across laps and produces F1-style
 * green (-0.42s) / crimson (+0.18s) / benchmark delta callouts at every checkpoint!
 */
export function createSectorDeltaTracker() {
  const bestSplits = new Map();

  function recordSector(sectorIndex, lapTimeSec) {
    const idx = Number(sectorIndex);
    const t = Number(lapTimeSec);
    if (!Number.isFinite(idx) || idx < 0 || !Number.isFinite(t) || t <= 0) return null;

    const prevBest = bestSplits.get(idx);
    if (prevBest === undefined) {
      bestSplits.set(idx, t);
      return {
        sector: idx + 1,
        time: t,
        delta: 0,
        status: 'benchmark',
        text: `SETOR ${idx + 1} • ${t.toFixed(2)}s`,
      };
    }

    const delta = t - prevBest;
    const isFaster = delta < -0.005;
    if (isFaster) {
      bestSplits.set(idx, t);
    }
    const sign = delta <= 0 ? '-' : '+';
    const absStr = Math.abs(delta).toFixed(2);
    return {
      sector: idx + 1,
      time: t,
      delta,
      status: isFaster ? 'faster' : 'slower',
      text: `SETOR ${idx + 1} • ${sign}${absStr}s${isFaster ? ' ⚡' : ''}`,
    };
  }

  function reset() {
    bestSplits.clear();
  }

  return { recordSector, reset, getBestSplit: (idx) => bestSplits.get(idx) ?? null };
}

/**
 * Pure detector for the dramatic Final Lap transition (triggers once when entering lap === totalLaps).
 */
export function detectFinalLapTransition({
  lap = 1,
  totalLaps = 3,
  prevLap = 1,
  finished = false,
  language = 'pt',
} = {}) {
  const isFinalLap = !finished && totalLaps > 1 && lap >= totalLaps;
  const trigger = isFinalLap && prevLap < totalLaps;
  const bannerText =
    language === 'en'
      ? '🏁 FINAL LAP! FULL SEND!'
      : '🏁 ÚLTIMA VOLTA! DÊ TUDO NO NITRO!';
  return { trigger, isFinalLap, bannerText };
}
