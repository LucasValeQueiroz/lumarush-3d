/**
 * Pure parametric 3D track representation using a closed Catmull-Rom spline.
 * Zero rendering dependencies so it can be unit-tested directly in Node.
 */

export const SUNNY_VALLEY_TRACK = {
  id: 'sunny-valley',
  name: 'Sunny Valley',
  subtitle: 'Copa LUMAIRAM',
  roadWidth: 16,
  laps: 3,
  samplesPerSegment: 24,
  boostPads: [
    { t: 0.085, lateralOffset: -2.4, length: 0.018, halfWidth: 2.8 },
    { t: 0.42, lateralOffset: -2.2, length: 0.018, halfWidth: 2.8 },
    { t: 0.78, lateralOffset: 1.8, length: 0.018, halfWidth: 2.8 },
  ],
  controlPoints: [
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: 65 },
    { x: 26, y: 1.8, z: 120 },
    { x: 85, y: 3.2, z: 138 },
    { x: 142, y: 2.0, z: 108 },
    { x: 158, y: 0.4, z: 48 },
    { x: 125, y: 0, z: -8 },
    { x: 138, y: 1.5, z: -68 },
    { x: 96, y: 2.4, z: -115 },
    { x: 34, y: 1.0, z: -102 },
    { x: 2, y: 0, z: -58 },
  ],
};

function catmullRom(p0, p1, p2, p3, u) {
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * u +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * u3)
  );
}

function wrapIndex(index, length) {
  return ((index % length) + length) % length;
}

/**
 * Builds a sampled closed circuit with tangents, right vectors, and arc lengths.
 */
export function createTrack(definition = SUNNY_VALLEY_TRACK) {
  const pts = definition.controlPoints;
  if (!Array.isArray(pts) || pts.length < 4) {
    throw new Error('Track requires at least 4 control points');
  }

  const perSeg = definition.samplesPerSegment ?? 24;
  const raw = [];
  const count = pts.length;

  for (let i = 0; i < count; i++) {
    const p0 = pts[wrapIndex(i - 1, count)];
    const p1 = pts[wrapIndex(i, count)];
    const p2 = pts[wrapIndex(i + 1, count)];
    const p3 = pts[wrapIndex(i + 2, count)];

    for (let j = 0; j < perSeg; j++) {
      const u = j / perSeg;
      raw.push({
        x: catmullRom(p0.x, p1.x, p2.x, p3.x, u),
        y: catmullRom(p0.y, p1.y, p2.y, p3.y, u),
        z: catmullRom(p0.z, p1.z, p2.z, p3.z, u),
      });
    }
  }

  const n = raw.length;
  const samples = new Array(n);
  let totalLength = 0;

  for (let i = 0; i < n; i++) {
    const prev = raw[wrapIndex(i - 1, n)];
    const curr = raw[i];
    const next = raw[wrapIndex(i + 1, n)];

    if (i > 0) {
      totalLength += Math.hypot(curr.x - prev.x, curr.y - prev.y, curr.z - prev.z);
    }

    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const tz = dz / len;

    // Horizontal right vector: perpendicular to (tx, tz) on XZ plane
    // Forward = (tx, tz), Right = (-tz, tx) so positive lateralOffset is to the car's left/right consistently
    const hLen = Math.hypot(tx, tz) || 1;
    const rx = -tz / hLen;
    const rz = tx / hLen;

    samples[i] = {
      index: i,
      x: curr.x,
      y: curr.y,
      z: curr.z,
      tx,
      ty,
      tz,
      rx,
      rz,
      s: totalLength,
      t: 0,
    };
  }

  // Add closing segment length from last sample back to sample 0
  const last = raw[n - 1];
  const first = raw[0];
  totalLength += Math.hypot(first.x - last.x, first.y - last.y, first.z - last.z);

  for (let i = 0; i < n; i++) {
    samples[i].t = totalLength > 0 ? samples[i].s / totalLength : i / n;
  }

  const roadWidth = definition.roadWidth ?? 16;
  return {
    id: definition.id ?? 'custom-track',
    name: definition.name ?? 'Custom Track',
    subtitle: definition.subtitle ?? '',
    roadWidth,
    halfWidth: roadWidth * 0.5,
    laps: definition.laps ?? 3,
    totalLength,
    samples,
    boostPads: Array.isArray(definition.boostPads) ? definition.boostPads : [],
  };
}

/**
 * Samples interpolated track frame at normalized progress t in [0, 1).
 */
export function sampleTrackAt(track, t) {
  const n = track.samples.length;
  const wrappedT = ((t % 1) + 1) % 1;
  const exact = wrappedT * n;
  const i0 = Math.floor(exact) % n;
  const i1 = (i0 + 1) % n;
  const frac = exact - Math.floor(exact);

  const a = track.samples[i0];
  const b = track.samples[i1];

  const x = a.x + (b.x - a.x) * frac;
  const y = a.y + (b.y - a.y) * frac;
  const z = a.z + (b.z - a.z) * frac;

  const tx = a.tx + (b.tx - a.tx) * frac;
  const ty = a.ty + (b.ty - a.ty) * frac;
  const tz = a.tz + (b.tz - a.tz) * frac;
  const tLen = Math.hypot(tx, ty, tz) || 1;
  const ntx = tx / tLen;
  const nty = ty / tLen;
  const ntz = tz / tLen;

  const hLen = Math.hypot(ntx, ntz) || 1;
  const rx = -ntz / hLen;
  const rz = ntx / hLen;

  return {
    t: wrappedT,
    x,
    y,
    z,
    tx: ntx,
    ty: nty,
    tz: ntz,
    rx,
    rz,
    heading: Math.atan2(ntx, ntz),
  };
}

/**
 * Projects a world XZ position onto the nearest track sample.
 * Uses a local search window around hintIndex when provided, falling back to full scan if far.
 */
export function projectOntoTrack(track, x, z, hintIndex = null) {
  const samples = track.samples;
  const n = samples.length;

  let bestIndex = 0;
  let bestDistSq = Infinity;

  if (hintIndex !== null && hintIndex >= 0 && hintIndex < n) {
    const windowRadius = 18;
    for (let offset = -windowRadius; offset <= windowRadius; offset++) {
      const idx = wrapIndex(hintIndex + offset, n);
      const s = samples[idx];
      const dx = x - s.x;
      const dz = z - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIndex = idx;
      }
    }
  }

  // Fallback to full scan if no hint or car is far from the hinted window
  const fallbackThresholdSq = (track.roadWidth * 1.5) ** 2;
  if (hintIndex === null || bestDistSq > fallbackThresholdSq) {
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIndex = i;
      }
    }
  }

  const best = samples[bestIndex];
  const dx = x - best.x;
  const dz = z - best.z;
  const lateralOffset = dx * best.rx + dz * best.rz;

  return {
    index: bestIndex,
    t: best.t,
    x: best.x,
    y: best.y,
    z: best.z,
    tx: best.tx,
    ty: best.ty,
    tz: best.tz,
    rx: best.rx,
    rz: best.rz,
    lateralOffset,
    distanceSq: bestDistSq,
  };
}
