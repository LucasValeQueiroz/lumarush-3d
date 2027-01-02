import * as THREE from 'three';
import {
  computeCockpitShakeAmplitude,
  computeChaseDynamicFov,
  clampPhotoCameraLens,
  computeSurfaceCameraRumble,
} from '../core/renderMath.js';

/**
 * Elastic Asphalt/Pixar chase camera combining HexGL's speed-offset + look-ahead
 * with pmndrs-style smooth lateral sway in turns.
 */
export function createCameraChase(camera) {
  const currentPos = new THREE.Vector3(0, 5, -10);
  const currentLook = new THREE.Vector3(0, 1, 10);
  const targetPos = new THREE.Vector3();
  const targetLook = new THREE.Vector3();

  let mode = 'CHASE'; // 'CHASE' | 'CLOSE' | 'COCKPIT' | 'FRONT'
  let initialized = false;
  let shakeTime = 0;
  let impactPunch = 0;
  let frontSmoothHeading = 0;
  let showroomAngle = 0.55;
  let cockpitLatG = 0;
  let cockpitLongG = 0;
  let cockpitLookYaw = 0;
  let cockpitShiftKick = 0;
  let rearLookActive = false;

  function setRearLook(active) {
    rearLookActive = Boolean(active);
  }

  function isRearLook() {
    return rearLookActive;
  }

  function triggerImpactPunch(strength = 1.0) {
    impactPunch = Math.max(impactPunch, Math.min(1.5, strength));
  }

  function triggerShiftKick(strength = 1.0) {
    cockpitShiftKick = Math.max(cockpitShiftKick, Math.min(1.4, strength));
  }

  function getMode() {
    return mode;
  }

  function toggleMode() {
    mode =
      mode === 'CHASE'
        ? 'CLOSE'
        : mode === 'CLOSE'
          ? 'COCKPIT'
          : mode === 'COCKPIT'
            ? 'FRONT'
            : 'CHASE';
    initialized = false;
    return mode;
  }

  function setMode(nextMode) {
    if (nextMode === 'CHASE' || nextMode === 'CLOSE' || nextMode === 'COCKPIT' || nextMode === 'FRONT') {
      mode = nextMode;
      initialized = false;
    }
    return mode;
  }

  function snap(carState) {
    initialized = false;
    cockpitLatG = 0;
    cockpitLongG = 0;
    cockpitLookYaw = 0;
    cockpitShiftKick = 0;
    impactPunch = 0;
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
    const isCockpit = mode === 'COCKPIT';
    const isFront = mode === 'FRONT';
    const isBoosting = Boolean(carState.boostActive);

    if (rearLookActive && !carState.wrecked) {
      // Instant GT7/Forza rear-view glance: look directly behind the Luma701 GT-RS to watch pursuing rivals!
      const fX = Math.sin(carState.heading || 0);
      const fZ = Math.cos(carState.heading || 0);
      const lookBackDist = isCockpit ? 0.6 : 10.2;
      const lookBackY = isCockpit ? (carState.y || 0) + 1.65 : (carState.y || 0) + 4.0;
      targetPos.set(carState.x + fX * lookBackDist, lookBackY, carState.z + fZ * lookBackDist);
      targetLook.set(carState.x - fX * 26, (carState.y || 0) + 1.6, carState.z - fZ * 26);
      currentPos.copy(targetPos);
      currentLook.copy(targetLook);
      initialized = false;
    } else if (isCockpit) {
      // 1st-Person GT Cockpit Driver's Eye View with Assetto-Corsa / LibreCorsa G-Force head physics:
      // Smooth lateral lean + look-into-apex in turns, subtle pull-back under Nitro & forward dip on braking!
      const carYaw = (carState.heading || 0) + (carState.driftAngle || 0);
      const steerNorm = carState.steerInput || 0;
      const gAlpha = 1 - Math.exp(-8.5 * dt);
      const targetLatG = -steerNorm * Math.min(1, speedRatio) * 0.055;
      // Subtle headrest push-back on Nitro/speed + crisp upshift torque kick + forward dip on braking!
      cockpitShiftKick *= Math.exp(-11.5 * dt);
      if (cockpitShiftKick < 0.004) cockpitShiftKick = 0;
      const targetLongG =
        (isBoosting ? -0.028 : 0) -
        cockpitShiftKick * 0.024 +
        (carState.hardBraking ? 0.036 : carState.braking ? 0.018 : 0);
      // Drift-aware Look-to-Apex using real slipAngle & lateralG (carState.driftAngle is kept 0 in vector physics!)
      const driftApex = carState.reversing ? 0 : (carState.slipAngle || 0) * 0.24;
      const gApex = carState.reversing ? 0 : (carState.lateralG || 0) * 0.032;
      const rawLookYaw = carState.reversing
        ? 0
        : steerNorm * Math.min(1, speedRatio) * 0.11 + driftApex + gApex;
      const targetLookYaw = Math.max(-0.16, Math.min(0.16, rawLookYaw));
      cockpitLatG = Math.max(-0.055, Math.min(0.055, cockpitLatG + (targetLatG - cockpitLatG) * gAlpha));
      cockpitLongG = Math.max(-0.042, Math.min(0.042, cockpitLongG + (targetLongG - cockpitLongG) * gAlpha));
      cockpitLookYaw = Math.max(-0.18, Math.min(0.18, cockpitLookYaw + (targetLookYaw - cockpitLookYaw) * gAlpha));

      const fX = Math.sin(carYaw);
      const fZ = Math.cos(carYaw);
      const leftX = Math.cos(carYaw);
      const leftZ = -Math.sin(carYaw);
      const lookYaw = carYaw + cockpitLookYaw;
      const lfX = Math.sin(lookYaw);
      const lfZ = Math.cos(lookYaw);
      // Clamp suspension & pitch inside cockpit so big jumps, bumps or wrecks never clip roof/dash into camera lens!
      const clampedSusp = Math.max(-0.14, Math.min(0.18, carState.suspensionOffset || 0));
      const suspY = clampedSusp * 1.70;
      const airPitchLimit = carState.airborne ? 0.10 : 0.18;
      const clampedPitch = Math.max(-airPitchLimit, Math.min(airPitchLimit, carState.chassisPitch || 0));
      const clampedRoll = Math.max(-0.12, Math.min(0.12, carState.chassisRoll || 0));
      const surfaceRumble =
        carState.onCurb || carState.offTrack
          ? Math.sin(shakeTime * (carState.onCurb ? 76 : 44)) * (carState.onCurb ? 0.010 : 0.012) * Math.min(1, speedRatio)
          : 0;
      const pitchOff = -clampedPitch * 3.4 + cockpitShiftKick * 0.22;

      // Exact LHD driver head local (+0.33, 0.965, -0.05) * 1.70 synced with carMesh +0.055m tire cushion!
      const carBaseY = (carState.y || 0) + 0.055;
      const eyeLeft = (0.33 + cockpitLatG - clampedRoll * 0.20) * 1.70;
      const eyeUp = (0.965 - clampedPitch * 0.07) * 1.70 + suspY + surfaceRumble;
      const eyeFwd = (-0.05 + cockpitLongG) * 1.70;

      // During a wreck spin, pull slightly outside/above to prevent spinning cabin meshes from clipping the lens
      if (carState.wrecked) {
        targetPos.set(carState.x - fX * 4.5, carBaseY + 2.6, carState.z - fZ * 4.5);
        targetLook.set(carState.x, carBaseY + 1.2, carState.z);
      } else {
        targetPos.set(
          carState.x + leftX * eyeLeft + fX * eyeFwd,
          carBaseY + eyeUp,
          carState.z + leftZ * eyeLeft + fZ * eyeFwd,
        );
        targetLook.set(
          carState.x + leftX * (eyeLeft * 0.92) + lfX * 26,
          carBaseY + eyeUp - 0.56 + pitchOff,
          carState.z + leftZ * (eyeLeft * 0.92) + lfZ * 26,
        );
      }
      currentPos.copy(targetPos);
      currentLook.copy(targetLook);
      initialized = true;
    } else if (isFront) {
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
      const slipStretch = (carState.slipstream || 0) * 0.9;
      const brakeDivePull = carState.hardBraking ? -1.1 : carState.braking ? -0.45 : 0;
      const backDist =
        (isClose ? 8.2 : 11.6) +
        speedRatio * (isClose ? 2.2 : 3.2) +
        (isBoosting ? 1.3 : 0) +
        slipStretch +
        brakeDivePull;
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

    const targetFov = computeChaseDynamicFov({
      mode,
      speedRatio,
      boostActive: isBoosting,
      slipstream: carState.slipstream || 0,
      hardBraking: Boolean(carState.hardBraking),
      impactPunch,
    });
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-7.5 * dt));
      camera.updateProjectionMatrix();
    }

    // Subtle adrenaline micro-shake (strictly clamped in 1st-person COCKPIT so lens NEVER clips roof/dash!)
    camera.position.copy(currentPos);
    const amp = computeCockpitShakeAmplitude(isCockpit, isBoosting, carState.wallHitImpact || 0, impactPunch);
    if (amp > 0.001) {
      camera.position.x += (Math.sin(shakeTime * 62) + Math.cos(shakeTime * 97) * 0.45) * amp;
      camera.position.y += (Math.cos(shakeTime * 54) + Math.sin(shakeTime * 83) * 0.45) * amp * 0.78;
    }
    if (!isCockpit) {
      const chaseRumble = computeSurfaceCameraRumble({
        onCurb: Boolean(carState.onCurb),
        offTrack: Boolean(carState.offTrack),
        airborne: Boolean(carState.airborne),
        speedRatio,
        shakeTime,
        isCockpit: false,
      });
      if (chaseRumble !== 0) {
        camera.position.y += chaseRumble;
      }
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
    const lens = clampPhotoCameraLens({
      fov: orbit.fov ?? 56,
      rollDeg: orbit.rollDeg ?? 0,
      distance: orbit.distance ?? 9.8,
    });
    const dist = Math.max(3.8, Math.min(19.0, lens.distance));
    const horiz = Math.cos(pitch) * dist;
    const vert = Math.sin(pitch) * dist;

    camera.position.set(
      carState.x + Math.sin(yaw) * horiz,
      carState.y + 1.15 + vert,
      carState.z + Math.cos(yaw) * horiz,
    );
    camera.lookAt(carState.x, carState.y + 1.28, carState.z);
    if (lens.rollDeg !== 0) {
      camera.rotateZ((lens.rollDeg * Math.PI) / 180);
    }
    if (Math.abs(camera.fov - lens.fov) > 0.15) {
      camera.fov = lens.fov;
      camera.updateProjectionMatrix();
    }
    initialized = false;
  }

  return {
    update,
    updateShowroomOrbit,
    updatePhotoOrbit,
    snap,
    toggleMode,
    setMode,
    getMode,
    setRearLook,
    isRearLook,
    triggerImpactPunch,
    triggerShiftKick,
  };
}
