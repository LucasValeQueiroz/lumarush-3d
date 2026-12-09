import * as THREE from 'three';

/**
 * Elastic Asphalt/Pixar chase camera combining HexGL's speed-offset + look-ahead
 * with pmndrs-style smooth lateral sway in turns.
 */
export function createCameraChase(camera) {
  const currentPos = new THREE.Vector3(0, 5, -10);
  const currentLook = new THREE.Vector3(0, 1, 10);
  const targetPos = new THREE.Vector3();
  const targetLook = new THREE.Vector3();

  let mode = 'CHASE'; // 'CHASE' | 'CLOSE' | 'FRONT'
  let initialized = false;
  let shakeTime = 0;
  let impactPunch = 0;
  let frontSmoothHeading = 0;
  let showroomAngle = 0.55;

  function triggerImpactPunch(strength = 1.0) {
    impactPunch = Math.max(impactPunch, Math.min(1.5, strength));
  }

  function toggleMode() {
    mode = mode === 'CHASE' ? 'CLOSE' : mode === 'CLOSE' ? 'FRONT' : 'CHASE';
    initialized = false;
    return mode;
  }

  function setMode(nextMode) {
    if (nextMode === 'CHASE' || nextMode === 'CLOSE' || nextMode === 'FRONT') {
      mode = nextMode;
      initialized = false;
    }
    return mode;
  }

  function snap(carState) {
    initialized = false;
    update(carState, 1 / 60, 54);
  }

  function update(carState, dt, maxSpeed = 64) {
    shakeTime += dt;

    // Follow a blend of car heading and real velocity vector so you SEE the car sideways during a Drift!
    let camHeading = carState.heading;
    const velSpeed = Math.hypot(carState.vx || 0, carState.vz || 0);
    if (velSpeed > 8 && Math.abs(carState.slipAngle || 0) > 0.04) {
      const velHeading = Math.atan2(carState.vx, carState.vz);
      let diff = velHeading - carState.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      camHeading = carState.heading + diff * 0.68;
    }

    const forwardX = Math.sin(camHeading);
    const forwardZ = Math.cos(camHeading);
    const rightX = -forwardZ;
    const rightZ = forwardX;

    const speedRatio = Math.min(1.25, Math.abs(carState.speed) / maxSpeed);
    const isClose = mode === 'CLOSE';
    const isFront = mode === 'FRONT';
    const isBoosting = Boolean(carState.boostActive);

    if (isFront) {
      // Locked-distance Front 3/4 cinematic camera: only smoothly damps heading angle,
      // never lags longitudinally behind the car so the car stays perfectly framed at any speed!
      const desiredHeading = carState.heading + (carState.driftAngle || 0) * 0.45;
      if (!initialized) {
        frontSmoothHeading = desiredHeading;
      } else {
        let hDiff = desiredHeading - frontSmoothHeading;
        while (hDiff > Math.PI) hDiff -= Math.PI * 2;
        while (hDiff < -Math.PI) hDiff += Math.PI * 2;
        frontSmoothHeading += hDiff * (1 - Math.exp(-7.5 * dt));
      }
      const fX = Math.sin(frontSmoothHeading);
      const fZ = Math.cos(frontSmoothHeading);
      const rX = -fZ;
      const rZ = fX;

      targetPos.set(
        carState.x + fX * 8.8 + rX * 3.4,
        carState.y + 2.8,
        carState.z + fZ * 8.8 + rZ * 3.4,
      );
      targetLook.set(carState.x, carState.y + 1.32, carState.z + fZ * 0.38);

      currentPos.copy(targetPos);
      currentLook.copy(targetLook);
      initialized = true;
    } else {
      const backDist = (isClose ? 8.2 : 11.6) + speedRatio * (isClose ? 2.2 : 3.2) + (isBoosting ? 1.3 : 0);
      const height = isClose ? 3.8 : 5.2;
      const lookAhead = isClose ? 14.0 : 17.0;
      const driftSway = (carState.slipAngle || 0) * 2.6;
      const lateralSway = -carState.steerInput * Math.min(1, speedRatio) * 1.15 + driftSway;

      targetPos.set(
        carState.x - forwardX * backDist + rightX * lateralSway,
        carState.y + height,
        carState.z - forwardZ * backDist + rightZ * lateralSway,
      );

      targetLook.set(
        carState.x + forwardX * lookAhead,
        carState.y + 2.0,
        carState.z + forwardZ * lookAhead,
      );

      if (!initialized) {
        currentPos.copy(targetPos);
        currentLook.copy(targetLook);
        initialized = true;
      } else {
        const posAlpha = 1 - Math.exp(-8.5 * dt);
        const lookAlpha = 1 - Math.exp(-12.0 * dt);
        currentPos.lerp(targetPos, posAlpha);
        currentLook.lerp(targetLook, lookAlpha);
      }
    }

    // Asphalt-style dynamic FOV surge during Mini-Turbo + Burnout impact FOV punch
    impactPunch *= Math.exp(-5.5 * dt);
    if (impactPunch < 0.005) impactPunch = 0;

    const baseFov = isClose ? 66 : 62;
    const targetFov = baseFov + Math.min(1, speedRatio) * 8 + (isBoosting ? 11 : 0) + impactPunch * 6.5;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-7.5 * dt));
      camera.updateProjectionMatrix();
    }

    // Subtle adrenaline micro-shake on Mini-Turbo, wall ricochet, or heavy guardrail smash trauma
    camera.position.copy(currentPos);
    const impactShake = (carState.wallHitImpact || 0) * 0.26 + impactPunch * 0.58;
    if (isBoosting || impactShake > 0.01) {
      const amp = (isBoosting ? 0.07 : 0) + impactShake;
      camera.position.x += (Math.sin(shakeTime * 62) + Math.cos(shakeTime * 97) * 0.45) * amp;
      camera.position.y += (Math.cos(shakeTime * 54) + Math.sin(shakeTime * 83) * 0.45) * amp * 0.78;
    }
    camera.lookAt(currentLook);
  }

  function updateShowroomOrbit(carState, dt) {
    showroomAngle += dt * 0.34;
    const radius = 9.4;
    const angle = carState.heading + showroomAngle;
    camera.position.set(
      carState.x + Math.sin(angle) * radius,
      carState.y + 3.0,
      carState.z + Math.cos(angle) * radius,
    );
    camera.lookAt(carState.x, carState.y + 1.3, carState.z);
    initialized = false;
  }

  function updatePhotoOrbit(carState, orbit) {
    const yaw = (carState.heading || 0) + (orbit.yaw ?? 0.65);
    const pitch = Math.max(0.06, Math.min(1.18, orbit.pitch ?? 0.28));
    const dist = Math.max(5.2, Math.min(19.0, orbit.distance ?? 9.8));
    const horiz = Math.cos(pitch) * dist;
    const vert = Math.sin(pitch) * dist;

    camera.position.set(
      carState.x + Math.sin(yaw) * horiz,
      carState.y + 1.15 + vert,
      carState.z + Math.cos(yaw) * horiz,
    );
    camera.lookAt(carState.x, carState.y + 1.28, carState.z);
    if (Math.abs(camera.fov - 56) > 0.2) {
      camera.fov = 56;
      camera.updateProjectionMatrix();
    }
    initialized = false;
  }

  return { update, updateShowroomOrbit, updatePhotoOrbit, snap, toggleMode, setMode, triggerImpactPunch };
}
