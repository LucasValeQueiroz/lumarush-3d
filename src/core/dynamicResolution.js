/**
 * Pure, DOM-free Dynamic Resolution Scaling (DRS) governor & first-boot hardware
 * tier detector. Keeps frame times smooth on mobile & desktop GPUs without
 * altering visual presets or causing resolution oscillation.
 */

export function createDynamicResolutionGovernor(options = {}) {
  const minScale = options.minScale ?? 0.72;
  const maxScale = options.maxScale ?? 1.0;
  const highFrameMs = options.highFrameMs ?? 19.5; // < ~51 FPS triggers scale-down
  const lowFrameMs = options.lowFrameMs ?? 14.5;   // > ~69 FPS headroom allows recovery
  const downStep = options.downStep ?? 0.06;
  const upStep = options.upStep ?? 0.05;
  const downHoldSec = options.downHoldSec ?? 1.2;
  const upHoldSec = options.upHoldSec ?? 2.4;
  const cooldownSec = options.cooldownSec ?? 1.4;
  const emaAlpha = options.emaAlpha ?? 0.12;

  let scale = maxScale;
  let emaFrameMs = 16.67;
  let highAccum = 0;
  let lowAccum = 0;
  let cooldown = 0;

  function roundScale(v) {
    return Math.round(Math.max(minScale, Math.min(maxScale, v)) * 100) / 100;
  }

  function step(rawFrameMs) {
    // Ignore tab-switch spikes or zero/negative deltas
    if (!Number.isFinite(rawFrameMs) || rawFrameMs <= 0 || rawFrameMs > 100) {
      return { scale, changed: false, emaFrameMs };
    }

    const dtSec = rawFrameMs / 1000;
    emaFrameMs = emaFrameMs + (rawFrameMs - emaFrameMs) * emaAlpha;

    if (cooldown > 0) {
      cooldown = Math.max(0, cooldown - dtSec);
      return { scale, changed: false, emaFrameMs };
    }

    if (emaFrameMs > highFrameMs) {
      highAccum += dtSec;
      lowAccum = 0;
      if (highAccum >= downHoldSec && scale > minScale) {
        const next = roundScale(scale - downStep);
        highAccum = 0;
        if (next !== scale) {
          scale = next;
          cooldown = cooldownSec;
          return { scale, changed: true, emaFrameMs };
        }
      }
    } else if (emaFrameMs < lowFrameMs) {
      lowAccum += dtSec;
      highAccum = 0;
      if (lowAccum >= upHoldSec && scale < maxScale) {
        const next = roundScale(scale + upStep);
        lowAccum = 0;
        if (next !== scale) {
          scale = next;
          cooldown = cooldownSec;
          return { scale, changed: true, emaFrameMs };
        }
      }
    } else {
      highAccum = Math.max(0, highAccum - dtSec * 0.5);
      lowAccum = Math.max(0, lowAccum - dtSec * 0.5);
    }

    return { scale, changed: false, emaFrameMs };
  }

  function reset() {
    const changed = scale !== maxScale;
    scale = maxScale;
    emaFrameMs = 16.67;
    highAccum = 0;
    lowAccum = 0;
    cooldown = 0;
    return { scale, changed };
  }

  function getScale() {
    return scale;
  }

  return { step, reset, getScale };
}

/**
 * Classifies a mobile WebGL renderer string into 'flagship', 'midrange', or 'entry'.
 * Recognizes modern Snapdragon 8 Gen 2/3/Elite (Adreno 7xx/8xx), MediaTek Dimensity
 * flagship (Immortalis / Mali-G710/G715/G720), Samsung Exynos flagship (Xclipse 9xx),
 * and Apple Silicon mobile GPUs (Apple GPU).
 */
export function detectMobileGpuTier(rendererString = '') {
  const s = String(rendererString || '').trim();
  if (!s) return 'unknown';

  if (
    /\bAdreno\s*\(TM\)\s*[78]\d\d\b/i.test(s) ||
    /\bAdreno\s*[78]\d\d\b/i.test(s) ||
    /\bImmortalis\b/i.test(s) ||
    /\bMali-G7(?:10|15|20|25)\b/i.test(s) ||
    /\bXclipse\s*9\d\d\b/i.test(s) ||
    /\bApple\s+GPU\b/i.test(s)
  ) {
    return 'flagship';
  }

  if (
    /\bAdreno\s*(?:\(TM\)\s*)?6[45689]\d\b/i.test(s) ||
    /\bMali-G(?:77|78|610|615)\b/i.test(s) ||
    /\bXclipse\s*5\d\d\b/i.test(s)
  ) {
    return 'midrange';
  }

  return 'entry';
}

/**
 * Recommends an initial graphics preset based on hardware signals (only used on
 * first boot when no saved user preference exists).
 */
export function detectRecommendedGraphicsPreset(caps = {}) {
  const isMobile = Boolean(caps.isMobile);
  const cores = Number(caps.hardwareConcurrency) || 4;
  const mem = Number(caps.deviceMemory) || 4;
  const maxTex = Number(caps.maxTextureSize) || 4096;
  const gpuTier = isMobile ? detectMobileGpuTier(caps.rendererString) : 'unknown';

  if (maxTex < 4096) return 'potato';
  if (isMobile) {
    if (gpuTier === 'flagship') {
      if (mem >= 8 && cores >= 8 && maxTex >= 8192) return 'ultra';
      if (mem >= 6 && cores >= 6) return 'high';
      return 'medium';
    }
    if (mem <= 3 || cores <= 4) return 'low';
    return 'medium';
  }
  if (cores <= 4 || mem <= 4) return 'medium';
  return 'high';
}
