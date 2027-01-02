/**
 * Lightweight 1st-Person Cockpit Windshield Raindrop & Wiper-Clear Overlay.
 * Active ONLY when `isCockpit && rainIntensity > 0.05` — zero GPU/CPU cost in dry weather or 3rd-person!
 */

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Pure helper computing raindrop streak length, upward aerodynamic velocity (glass slipstream),
 * and active drop count based on car speed and rain intensity.
 */
export function computeWindshieldDropStreak({ speedRatio = 0, isCockpit = false, rainIntensity = 0 } = {}) {
  const r = clamp(Number(rainIntensity) || 0, 0, 1);
  if (!isCockpit || r <= 0.05) {
    return { active: false, dropCount: 0, vyNormalized: 0, streakPx: 0 };
  }
  const s = clamp(Number(speedRatio) || 0, 0, 1.25);
  // Stationary/slow: drops roll gently down (+vy); high speed (>60 km/h): wind pushes streaks UP (-vy)!
  const vyNormalized = s < 0.25 ? 0.16 * (1 - s / 0.25) : -(s - 0.25) * 0.95;
  const streakPx = 4 + s * 22;
  const dropCount = Math.round(18 + r * 38);
  return { active: true, dropCount, vyNormalized, streakPx };
}

/**
 * Pure synchronized wiper sweep angular rate (rad/s) shared between the 3D cockpit
 * wiper blades (`cockpitInterior.js`) and the 2D raindrop clear arc (`windshieldRain.js`).
 */
export function computeWiperSweepRate({ rainIntensity = 0, speedRatio = 0 } = {}) {
  const r = clamp(Number(rainIntensity) || 0, 0, 1);
  if (r <= 0.05) return 0;
  const s = clamp(Number(speedRatio) || 0, 0, 1.25);
  return Number((2.6 + r * 2.2 + s * 1.4).toFixed(2));
}

/**
 * Creates the lightweight 2D canvas renderer for 1st-person windshield raindrop streaks.
 */
export function createWindshieldRainOverlay(canvasEl) {
  const drops = Array.from({ length: 56 }, (_, i) => ({
    x: ((i * 37.3) % 100) / 100,
    y: ((i * 61.7) % 100) / 100,
    r: 1.6 + (i % 5) * 0.55,
    speedBias: 0.75 + (i % 7) * 0.08,
  }));
  let wiperPhase = 0;
  let visible = false;
  let cachedCtx = null;
  const DROP_STROKE_COLOR = '#dbeafe';

  function update({ dt = 1 / 60, speedRatio = 0, isCockpit = false, rainIntensity = 0 } = {}) {
    if (!canvasEl) return;
    const prof = computeWindshieldDropStreak({ speedRatio, isCockpit, rainIntensity });
    if (!prof.active) {
      if (visible) {
        visible = false;
        canvasEl.style.display = 'none';
      }
      return;
    }
    if (!visible) {
      visible = true;
      canvasEl.style.display = 'block';
    }

    const w = 480;
    const h = 270;
    if (canvasEl.width !== w || canvasEl.height !== h) {
      canvasEl.width = w;
      canvasEl.height = h;
    }
    if (!cachedCtx) cachedCtx = canvasEl.getContext('2d');
    const ctx = cachedCtx;
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    // Sync subtle wiper sweep clear arc across bottom-center windshield with 3D cockpit wipers!
    const sweepRate = computeWiperSweepRate({ rainIntensity, speedRatio });
    wiperPhase = (wiperPhase + dt * sweepRate) % (Math.PI * 2);
    const wiperX = 0.5 + Math.sin(wiperPhase) * 0.36;

    ctx.lineCap = 'round';
    ctx.strokeStyle = DROP_STROKE_COLOR;
    const dirSign = Math.sign(prof.vyNormalized || 1);
    for (let i = 0; i < prof.dropCount; i++) {
      const d = drops[i];
      d.y += prof.vyNormalized * d.speedBias * dt;
      if (d.y < -0.05) {
        d.y = 1.04;
        d.x = ((d.x * 1.618 + 0.23) % 1);
      } else if (d.y > 1.05) {
        d.y = -0.04;
        d.x = ((d.x * 1.618 + 0.37) % 1);
      }

      // Wiper clears drops inside its lower-windshield sweep arc
      if (d.y > 0.35 && Math.abs(d.x - wiperX) < 0.06) {
        d.y = -0.03;
        continue;
      }

      const px = d.x * w;
      const py = d.y * h;
      ctx.globalAlpha = 0.22 + (1 - Math.abs(d.x - 0.5) * 0.7) * 0.22;
      ctx.lineWidth = d.r;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, py - dirSign * prof.streakPx * d.speedBias);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  return { update };
}
