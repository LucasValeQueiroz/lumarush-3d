/**
 * Converts Three.js car heading (+Z forward, +X left on top-down minimap)
 * into a 2D Canvas rotation angle where 0 rad points UP (-Y on canvas).
 */
export function computeMinimapHeadingAngle(heading = 0) {
  const h = Number(heading) || 0;
  return Math.atan2(-Math.sin(h), Math.cos(h)) || 0;
}

/**
 * Crisp 2D Canvas minimap rendering the circuit silhouette, checkered start line,
 * boost pads, AI rivals, optional ghost hologram, and directional player arrow.
 *
 * Pre-renders the static 600-point track silhouette + boost pads once into an
 * offscreen canvas layer in RAM so per-frame updates only blit 1 image + 12 dots
 * with zero temporary object allocations.
 */
export function createMinimap(canvas, track) {
  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  const pad = 16;

  // Compute track XZ bounding box
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const s of track.samples) {
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.z < minZ) minZ = s.z;
    if (s.z > maxZ) maxZ = s.z;
  }

  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanZ);
  const offsetX = (width - spanX * scale) * 0.5;
  const offsetY = (height - spanZ * scale) * 0.5;

  // Top-down projection looking down from +Y in Three.js right-handed XZ space:
  // +Z points UP on the minimap, so +X must point LEFT to avoid horizontal mirroring.
  function projectX(x) {
    return width - (offsetX + (x - minX) * scale);
  }
  function projectY(z) {
    return height - (offsetY + (z - minZ) * scale);
  }

  function drawStaticTrack(targetCtx) {
    targetCtx.beginPath();
    for (let i = 0; i < track.samples.length; i++) {
      const s = track.samples[i];
      const mx = projectX(s.x);
      const my = projectY(s.z);
      if (i === 0) targetCtx.moveTo(mx, my);
      else targetCtx.lineTo(mx, my);
    }
    targetCtx.closePath();

    targetCtx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    targetCtx.lineWidth = 9;
    targetCtx.lineJoin = 'round';
    targetCtx.stroke();

    targetCtx.strokeStyle = '#334155';
    targetCtx.lineWidth = 5;
    targetCtx.stroke();

    // Checkered Start/Finish line perpendicular to track tangent
    const s0 = track.samples[0];
    const s1 = track.samples[1] || s0;
    const startX = projectX(s0.x);
    const startY = projectY(s0.z);
    const tangentAngle = Math.atan2(projectY(s1.z) - startY, projectX(s1.x) - startX);
    targetCtx.save();
    targetCtx.translate(startX, startY);
    targetCtx.rotate(tangentAngle + Math.PI / 2);
    for (let c = 0; c < 4; c++) {
      targetCtx.fillStyle = c % 2 === 0 ? '#ffffff' : '#0f172a';
      targetCtx.fillRect(-6 + c * 3, -2, 3, 2);
      targetCtx.fillStyle = c % 2 === 0 ? '#0f172a' : '#ffffff';
      targetCtx.fillRect(-6 + c * 3, 0, 3, 2);
    }
    targetCtx.restore();

    // Boost pads (cyan dots)
    if (Array.isArray(track.boostPads)) {
      targetCtx.fillStyle = '#38bdf8';
      for (let i = 0; i < track.boostPads.length; i++) {
        const bp = track.boostPads[i];
        const idx = Math.floor(bp.t * track.samples.length) % track.samples.length;
        const s = track.samples[idx];
        targetCtx.beginPath();
        targetCtx.arc(projectX(s.x), projectY(s.z), 3, 0, Math.PI * 2);
        targetCtx.fill();
      }
    }
  }

  // Bake the static track silhouette once into an offscreen canvas layer in RAM
  let staticLayer = null;
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const offCtx = offscreen.getContext('2d');
    if (offCtx) {
      drawStaticTrack(offCtx);
      staticLayer = offscreen;
    }
  }

  function draw(playerState, bots, playerColor = '#38bdf8', ghostPose = null) {
    ctx.clearRect(0, 0, width, height);

    if (staticLayer) {
      ctx.drawImage(staticLayer, 0, 0);
    } else {
      drawStaticTrack(ctx);
    }

    // Optional Ghost Car hologram ring
    if (ghostPose && Number.isFinite(ghostPose.x) && Number.isFinite(ghostPose.z)) {
      const gx = projectX(ghostPose.x);
      const gy = projectY(ghostPose.z);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(gx, gy, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Bots
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < bots.length; i++) {
      const bot = bots[i];
      const mx = projectX(bot.x);
      const my = projectY(bot.z);
      ctx.fillStyle = bot.primaryColor || '#facc15';
      ctx.beginPath();
      ctx.arc(mx, my, 4.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player directional chevron arrow (glows cyan-gold during Nitro boost)
    const px = projectX(playerState.x);
    const py = projectY(playerState.z);
    const arrowAngle = computeMinimapHeadingAngle((playerState.heading || 0) + (playerState.driftAngle || 0) * 0.5);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(arrowAngle);
    if (playerState.boostActive) {
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
    ctx.lineTo(6.0, 6.2);
    ctx.lineTo(0, 3.2);
    ctx.lineTo(-6.0, 6.2);
    ctx.closePath();
    ctx.fillStyle = playerColor;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.0;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  return { draw };
}
