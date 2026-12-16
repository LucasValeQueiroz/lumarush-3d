/**
 * Pure rendering math helpers for shadow-map texel snapping (eliminates shadow
 * swimming on moving directional frustums) and 2D spatial chunk partitioning
 * for GPU-instanced foliage frustum culling.
 */

export function snapShadowCoord(value, frustumSpan, mapSize) {
  if (!Number.isFinite(value) || !Number.isFinite(frustumSpan) || !Number.isFinite(mapSize) || mapSize <= 0) {
    return value;
  }
  const texelSize = frustumSpan / mapSize;
  if (texelSize <= 0) return value;
  return Math.round(value / texelSize) * texelSize;
}

export function computeSpatialChunkIndex(x, z, minX, minZ, maxX, maxZ, gridDivs = 4) {
  const divs = Math.max(1, Math.floor(gridDivs));
  const spanX = Math.max(1e-5, maxX - minX);
  const spanZ = Math.max(1e-5, maxZ - minZ);
  const gx = Math.min(divs - 1, Math.max(0, Math.floor(((x - minX) / spanX) * divs)));
  const gz = Math.min(divs - 1, Math.max(0, Math.floor(((z - minZ) / spanZ) * divs)));
  return gz * divs + gx;
}

/**
 * Pure deterministic camera shake amplitude calculator.
 * In 1st-person COCKPIT mode, strictly clamps shake to <= 2.4 cm so heavy
 * collisions, jumps, or guardrail smashes NEVER throw the lens through the roof or dash!
 */
export function computeCockpitShakeAmplitude(isCockpit, isBoosting = false, wallHitImpact = 0, impactPunch = 0) {
  const safeWall = Math.max(0, Number(wallHitImpact) || 0);
  const safePunch = Math.max(0, Number(impactPunch) || 0);
  const raw = (isBoosting ? 0.07 : 0) + safeWall * 0.26 + safePunch * 0.58;
  if (!isCockpit) return raw;
  return Math.min(0.024, raw * 0.045);
}
