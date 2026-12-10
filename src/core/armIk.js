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
