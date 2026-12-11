/**
 * Pure platform detection & mobile UX helpers to cleanly separate
 * Mobile App (Android/iOS/Capacitor/Touch) from Desktop PC experiences.
 */

export const MOBILE_GRAPHICS_LABELS = {
  potato: '🥔 Economia (Bateria)',
  low: '⚡ Leve (60 FPS)',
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
