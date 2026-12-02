import * as THREE from 'three';

/**
 * Lightweight InstancedMesh particle & decal effects:
 * - Space-bar Drift sparks (orange/gold -> electric blue) & white tire smoke
 * - Persistent dark rubber tire skid marks laid down on the asphalt while drifting
 * - Wall-scrape impact sparks along the colliding car side
 * - Mini-Turbo / Boost Pad dual cyan exhaust flames
 */
export function createCarEffects(scene) {
  const SPARK_COUNT = 56;
  const SMOKE_COUNT = 34;
  const FLAME_COUNT = 22;
  const SKID_COUNT = 200;

  const dummy = new THREE.Object3D();

  // 1. Drift & wall-scrape sparks
  const sparkGeo = new THREE.BoxGeometry(0.16, 0.16, 0.44);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: '#fde047',
    transparent: true,
    opacity: 0.95,
  });
  const sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARK_COUNT);
  sparkMesh.frustumCulled = false;
  scene.add(sparkMesh);

  const sparks = Array.from({ length: SPARK_COUNT }, () => ({
    life: 0,
    maxLife: 0.3,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
  }));
  let sparkCursor = 0;

  // 2. Drift tire smoke puffs
  const smokeGeo = new THREE.SphereGeometry(0.32, 7, 6);
  const smokeMat = new THREE.MeshBasicMaterial({
    color: '#f8fafc',
    transparent: true,
    opacity: 0.55,
  });
  const smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, SMOKE_COUNT);
  smokeMesh.frustumCulled = false;
  scene.add(smokeMesh);

  const smokes = Array.from({ length: SMOKE_COUNT }, () => ({
    life: 0,
    maxLife: 0.45,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
  }));
  let smokeCursor = 0;

  // 3. Mini-Turbo dual exhaust flames
  const flameGeo = new THREE.ConeGeometry(0.24, 1.15, 7);
  flameGeo.rotateX(-Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.9,
  });
  const flameMesh = new THREE.InstancedMesh(flameGeo, flameMat, FLAME_COUNT);
  flameMesh.frustumCulled = false;
  scene.add(flameMesh);

  const flames = Array.from({ length: FLAME_COUNT }, () => ({
    life: 0,
    maxLife: 0.18,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    yaw: 0,
  }));
  let flameCursor = 0;

  // 4. Persistent dark rubber tire skid marks on asphalt (ring buffer)
  const skidGeo = new THREE.PlaneGeometry(0.34, 1.05);
  skidGeo.rotateX(-Math.PI / 2);
  const skidMat = new THREE.MeshBasicMaterial({
    color: '#0f172a',
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, SKID_COUNT);
  skidMesh.frustumCulled = false;
  // Initialize all skid instances hidden
  dummy.scale.setScalar(0);
  dummy.updateMatrix();
  for (let i = 0; i < SKID_COUNT; i++) {
    skidMesh.setMatrixAt(i, dummy.matrix);
  }
  skidMesh.instanceMatrix.needsUpdate = true;
  scene.add(skidMesh);
  let skidCursor = 0;

  let spawnAccum = 0;
  let skidAccum = 0;

  function spawnSpark(x, y, z, vx, vy, vz) {
    const p = sparks[sparkCursor];
    sparkCursor = (sparkCursor + 1) % SPARK_COUNT;
    p.life = p.maxLife;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
  }

  function spawnSmoke(x, y, z, vx, vy, vz) {
    const p = smokes[smokeCursor];
    smokeCursor = (smokeCursor + 1) % SMOKE_COUNT;
    p.life = p.maxLife;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
  }

  function spawnFlame(x, y, z, vx, vy, vz, yaw) {
    const p = flames[flameCursor];
    flameCursor = (flameCursor + 1) % FLAME_COUNT;
    p.life = p.maxLife;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
    p.yaw = yaw;
  }

  function stampSkidMark(x, y, z, yaw) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    skidMesh.setMatrixAt(skidCursor, dummy.matrix);
    skidCursor = (skidCursor + 1) % SKID_COUNT;
    skidMesh.instanceMatrix.needsUpdate = true;
  }

  function update(dt, carState) {
    const visualHeading = carState.heading + carState.driftAngle;
    const fx = Math.sin(visualHeading);
    const fz = Math.cos(visualHeading);
    const rx = -fz;
    const rz = fx;

    // Lay down persistent rubber skid marks behind both rear wheels during Drift
    if (carState.drifting && carState.speed > 12) {
      skidAccum += dt;
      if (skidAccum >= 0.028) {
        skidAccum = 0;
        for (const side of [-1.05, 1.05]) {
          const wx = carState.x - fx * 1.25 + rx * side;
          const wy = carState.y + 0.02;
          const wz = carState.z - fz * 1.25 + rz * side;
          stampSkidMark(wx, wy, wz, visualHeading);
        }
      }
    }

    spawnAccum += dt;
    if (spawnAccum >= 0.018) {
      spawnAccum = 0;

      // Drift sparks & smoke from both rear wheels
      if (carState.drifting) {
        sparkMat.color.set(
          carState.driftLevel >= 2 ? '#38bdf8' : carState.driftLevel === 1 ? '#facc15' : '#fb923c',
        );

        for (const side of [-1.05, 1.05]) {
          const wx = carState.x - fx * 1.35 + rx * side;
          const wy = carState.y + 0.18;
          const wz = carState.z - fz * 1.35 + rz * side;

          spawnSpark(
            wx,
            wy,
            wz,
            -fx * 10 + (Math.random() - 0.5) * 6,
            2.2 + Math.random() * 3.2,
            -fz * 10 + (Math.random() - 0.5) * 6,
          );

          if (Math.random() < 0.65) {
            spawnSmoke(
              wx,
              wy + 0.12,
              wz,
              -fx * 3 + (Math.random() - 0.5) * 2,
              1.4 + Math.random() * 1.2,
              -fz * 3 + (Math.random() - 0.5) * 2,
            );
          }
        }
      }

      // Metallic sparks on wall impact
      if (carState.wallHitImpact > 0.22 && carState.wallHitSide) {
        sparkMat.color.set('#fde047');
        const side = carState.wallHitSide * 1.15;
        const sx = carState.x + rx * side;
        const sy = carState.y + 0.55;
        const sz = carState.z + rz * side;
        for (let k = 0; k < 2; k++) {
          spawnSpark(
            sx,
            sy,
            sz,
            -fx * 9 - rx * carState.wallHitSide * 4 + (Math.random() - 0.5) * 4,
            2.5 + Math.random() * 3.5,
            -fz * 9 - rz * carState.wallHitSide * 4 + (Math.random() - 0.5) * 4,
          );
        }
      }

      // Mini-Turbo dual exhaust flames
      if (carState.boostActive) {
        for (const ex of [-0.42, 0.42]) {
          const px = carState.x - fx * 2.25 + rx * ex;
          const py = carState.y + 0.42;
          const pz = carState.z - fz * 2.25 + rz * ex;
          spawnFlame(
            px,
            py,
            pz,
            -fx * 14 + (Math.random() - 0.5) * 1.2,
            (Math.random() - 0.5) * 0.8,
            -fz * 14 + (Math.random() - 0.5) * 1.2,
            visualHeading,
          );
        }
      }
    }

    // Integrate sparks
    for (let i = 0; i < SPARK_COUNT; i++) {
      const p = sparks[i];
      if (p.life > 0) {
        p.life -= dt;
        p.vel.y -= 12 * dt;
        p.pos.addScaledVector(p.vel, dt);
        const s = Math.max(0, p.life / p.maxLife);
        dummy.position.copy(p.pos);
        dummy.rotation.set(s * 3, s * 2, 0);
        dummy.scale.setScalar(s * 1.15);
      } else {
        dummy.scale.setScalar(0);
      }
      dummy.updateMatrix();
      sparkMesh.setMatrixAt(i, dummy.matrix);
    }
    sparkMesh.instanceMatrix.needsUpdate = true;

    // Integrate smoke
    for (let i = 0; i < SMOKE_COUNT; i++) {
      const p = smokes[i];
      if (p.life > 0) {
        p.life -= dt;
        p.pos.addScaledVector(p.vel, dt);
        const t = 1 - Math.max(0, p.life / p.maxLife);
        const s = (0.5 + t * 1.6) * (1 - t * 0.7);
        dummy.position.copy(p.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(Math.max(0, s));
      } else {
        dummy.scale.setScalar(0);
      }
      dummy.updateMatrix();
      smokeMesh.setMatrixAt(i, dummy.matrix);
    }
    smokeMesh.instanceMatrix.needsUpdate = true;

    // Integrate flames
    for (let i = 0; i < FLAME_COUNT; i++) {
      const p = flames[i];
      if (p.life > 0) {
        p.life -= dt;
        p.pos.addScaledVector(p.vel, dt);
        const s = Math.max(0, p.life / p.maxLife);
        dummy.position.copy(p.pos);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(s * 1.2, s * 1.2, s * 1.5);
      } else {
        dummy.scale.setScalar(0);
      }
      dummy.updateMatrix();
      flameMesh.setMatrixAt(i, dummy.matrix);
    }
    flameMesh.instanceMatrix.needsUpdate = true;
  }

  function triggerExplosion(x, y, z) {
    sparkMat.color.set('#fb923c');
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 8 + Math.random() * 14;
      spawnSpark(
        x + (Math.random() - 0.5) * 1.2,
        y + 0.8 + Math.random() * 0.6,
        z + (Math.random() - 0.5) * 1.2,
        Math.cos(a) * spd,
        5 + Math.random() * 9,
        Math.sin(a) * spd,
      );
    }
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * 6;
      spawnSmoke(
        x + (Math.random() - 0.5) * 1.4,
        y + 0.7 + Math.random() * 0.7,
        z + (Math.random() - 0.5) * 1.4,
        Math.cos(a) * spd,
        2.5 + Math.random() * 4.5,
        Math.sin(a) * spd,
      );
    }
  }

  return { update, triggerExplosion };
}
