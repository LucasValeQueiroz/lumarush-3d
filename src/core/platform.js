/**
 * Pure platform detection & mobile UX helpers to cleanly separate
 * Mobile App (Android/iOS/Capacitor/Touch) from Desktop PC experiences.
 */

export const MOBILE_GRAPHICS_LABELS = {
  potato: '🥔 Economia (Bateria)',
  low: '⚡ Leve (Até 120 FPS)',
  medium: '✨ Equilibrado (Mobile)',
  high: '💎 Alto (Celular Top)',
  ultra: '🔥 Máximo (Flagship)',
};

/**
 * Detects whether the current runtime is a mobile/touch device or native Capacitor APK.
 */
export function detectPlatformProfile(env = {}) {
  const ua = typeof env.userAgent === 'string' ? env.userAgent : '';
  const isCapacitorNative = Boolean(
    env.isCapacitorNative ||
      env.hasAndroidGameBridge ||
      env.androidGameMode,
  );
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const coarsePointer = Boolean(env.coarsePointer);
  const maxTouchPoints = Number(env.maxTouchPoints) || 0;
  const screenMin = Math.min(Number(env.screenWidth) || 1920, Number(env.screenHeight) || 1080);

  const isMobile = Boolean(
    env.forceMobile ||
      isCapacitorNative ||
      uaMobile ||
      (coarsePointer && maxTouchPoints > 0 && screenMin <= 900),
  );

  return {
    platform: isMobile ? 'mobile' : 'desktop',
    isMobile,
    isDesktop: !isMobile,
    isCapacitorNative,
    isTouch: Boolean(isMobile || coarsePointer || maxTouchPoints > 0),
  };
}

/**
 * Returns mobile-friendly graphics tier labels (no GTX/RTX PC jargon on phones).
 */
export function getGraphicsPresetDisplayLabel(preset, isMobile = false) {
  if (!preset) return '';
  if (isMobile && MOBILE_GRAPHICS_LABELS[preset.id]) {
    return MOBILE_GRAPHICS_LABELS[preset.id];
  }
  return preset.label || preset.shortLabel || preset.id;
}

/**
 * Maps a horizontal touch position inside the left steering pad into
 * left/right booleans with a small neutral deadzone so players can slide
 * their thumb smoothly between Left and Right without lifting their finger.
 */
export function computeSteerFromTouchZone(clientX, rectLeft, rectWidth, deadzoneRatio = 0.08) {
  if (!Number.isFinite(rectWidth) || rectWidth <= 0) {
    return { left: false, right: false };
  }
  const rel = (clientX - rectLeft) / rectWidth; // 0..1
  const center = 0.5;
  if (rel < center - deadzoneRatio) {
    return { left: true, right: false };
  }
  if (rel > center + deadzoneRatio) {
    return { left: false, right: true };
  }
  return { left: false, right: false };
}

export const MOBILE_GRAPHICS_OVERRIDES = {
  potato: {
    pixelRatioCap: 0.75,
    shadowMapSize: 512,
    grassCount: 0,
    anisotropy: 1,
    fxDensity: 0.25,
    bloom: false,
  },
  low: {
    pixelRatioCap: 0.95,
    shadowMapSize: 512,
    grassCount: 0,
    anisotropy: 2,
    fxDensity: 0.45,
    bloom: false,
  },
  medium: {
    pixelRatioCap: 1.25,
    shadowMapSize: 1024,
    grassCount: 5500,
    anisotropy: 8,
    fxDensity: 0.7,
    bloom: false,
  },
  high: {
    pixelRatioCap: 1.45,
    shadowMapSize: 2048,
    grassCount: 11000,
    anisotropy: 8,
    fxDensity: 0.85,
    bloom: false,
  },
  ultra: {
    pixelRatioCap: 1.75,
    shadowMapSize: 2048,
    grassCount: 18000,
    anisotropy: 16,
    fxDensity: 0.95,
    bloom: true,
  },
};

/**
 * Calibrates GPU-heavy multipliers (DPR cap, shadow map size, grass count, anisotropy)
 * for 6-7" mobile displays while keeping every visual feature (PBR, HDR IBL, shadows, sky)
 * intact. Desktop presets are returned untouched.
 */
export function resolveEffectiveGraphicsPreset(preset, isMobile = false) {
  if (!preset || !isMobile) return preset;
  const overrides = MOBILE_GRAPHICS_OVERRIDES[preset.id];
  if (!overrides) return preset;
  return {
    ...preset,
    ...overrides,
  };
}

/**
 * Determines whether the 11 AI rival cars should use the full hero-grade
 * `gt911-draco.glb` (Luma701 GT-RS) mesh with shared GPU geometry buffers.
 * Enabled on ALL Desktop tiers and ALL Mobile tiers except ultra-light "Tá Liso" (`potato`)
 * so rival cars match the player's car quality on modern phones!
 */
export function shouldUseHighPolyRivalGlb({ isMobile = false, graphicsTier = 'medium' } = {}) {
  if (!isMobile) return true;
  return graphicsTier !== 'potato';
}
