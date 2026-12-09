import * as THREE from 'three';

/**
 * AAA Forza / Need for Speed visual FX system:
 *  - Soft volumetric billowing tire smoke (`THREE.Sprite` multi-puff cloud alpha texture)
 *  - Additive hot-glowing drift & wall-scrape sparks (orange -> gold -> electric cyan)
 *  - Dual live Nitro afterburner exhaust plasma jets (flickering outer cyan cone + white-hot core)
 *    plus trailing additive plasma glow puffs
 *  - Persistent dark rubber tire skid marks laid down on the asphalt during Drift
 *  - Fiery additive Nitro Takedown explosion bursts
 */

let sharedSmokeTex = null;
let sharedGlowTex = null;

function getSmokeTexture() {
  if (sharedSmokeTex) return sharedSmokeTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // Layered multi-puff soft billowing cloud alpha texture (zero polygon edges!)
  const puffs = [
    [64, 64, 54, 0.55],
    [46, 56, 38, 0.35],
    [82, 58, 36, 0.35],
    [58, 78, 36, 0.3],
    [72, 46, 34, 0.3],
  ];
  for (const [cx, cy, r, alpha] of puffs) {
    const g = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
    g.addColorStop(0, `rgba(241, 245, 249, ${alpha})`);
    g.addColorStop(0.55, `rgba(203, 213, 225, ${alpha * 0.55})`);
    g.addColorStop(1, 'rgba(203, 213, 225, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  sharedSmokeTex = new THREE.CanvasTexture(canvas);
  sharedSmokeTex.colorSpace = THREE.SRGBColorSpace;
  return sharedSmokeTex;
}

function getAdditiveGlowTexture() {
  if (sharedGlowTex) return sharedGlowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 60);
  g.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.22, 'rgba(255, 255, 255, 0.85)');
  g.addColorStop(0.55, 'rgba(255, 255, 255, 0.28)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  sharedGlowTex = new THREE.CanvasTexture(canvas);
  sharedGlowTex.colorSpace = THREE.SRGBColorSpace;
  return sharedGlowTex;
}

export function createCarEffects(scene) {
  const SPARK_COUNT = 54;
  const SMOKE_COUNT = 42;
  const PLASMA_COUNT = 28;
  const SKID_COUNT = 220;

  const smokeTex = getSmokeTexture();
  const glowTex = getAdditiveGlowTexture();

  // 1. Volumetric soft-billboard tire smoke sprites
  const smokes = [];
  for (let i = 0; i < SMOKE_COUNT; i++) {
    const mat = new THREE.SpriteMaterial({
      map: smokeTex,
      color: '#e2e8f0',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    scene.add(sprite);
    smokes.push({
      sprite,
      mat,
      life: 0,
      maxLife: 0.65,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      baseSize: 0.65,
      rotSpeed: (Math.random() - 0.5) * 2.2,
    });
  }
  let smokeCursor = 0;

  // 2. Additive glowing drift & impact sparks
  const sparks = [];
  for (let i = 0; i < SPARK_COUNT; i++) {
    const mat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#fde047',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    scene.add(sprite);
    sparks.push({
      sprite,
      mat,
      life: 0,
      maxLife: 0.34,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      size: 0.42,
    });
  }
  let sparkCursor = 0;

  // 3. Trailing additive Nitro plasma puffs behind exhausts
  const plasmas = [];
  for (let i = 0; i < PLASMA_COUNT; i++) {
    const mat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#38bdf8',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    scene.add(sprite);
    plasmas.push({
      sprite,
      mat,
      life: 0,
      maxLife: 0.22,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      size: 0.85,
    });
  }
  let plasmaCursor = 0;

  // 4. Dual live Nitro Afterburner Exhaust Cones (outer cyan plasma + inner white-hot core)
  const CAR_SCALE = 1.70;
  const afterburnerGroup = new THREE.Group();
  afterburnerGroup.scale.setScalar(CAR_SCALE);
  afterburnerGroup.visible = false;
  const outerJetGeo = new THREE.ConeGeometry(0.19, 1.75, 12, 1, true);
  outerJetGeo.translate(0, -0.875, 0);
  outerJetGeo.rotateX(Math.PI / 2);
  const outerJetMat = new THREE.MeshBasicMaterial({
    color: '#0ea5e9',
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const innerJetGeo = new THREE.ConeGeometry(0.1, 1.15, 10, 1, true);
  innerJetGeo.translate(0, -0.575, 0);
  innerJetGeo.rotateX(Math.PI / 2);
  const innerJetMat = new THREE.MeshBasicMaterial({
    color: '#f0f9ff',
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const jetPairs = [];
  for (const ex of [-0.46, 0.46]) {
    const jetRoot = new THREE.Group();
    jetRoot.position.set(ex, 0.36, -2.14);
    const outer = new THREE.Mesh(outerJetGeo, outerJetMat);
    const inner = new THREE.Mesh(innerJetGeo, innerJetMat);
    jetRoot.add(outer, inner);
    afterburnerGroup.add(jetRoot);
    jetPairs.push(jetRoot);
  }
  scene.add(afterburnerGroup);

  // 5. Persistent dark rubber tire skid marks on asphalt (ring buffer)
  const dummy = new THREE.Object3D();
  const skidGeo = new THREE.PlaneGeometry(0.55, 1.65);
  skidGeo.rotateX(-Math.PI / 2);
  const skidMat = new THREE.MeshBasicMaterial({
    color: '#0f172a',
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, SKID_COUNT);
  skidMesh.frustumCulled = false;
  dummy.scale.setScalar(0);
  dummy.updateMatrix();
  for (let i = 0; i < SKID_COUNT; i++) {
    skidMesh.setMatrixAt(i, dummy.matrix);
  }
  skidMesh.instanceMatrix.needsUpdate = true;
  scene.add(skidMesh);
  let skidCursor = 0;

  // 5b. 3D Rigid-Body Guardrail Shatter Debris Pool (Armco steel rails & I-beam posts!)
  const DEBRIS_COUNT = 24;
  const debrisList = [];
  const railChunkGeo = new THREE.BoxGeometry(1.45, 0.34, 0.16);
  const postChunkGeo = new THREE.BoxGeometry(0.18, 1.05, 0.18);
  const railDebrisMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.78,
    roughness: 0.32,
  });
  const postDebrisMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    metalness: 0.72,
    roughness: 0.45,
  });
  for (let i = 0; i < DEBRIS_COUNT; i++) {
    const isRail = i % 3 !== 0;
    const mesh = new THREE.Mesh(isRail ? railChunkGeo : postChunkGeo, isRail ? railDebrisMat : postDebrisMat);
    mesh.visible = false;
    scene.add(mesh);
    debrisList.push({
      mesh,
      life: 0,
      maxLife: 1.65,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
    });
  }
  let debrisCursor = 0;

  let spawnAccum = 0;
  let skidAccum = 0;
  let flickerTime = 0;

  function spawnSmoke(x, y, z, vx, vy, vz, size = 0.7, tint = '#e2e8f0') {
    const p = smokes[smokeCursor];
    smokeCursor = (smokeCursor + 1) % SMOKE_COUNT;
    p.life = p.maxLife;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
    p.baseSize = size;
    p.mat.color.set(tint);
    p.mat.rotation = Math.random() * Math.PI * 2;
    p.sprite.visible = true;
  }

  function spawnSpark(x, y, z, vx, vy, vz, color = '#fde047', size = 0.42) {
    const p = sparks[sparkCursor];
    sparkCursor = (sparkCursor + 1) % SPARK_COUNT;
    p.life = p.maxLife;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
    p.size = size;
    p.mat.color.set(color);
    p.sprite.visible = true;
  }

  function spawnPlasma(x, y, z, vx, vy, vz, color = '#38bdf8', size = 0.9) {
    const p = plasmas[plasmaCursor];
    plasmaCursor = (plasmaCursor + 1) % PLASMA_COUNT;
    p.life = p.maxLife;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
    p.size = size;
    p.mat.color.set(color);
    p.sprite.visible = true;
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
    flickerTime += dt * 42;

    const visualHeading = carState.heading + (carState.driftAngle || 0);
    const fx = Math.sin(visualHeading);
    const fz = Math.cos(visualHeading);
    const rx = -fz;
    const rz = fx;

    // Live Dual Nitro Afterburner Jets attached to rear exhaust tips
    if (carState.boostActive) {
      afterburnerGroup.visible = true;
      afterburnerGroup.position.set(carState.x, carState.y, carState.z);
      afterburnerGroup.rotation.y = visualHeading;
      const pulse = 0.85 + Math.sin(flickerTime) * 0.22 + Math.cos(flickerTime * 1.7) * 0.12;
      for (const jet of jetPairs) {
        jet.scale.set(0.95 + Math.random() * 0.15, 0.95 + Math.random() * 0.15, pulse);
      }
    } else {
      afterburnerGroup.visible = false;
    }

    // Persistent rubber skid marks behind both rear wheels during Drift
    if (carState.drifting && carState.speed > 12) {
      skidAccum += dt;
      if (skidAccum >= 0.025) {
        skidAccum = 0;
        for (const side of [-1.56, 1.56]) {
          const wx = carState.x - fx * 2.21 + rx * side;
          const wy = carState.y + 0.02;
          const wz = carState.z - fz * 2.21 + rz * side;
          stampSkidMark(wx, wy, wz, visualHeading);
        }
      }
    }

    spawnAccum += dt;
    if (spawnAccum >= 0.018) {
      spawnAccum = 0;

      // Billowing volumetric tire smoke & glowing drift sparks
      if (carState.drifting) {
        const sparkColor =
          carState.driftLevel >= 2 ? '#38bdf8' : carState.driftLevel === 1 ? '#facc15' : '#fb923c';

        for (const side of [-1.56, 1.56]) {
          const wx = carState.x - fx * 2.35 + rx * side;
          const wy = carState.y + 0.34;
          const wz = carState.z - fz * 2.35 + rz * side;

          spawnSmoke(
            wx + (Math.random() - 0.5) * 0.32,
            wy + 0.1,
            wz + (Math.random() - 0.5) * 0.32,
            -fx * 2.6 + (Math.random() - 0.5) * 2.2,
            1.2 + Math.random() * 1.1,
            -fz * 2.6 + (Math.random() - 0.5) * 2.2,
            1.16 + Math.random() * 0.4,
            '#e2e8f0',
          );

          if (Math.random() < 0.85) {
            spawnSpark(
              wx,
              wy + 0.04,
              wz,
              -fx * 11 + (Math.random() - 0.5) * 5.5,
              1.8 + Math.random() * 2.8,
              -fz * 11 + (Math.random() - 0.5) * 5.5,
              sparkColor,
              0.50 + Math.random() * 0.25,
            );
          }
        }
      }

      // Metallic additive sparks on wall impact
      if (carState.wallHitImpact > 0.22 && carState.wallHitSide) {
        const side = carState.wallHitSide * 1.84;
        const sx = carState.x + rx * side;
        const sy = carState.y + 0.85;
        const sz = carState.z + rz * side;
        for (let k = 0; k < 3; k++) {
          spawnSpark(
            sx,
            sy,
            sz,
            -fx * 9 - rx * carState.wallHitSide * 4 + (Math.random() - 0.5) * 4,
            2.4 + Math.random() * 3.6,
            -fz * 9 - rz * carState.wallHitSide * 4 + (Math.random() - 0.5) * 4,
            '#fde047',
            0.60,
          );
        }
      }

      // Trailing Nitro plasma glow puffs from dual rear exhausts
      if (carState.boostActive) {
        for (const ex of [-0.78, 0.78]) {
          const px = carState.x - fx * 4.0 + rx * ex;
          const py = carState.y + 0.61;
          const pz = carState.z - fz * 4.0 + rz * ex;
          spawnPlasma(
            px,
            py,
            pz,
            -fx * 13 + (Math.random() - 0.5) * 1.4,
            0.3 + Math.random() * 0.6,
            -fz * 13 + (Math.random() - 0.5) * 1.4,
            Math.random() < 0.45 ? '#bae6fd' : '#0ea5e9',
            1.1 + Math.random() * 0.4,
          );
        }
      }
    }

    // Integrate billowing volumetric tire smoke
    for (let i = 0; i < SMOKE_COUNT; i++) {
      const p = smokes[i];
      if (p.life > 0) {
        p.life -= dt;
        const t = 1 - Math.max(0, p.life / p.maxLife);
        p.pos.addScaledVector(p.vel, dt);
        p.vel.multiplyScalar(1 - dt * 1.8);
        p.sprite.position.copy(p.pos);
        const scale = p.baseSize * (0.75 + t * 2.45);
        p.sprite.scale.set(scale, scale, 1);
        p.mat.rotation += p.rotSpeed * dt;
        // Smooth fade-in then organic fade-out
        p.mat.opacity = t < 0.15 ? (t / 0.15) * 0.52 : (1 - t) * 0.52;
      } else {
        p.sprite.visible = false;
      }
    }

    // Integrate glowing additive sparks
    for (let i = 0; i < SPARK_COUNT; i++) {
      const p = sparks[i];
      if (p.life > 0) {
        p.life -= dt;
        const lifeRatio = Math.max(0, p.life / p.maxLife);
        p.vel.y -= 11 * dt;
        p.pos.addScaledVector(p.vel, dt);
        p.sprite.position.copy(p.pos);
        const s = p.size * (0.4 + lifeRatio * 0.9);
        p.sprite.scale.set(s, s, 1);
        p.mat.opacity = lifeRatio;
      } else {
        p.sprite.visible = false;
      }
    }

    // Integrate Nitro plasma trail puffs
    for (let i = 0; i < PLASMA_COUNT; i++) {
      const p = plasmas[i];
      if (p.life > 0) {
        p.life -= dt;
        const lifeRatio = Math.max(0, p.life / p.maxLife);
        p.pos.addScaledVector(p.vel, dt);
        p.sprite.position.copy(p.pos);
        const s = p.size * (1.25 - lifeRatio * 0.45);
        p.sprite.scale.set(s, s, 1);
        p.mat.opacity = lifeRatio * 0.85;
      } else {
        p.sprite.visible = false;
      }
    }

    // Update tumbling 3D guardrail shatter debris with real gravity & ground bounce
    for (const d of debrisList) {
      if (d.life > 0) {
        d.life -= dt;
        d.vel.y -= 26.0 * dt;
        d.pos.addScaledVector(d.vel, dt);
        if (d.pos.y < -0.15) {
          d.pos.y = -0.15;
          d.vel.y = Math.abs(d.vel.y) * 0.38;
          d.vel.x *= 0.72;
          d.vel.z *= 0.72;
        }
        d.mesh.position.copy(d.pos);
        d.mesh.rotation.x += d.rotVel.x * dt;
        d.mesh.rotation.y += d.rotVel.y * dt;
        d.mesh.rotation.z += d.rotVel.z * dt;
        const fade = Math.min(1, d.life / 0.35);
        d.mesh.scale.setScalar(Math.max(0.01, fade));
      } else {
        d.mesh.visible = false;
      }
    }
  }

  /**
   * Launches 20 tumbling 3D metallic Armco guardrail beams & steel posts + hot sparks
   * & impact dust carried along the car's exact crash velocity vector!
   */
  function triggerGuardrailSmash(hit) {
    if (!hit) return;
    const nx = hit.nx ?? 1;
    const nz = hit.nz ?? 0;
    const carryVx = (hit.vx ?? 0) * 0.35;
    const carryVz = (hit.vz ?? 0) * 0.35;
    for (let i = 0; i < 20; i++) {
      const d = debrisList[debrisCursor];
      debrisCursor = (debrisCursor + 1) % DEBRIS_COUNT;
      d.life = d.maxLife;
      d.pos.set(
        hit.x + (Math.random() - 0.5) * 2.6,
        hit.y + Math.random() * 0.85,
        hit.z + (Math.random() - 0.5) * 2.6,
      );
      const outSpd = 10 + Math.random() * 16;
      d.vel.set(
        nx * outSpd + carryVx + (Math.random() - 0.5) * 9,
        6.5 + Math.random() * 10.5,
        nz * outSpd + carryVz + (Math.random() - 0.5) * 9,
      );
      d.rotVel.set(
        (Math.random() - 0.5) * 16,
        (Math.random() - 0.5) * 16,
        (Math.random() - 0.5) * 16,
      );
      d.mesh.position.copy(d.pos);
      d.mesh.scale.setScalar(1);
      d.mesh.visible = true;
    }
    for (let s = 0; s < 24; s++) {
      spawnSpark(
        hit.x,
        hit.y + 0.35,
        hit.z,
        nx * (9 + Math.random() * 14) + carryVx * 0.5 + (Math.random() - 0.5) * 10,
        3.5 + Math.random() * 8,
        nz * (9 + Math.random() * 14) + carryVz * 0.5 + (Math.random() - 0.5) * 10,
        s % 2 === 0 ? '#fde047' : '#fb923c',
        0.65,
      );
    }
    for (let m = 0; m < 10; m++) {
      spawnSmoke(
        hit.x + (Math.random() - 0.5) * 1.8,
        hit.y + 0.4,
        hit.z + (Math.random() - 0.5) * 1.8,
        nx * (4 + Math.random() * 6) + (Math.random() - 0.5) * 4,
        2.2 + Math.random() * 3.5,
        nz * (4 + Math.random() * 6) + (Math.random() - 0.5) * 4,
        1.15 + Math.random() * 0.45,
        '#cbd5e1',
      );
    }
  }

  function triggerExplosion(x, y, z) {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 7 + Math.random() * 13;
      spawnSpark(
        x + (Math.random() - 0.5) * 1.1,
        y + 0.7 + Math.random() * 0.6,
        z + (Math.random() - 0.5) * 1.1,
        Math.cos(a) * spd,
        4.5 + Math.random() * 8.5,
        Math.sin(a) * spd,
        i % 2 === 0 ? '#fb923c' : '#fde047',
        0.78,
      );
    }
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * 5.5;
      spawnSmoke(
        x + (Math.random() - 0.5) * 1.2,
        y + 0.7 + Math.random() * 0.7,
        z + (Math.random() - 0.5) * 1.2,
        Math.cos(a) * spd,
        2.5 + Math.random() * 4.2,
        Math.sin(a) * spd,
        1.15,
        '#94a3b8',
      );
    }
  }

  /**
   * Fires hot orange-amber exhaust pop/backfire flashes & embers from both rear tailpipes
   * in exact sync with CarAudioEngine high-RPM overrun pops & PDK upshift barks.
   */
  function triggerBackfire(carState) {
    const visualHeading = carState.heading + (carState.driftAngle || 0);
    const fx = Math.sin(visualHeading);
    const fz = Math.cos(visualHeading);
    const rx = -fz;
    const rz = fx;

    for (const ex of [-0.78, 0.78]) {
      const px = carState.x - fx * 3.88 + rx * ex;
      const py = carState.y + 0.61;
      const pz = carState.z - fz * 3.88 + rz * ex;

      // Bright incandescent core pop flash
      spawnPlasma(px, py, pz, -fx * 8, 0.2, -fz * 8, '#fb923c', 1.56);
      // Hot ember sparks
      for (let k = 0; k < 2; k++) {
        spawnSpark(
          px,
          py,
          pz,
          -fx * (10 + Math.random() * 5) + (Math.random() - 0.5) * 2.5,
          0.6 + Math.random() * 1.4,
          -fz * (10 + Math.random() * 5) + (Math.random() - 0.5) * 2.5,
          k === 0 ? '#fde047' : '#f97316',
          0.38,
        );
      }
    }
  }

  return { update, triggerExplosion, triggerBackfire, triggerGuardrailSmash };
}
