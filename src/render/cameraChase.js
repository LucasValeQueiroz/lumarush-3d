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

  let mode = 'CHASE'; // 'CHASE' | 'CLOSE'
  let initialized = false;
  let shakeTime = 0;

  function toggleMode() {
    mode = mode === 'CHASE' ? 'CLOSE' : 'CHASE';
    return mode;
  }

  function snap(carState) {
    initialized = false;
    update(carState, 1 / 60, 54);
  }

  function update(carState, dt, maxSpeed = 54) {
    shakeTime += dt;
    const forwardX = Math.sin(carState.heading);
    const forwardZ = Math.cos(carState.heading);
    const rightX = -forwardZ;
    const rightZ = forwardX;

    const speedRatio = Math.min(1.25, Math.abs(carState.speed) / maxSpeed);
    const isClose = mode === 'CLOSE';
    const isBoosting = Boolean(carState.boostActive);

    const backDist = (isClose ? 6.2 : 9.2) + speedRatio * (isClose ? 1.8 : 2.8) + (isBoosting ? 1.1 : 0);
    const height = isClose ? 2.8 : 4.2;
    const lookAhead = isClose ? 12.0 : 15.0;
    const driftSway = (carState.driftAngle || 0) * 3.8;
    const lateralSway = -carState.steerInput * Math.min(1, speedRatio) * 1.35 + driftSway;

    targetPos.set(
      carState.x - forwardX * backDist + rightX * lateralSway,
      carState.y + height,
      carState.z - forwardZ * backDist + rightZ * lateralSway,
    );

    targetLook.set(
      carState.x + forwardX * lookAhead,
      carState.y + 1.35,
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

    // Asphalt-style dynamic FOV surge during Mini-Turbo
    const baseFov = isClose ? 66 : 62;
    const targetFov = baseFov + Math.min(1, speedRatio) * 8 + (isBoosting ? 11 : 0);
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-7.5 * dt));
      camera.updateProjectionMatrix();
    }

    // Subtle adrenaline micro-shake on Mini-Turbo or wall ricochet impact
    camera.position.copy(currentPos);
    const impactShake = (carState.wallHitImpact || 0) * 0.26;
    if (isBoosting || impactShake > 0.01) {
      const amp = (isBoosting ? 0.07 : 0) + impactShake;
      camera.position.x += Math.sin(shakeTime * 62) * amp;
      camera.position.y += Math.cos(shakeTime * 54) * amp * 0.75;
    }
    camera.lookAt(currentLook);
  }

  return { update, snap, toggleMode };
}
