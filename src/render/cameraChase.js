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

  function toggleMode() {
    mode = mode === 'CHASE' ? 'CLOSE' : 'CHASE';
    return mode;
  }

  function snap(carState) {
    initialized = false;
    update(carState, 1 / 60, 54);
  }

  function update(carState, dt, maxSpeed = 54) {
    const forwardX = Math.sin(carState.heading);
    const forwardZ = Math.cos(carState.heading);
    const rightX = -forwardZ;
    const rightZ = forwardX;

    const speedRatio = Math.min(1, Math.abs(carState.speed) / maxSpeed);
    const isClose = mode === 'CLOSE';

    const backDist = (isClose ? 6.2 : 9.2) + speedRatio * (isClose ? 1.8 : 2.8);
    const height = isClose ? 2.8 : 4.2;
    const lookAhead = isClose ? 12.0 : 14.5;
    const lateralSway = -carState.steerInput * speedRatio * 1.35;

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

    // Subtle dynamic FOV lift at high speed
    const targetFov = (isClose ? 66 : 62) + speedRatio * 9;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6 * dt));
      camera.updateProjectionMatrix();
    }

    camera.position.copy(currentPos);
    camera.lookAt(currentLook);
  }

  return { update, snap, toggleMode };
}
