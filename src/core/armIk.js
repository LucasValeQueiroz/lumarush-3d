/**
 * Pure 3D Analytical Two-Bone Arm IK Solver (Law of Cosines + Pole Vector):
 * Computes the exact 3D elbow joint position given:
 *   - shoulder (S), target wrist (T), pole hint (P, e.g. downward/outward elbow preference)
 *   - upperArmLen (L1), foreArmLen (L2)
 * Zero Three.js dependency so it can be unit-tested directly in Node!
 */
export function solveTwoBoneElbow(S, T, P, L1, L2) {
  const dx = T.x - S.x;
  const dy = T.y - S.y;
  const dz = T.z - S.z;
  const rawDist = Math.hypot(dx, dy, dz) || 1e-6;

  // Clamp reachable distance cleanly inside (|L1 - L2| + eps, L1 + L2 - eps)
  const minD = Math.abs(L1 - L2) + 1e-4;
  const maxD = L1 + L2 - 1e-4;
  const d = Math.max(minD, Math.min(maxD, rawDist));

  // Unit vector from shoulder to target
  const ux = dx / rawDist;
  const uy = dy / rawDist;
  const uz = dz / rawDist;

  // Distance along S->T to the elbow projection (Law of Cosines)
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));

  // Orthogonal bend direction in the (S, T, P) plane toward pole hint P
  const px = P.x - S.x;
  const py = P.y - S.y;
  const pz = P.z - S.z;
  const pDotU = px * ux + py * uy + pz * uz;
  let bx = px - pDotU * ux;
  let by = py - pDotU * uy;
  let bz = pz - pDotU * uz;
  const bLen = Math.hypot(bx, by, bz);

  if (bLen > 1e-6) {
    bx /= bLen;
    by /= bLen;
    bz /= bLen;
  } else {
    // Fallback bend downward (-Y) if pole is collinear with S->T
    bx = 0;
    by = -1;
    bz = 0;
  }

  return {
    x: S.x + ux * a + bx * h,
    y: S.y + uy * a + by * h,
    z: S.z + uz * a + bz * h,
    clampedDist: d,
  };
}

function smoothstep01(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Pure gear-shift animation curve for the driver's right hand & console shifter lever:
 *   - 0.00 -> 0.28: right hand smoothly lifts off the 3h wheel rim down onto the GT shift knob
 *   - 0.28 -> 0.62: hand holds the knob (handBlend = 1) and throws the lever in `shiftDir`
 *   - 0.62 -> 1.00: hand smoothly returns to the steering wheel rim while lever settles
 */
export function computeGearShiftBlend(remainingSec, durationSec = 0.46, shiftDir = 1) {
  if (!Number.isFinite(remainingSec) || remainingSec <= 0 || durationSec <= 0) {
    return { handBlend: 0, leverPitch: 0 };
  }
  const u = Math.max(0, Math.min(1, 1 - remainingSec / durationSec));
  const dir = shiftDir >= 0 ? 1 : -1;

  let handBlend = 0;
  if (u < 0.28) {
    handBlend = smoothstep01(u / 0.28);
  } else if (u < 0.62) {
    handBlend = 1;
  } else {
    handBlend = 1 - smoothstep01((u - 0.62) / 0.38);
  }

  let leverThrow = 0;
  if (u >= 0.26 && u < 0.52) {
    leverThrow = smoothstep01((u - 0.26) / 0.26);
  } else if (u >= 0.52 && u < 0.78) {
    leverThrow = 1 - smoothstep01((u - 0.52) / 0.26);
  }

  return {
    handBlend,
    leverPitch: dir * leverThrow * 0.28,
  };
}

/**
 * Computes sequential 9-LED F1/GT3 RPM shift-light strip state:
 * LEDs 0..2 = green (0.55..0.68), 3..5 = amber (0.68..0.81), 6..8 = red (0.81..0.92).
 * Above 0.90 RPM all 9 LEDs flash together as an urgent shift-now cue.
 */
export function computeShiftLightState(rpm = 0, timeSec = 0) {
  const clamped = Math.max(0, Math.min(1, Number(rpm) || 0));
  const redline = clamped >= 0.9;
  const flashOn = redline ? Math.floor(timeSec * 14) % 2 === 0 : false;
  const litCount = redline
    ? flashOn
      ? 9
      : 0
    : clamped < 0.52
      ? 0
      : Math.min(9, Math.floor(((clamped - 0.52) / 0.38) * 9) + 1);
  return { litCount, redline, flashOn };
}

/**
 * Computes a continuous, singularity-free steering-wheel rim tangent vector for
 * Left (+1) or Right (-1) hand. Unlike `if (tangent.y < 0) negate()`, multiplying
 * `cross(wheelFwd, radial)` by `sideSign` stays 100% continuous even past ±90°
 * steering lock, eliminating 180° wrist flips!
 */
export function computeContinuousRimTangent(wheelFwd, radial, sideSign = 1) {
  const cx = wheelFwd.y * radial.z - wheelFwd.z * radial.y;
  const cy = wheelFwd.z * radial.x - wheelFwd.x * radial.z;
  const cz = wheelFwd.x * radial.y - wheelFwd.y * radial.x;
  const s = sideSign >= 0 ? 1 : -1;
  const tx = cx * s;
  const ty = cy * s;
  const tz = cz * s;
  const len = Math.hypot(tx, ty, tz) || 1;
  return { x: tx / len, y: ty / len, z: tz / len };
}

/**
 * Computes a steering-angle-invariant wrist target that ALWAYS stays strictly
 * outside the solid steering wheel rim by `radialClearance` along the live
 * rotating radial vector `(gripPos - wheelCenter)`, eliminating rim clipping
 * during turns from -110° to +110°!
 */
export function computeSolidRimWristTarget(
  wheelCenter,
  gripPos,
  radialClearance = 0.054,
  axialBack = 0.072,
  verticalDrop = 0.008,
) {
  const rx = gripPos.x - wheelCenter.x;
  const ry = gripPos.y - wheelCenter.y;
  const rz = gripPos.z - wheelCenter.z;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  const ux = rx / rLen;
  const uy = ry / rLen;
  const uz = rz / rLen;
  return {
    x: gripPos.x + ux * radialClearance,
    y: gripPos.y + uy * radialClearance - verticalDrop,
    z: gripPos.z + uz * radialClearance - axialBack,
  };
}
