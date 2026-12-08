/**
 * Crisp 2D Canvas minimap rendering the circuit silhouette, start line,
 * boost pads, AI rivals, and the highlighted player marker.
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
  function toMap(x, z) {
    return {
      mx: width - (offsetX + (x - minX) * scale),
      my: height - (offsetY + (z - minZ) * scale),
    };
  }

  function draw(playerState, bots, playerColor = '#38bdf8') {
    ctx.clearRect(0, 0, width, height);

    // Track outline
    ctx.beginPath();
    track.samples.forEach((s, i) => {
      const { mx, my } = toMap(s.x, s.z);
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.closePath();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Start/Finish marker
    const startPt = toMap(track.samples[0].x, track.samples[0].z);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(startPt.mx - 4, startPt.my - 2, 8, 4);

    // Boost pads (cyan dots)
    if (Array.isArray(track.boostPads)) {
      ctx.fillStyle = '#38bdf8';
      for (const bp of track.boostPads) {
        const idx = Math.floor(bp.t * track.samples.length) % track.samples.length;
        const s = track.samples[idx];
        const { mx, my } = toMap(s.x, s.z);
        ctx.beginPath();
        ctx.arc(mx, my, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Bots
    for (const bot of bots) {
      const { mx, my } = toMap(bot.x, bot.z);
      ctx.fillStyle = bot.primaryColor || '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx, my, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player marker (bright ring + dot)
    const p = toMap(playerState.x, playerState.z);
    ctx.fillStyle = playerColor;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(p.mx, p.my, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  return { draw };
}
