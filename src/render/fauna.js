import * as THREE from 'three';
import { GROUND_Y, getTerrainHeight, isNearTrack } from './worldArt.js';

/**
 * Living Valley Fauna system for Sunny Valley:
 *  1. Sculpted soaring Alpine Birds (tapered fuselage, fanned tail, cambered flapping
 *     wings with dark wingtips, realistic glide-flap cycles & turn banking).
 *  2. 48 colorful fluttering Meadow Butterflies (Monarch orange, Morpho blue,
 *     Sulphur yellow, Swallowtail pink) dancing above trackside grass & wildflowers.
 *  3. Gliding Golden Koi Fish swimming smoothly beneath the turquoise lake surface.
 */

function createSculptedBirdMesh(bodyColor = '#f8fafc', tipColor = '#1e293b') {
  const bird = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.55 });
  const tipMat = new THREE.MeshStandardMaterial({ color: tipColor, roughness: 0.65 });
  const beakMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.45 });

  // Streamlined avian body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), bodyMat);
  body.scale.set(0.7, 0.58, 2.35);
  bird.add(body);

  // Fanned tail
  const tailGeo = new THREE.ConeGeometry(0.34, 0.72, 4);
  tailGeo.rotateX(-Math.PI / 2);
  tailGeo.scale(1.2, 0.16, 1);
  const tail = new THREE.Mesh(tailGeo, tipMat);
  tail.position.set(0, 0.04, -0.82);
  bird.add(tail);

  // Golden beak
  const beakGeo = new THREE.ConeGeometry(0.08, 0.3, 6);
  beakGeo.rotateX(Math.PI / 2);
  const beak = new THREE.Mesh(beakGeo, beakMat);
  beak.position.set(0, 0.02, 0.82);
  bird.add(beak);

  // Sculpted cambered wings (inner wing + dark outer primary wingtip)
  const innerWingGeo = new THREE.BoxGeometry(1.15, 0.055, 0.48);
  const outerWingGeo = new THREE.BoxGeometry(0.75, 0.04, 0.34);

  const leftPivot = new THREE.Group();
  leftPivot.position.set(-0.18, 0.06, 0.05);
  const lwInner = new THREE.Mesh(innerWingGeo, bodyMat);
  lwInner.position.set(-0.56, 0, 0);
  const lwOuter = new THREE.Mesh(outerWingGeo, tipMat);
  lwOuter.position.set(-1.38, -0.02, -0.06);
  lwOuter.rotation.y = 0.22;
  leftPivot.add(lwInner, lwOuter);

  const rightPivot = new THREE.Group();
  rightPivot.position.set(0.18, 0.06, 0.05);
  const rwInner = new THREE.Mesh(innerWingGeo, bodyMat);
  rwInner.position.set(0.56, 0, 0);
  const rwOuter = new THREE.Mesh(outerWingGeo, tipMat);
  rwOuter.position.set(1.38, -0.02, -0.06);
  rwOuter.rotation.y = -0.22;
  rightPivot.add(rwInner, rwOuter);

  bird.add(leftPivot, rightPivot);
  return { root: bird, leftPivot, rightPivot };
}

function createButterflyWingGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.14, 0.22, 0.36, 0.24, 0.32, 0.04);
  shape.bezierCurveTo(0.28, -0.06, 0.26, -0.18, 0.14, -0.2);
  shape.bezierCurveTo(0.06, -0.21, 0.02, -0.1, 0, 0);
  return new THREE.ShapeGeometry(shape, 8);
}

export function createLivingFauna(scene, detailGroup, track, flowerPatches = []) {
  const birds = [];
  const butterflies = [];
  const dragonflies = [];
  const kois = [];

  // 1. Soaring Alpine Birds (14 birds in thermal flocks over the valley & lake)
  const birdPalettes = [
    ['#f8fafc', '#1e293b'], // Alpine gull
    ['#fef3c7', '#78350f'], // Golden eagle / kite
    ['#e0f2fe', '#0369a1'], // Sky swallow
  ];
  for (let i = 0; i < 14; i++) {
    const [cBody, cTip] = birdPalettes[i % birdPalettes.length];
    const b = createSculptedBirdMesh(cBody, cTip);
    const scale = 0.72 + (i % 4) * 0.16;
    b.root.scale.setScalar(scale);
    scene.add(b.root);

    birds.push({
      ...b,
      centerX: 88 + ((i * 47) % 90) - 45,
      centerZ: 28 + ((i * 63) % 110) - 55,
      radiusX: 34 + (i % 5) * 16,
      radiusZ: 28 + ((i + 2) % 5) * 15,
      height: 22 + (i % 6) * 6.5,
      speed: 0.24 + (i % 4) * 0.065,
      phase: (i / 14) * Math.PI * 2,
      flapSpeed: 5.5 + (i % 3) * 1.4,
    });
  }

  // 2. 56 Colorful Meadow Butterflies anchored directly to real wildflower patches
  //    (they forage, descend to land & rest on blossoms, and scatter upward when cars roar past!)
  const wingGeo = createButterflyWingGeometry();
  const butterflyColors = ['#fb923c', '#38bdf8', '#fde047', '#f472b6', '#a78bfa'];
  const butterflyMats = butterflyColors.map(
    (c) =>
      new THREE.MeshBasicMaterial({
        color: c,
        side: THREE.DoubleSide,
      }),
  );

  const bfCount = 56;
  for (let i = 0; i < bfCount; i++) {
    let bx;
    let bz;
    if (flowerPatches.length > 0) {
      const patch = flowerPatches[i % flowerPatches.length];
      bx = patch.x + Math.cos(i * 2.1) * 1.4;
      bz = patch.z + Math.sin(i * 2.1) * 1.4;
    } else {
      const sample = track.samples[(i * 7) % track.samples.length];
      const side = i % 2 === 0 ? 1 : -1;
      const dist = track.halfWidth + 4.0 + (i % 5) * 2.4;
      bx = sample.x + sample.rx * side * dist;
      bz = sample.z + sample.rz * side * dist;
    }
    if (isNearTrack(track, bx, bz, track.halfWidth + 2.6)) continue;

    const bf = new THREE.Group();
    const mat = butterflyMats[i % butterflyMats.length];
    const lw = new THREE.Mesh(wingGeo, mat);
    lw.scale.x = -1;
    const rw = new THREE.Mesh(wingGeo, mat);
    bf.add(lw, rw);
    bf.scale.setScalar(0.85 + (i % 3) * 0.22);
    detailGroup.add(bf);

    const groundY = getTerrainHeight(bx, bz, track);
    butterflies.push({
      root: bf,
      lw,
      rw,
      baseX: bx,
      groundY,
      baseY: groundY + 0.85 + (i % 4) * 0.32,
      baseZ: bz,
      phase: i * 1.37,
      speed: 1.25 + (i % 4) * 0.32,
      flapFreq: 14 + (i % 5) * 2.2,
      scatterLift: 0,
    });
  }

  // 2b. 16 Iridescent Meadow Dragonflies darting & hovering above lake reeds & flowers
  const dfBodyGeo = new THREE.CylinderGeometry(0.025, 0.018, 0.42, 5);
  dfBodyGeo.rotateX(Math.PI / 2);
  const dfWingGeo = new THREE.PlaneGeometry(0.46, 0.08);
  const dfWingMat = new THREE.MeshBasicMaterial({
    color: '#e0f2fe',
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const dfBodyColors = ['#06b6d4', '#10b981', '#3b82f6'];
  for (let i = 0; i < 16; i++) {
    const df = new THREE.Group();
    const body = new THREE.Mesh(
      dfBodyGeo,
      new THREE.MeshBasicMaterial({ color: dfBodyColors[i % dfBodyColors.length] }),
    );
    const w1 = new THREE.Mesh(dfWingGeo, dfWingMat);
    w1.position.set(0, 0.02, 0.04);
    const w2 = new THREE.Mesh(dfWingGeo, dfWingMat);
    w2.position.set(0, 0.02, -0.04);
    df.add(body, w1, w2);
    detailGroup.add(df);

    const patch = flowerPatches.length > 0 ? flowerPatches[(i * 3) % flowerPatches.length] : null;
    dragonflies.push({
      root: df,
      w1,
      w2,
      cx: patch ? patch.x : 68 + (i % 4) * 8,
      cz: patch ? patch.z : 112 + Math.floor(i / 4) * 6,
      phase: i * 1.9,
      speed: 2.1 + (i % 3) * 0.45,
    });
  }

  // 2c. 110 Sunlit Drifting Meadow Pollen / Dandelion Motes (1 single Points draw call!)
  const moteCount = 110;
  const motePos = new Float32Array(moteCount * 3);
  const moteBase = [];
  for (let i = 0; i < moteCount; i++) {
    const s = track.samples[(i * 3) % track.samples.length];
    const side = i % 2 === 0 ? 1 : -1;
    const dist = track.halfWidth + 3.0 + (i % 7) * 3.2;
    const mx = s.x + s.rx * side * dist;
    const my = GROUND_Y + 0.8 + (i % 5) * 0.9;
    const mz = s.z + s.rz * side * dist;
    motePos[i * 3] = mx;
    motePos[i * 3 + 1] = my;
    motePos[i * 3 + 2] = mz;
    moteBase.push({ x: mx, y: my, z: mz, phase: i * 0.83 });
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: '#fef9c3',
    size: 0.24,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const pollenMotes = new THREE.Points(moteGeo, moteMat);
  detailGroup.add(pollenMotes);

  // 3. Gliding Golden Koi Fish in the Turquoise Valley Lake (x ≈ 68, z ≈ 112)
  const koiBodyGeo = new THREE.SphereGeometry(0.28, 8, 6);
  koiBodyGeo.scale(0.55, 0.45, 2.2);
  const koiColors = ['#f97316', '#fef08a', '#ffffff', '#ef4444'];
  for (let i = 0; i < 10; i++) {
    const koi = new THREE.Mesh(
      koiBodyGeo,
      new THREE.MeshStandardMaterial({ color: koiColors[i % koiColors.length], roughness: 0.25 }),
    );
    detailGroup.add(koi);
    kois.push({
      mesh: koi,
      cx: 66 + (i % 3) * 6,
      cz: 112 + Math.floor(i / 3) * 5,
      radius: 4.5 + (i % 4) * 2.2,
      speed: 0.45 + (i % 3) * 0.14,
      phase: (i / 10) * Math.PI * 2,
    });
  }

  const BIRD_CULL_SQ = 240 * 240;
  const BUTTERFLY_CULL_SQ = 85 * 85;
  const LAKE_CULL_SQ = 145 * 145;
  const LAKE_CENTER_X = 70;
  const LAKE_CENTER_Z = 118;

  let enabled = true;

  function setVisible(visible) {
    enabled = Boolean(visible);
    if (!enabled) {
      for (const b of birds) b.root.visible = false;
      for (const bf of butterflies) bf.root.visible = false;
      for (const df of dragonflies) df.root.visible = false;
      for (const k of kois) k.mesh.visible = false;
      pollenMotes.visible = false;
    } else {
      pollenMotes.visible = true;
    }
  }

  function update(elapsed, carX = 9999, carZ = 9999) {
    if (!enabled) return;
    const hasCarPos = carX < 9000;

    // Update soaring alpine birds with distance culling (skips 7 sub-mesh draw calls per far bird)
    for (const b of birds) {
      const a = elapsed * b.speed + b.phase;
      const x = b.centerX + Math.cos(a) * b.radiusX;
      const z = b.centerZ + Math.sin(a) * b.radiusZ;
      if (hasCarPos) {
        const dxb = x - carX;
        const dzb = z - carZ;
        const visible = dxb * dxb + dzb * dzb <= BIRD_CULL_SQ;
        b.root.visible = visible;
        if (!visible) continue;
      }

      const y = b.height + Math.sin(elapsed * 0.9 + b.phase) * 2.4;
      const dx = -Math.sin(a) * b.radiusX;
      const dz = Math.cos(a) * b.radiusZ;
      b.root.position.set(x, y, z);
      b.root.rotation.y = Math.atan2(dx, dz);
      b.root.rotation.z = -0.22; // Graceful inward bank into thermal circle

      // Alternate active flapping with serene gliding
      const glideCycle = Math.sin(elapsed * 0.65 + b.phase);
      const flapAmp = glideCycle > -0.15 ? 0.55 : 0.08;
      const flap = Math.sin(elapsed * b.flapSpeed + b.phase) * flapAmp;
      b.leftPivot.rotation.z = flap;
      b.rightPivot.rotation.z = -flap;
    }

    // Update foraging butterflies with 85m proximity culling (skips ~80% of butterfly wing draw calls!)
    for (const bf of butterflies) {
      const dxCar = bf.baseX - carX;
      const dzCar = bf.baseZ - carZ;
      const distSq = dxCar * dxCar + dzCar * dzCar;
      if (hasCarPos && distSq > BUTTERFLY_CULL_SQ) {
        bf.root.visible = false;
        continue;
      }
      bf.root.visible = true;

      const nearCar = distSq < 225; // within 15m of car!
      const targetScatter = nearCar ? 1 : 0;
      bf.scatterLift += (targetScatter - bf.scatterLift) * 0.12;

      const restWave = Math.sin(elapsed * 0.55 + bf.phase);
      const isResting = restWave < -0.58 && bf.scatterLift < 0.15;

      const t = elapsed * bf.speed + bf.phase;
      const radiusScale = isResting ? 0.12 : 1.0 + bf.scatterLift * 0.65;
      const x = bf.baseX + Math.sin(t) * 2.1 * radiusScale;
      const z = bf.baseZ + Math.sin(t * 2) * 1.25 * radiusScale;
      const y = isResting
        ? (bf.groundY ?? GROUND_Y) + 0.64
        : bf.baseY + Math.sin(t * 2.7) * 0.42 + bf.scatterLift * 2.2;

      bf.root.position.set(x, y, z);
      bf.root.rotation.y = Math.atan2(Math.cos(t) * 2.1, Math.cos(t * 2) * 2.5);

      const flapSpeed = isResting ? 2.5 : bf.flapFreq * (1 + bf.scatterLift * 0.5);
      const flap = isResting
        ? 0.65 + Math.sin(elapsed * flapSpeed + bf.phase) * 0.25
        : Math.abs(Math.sin(elapsed * flapSpeed + bf.phase)) * 1.15 - 0.15;
      bf.lw.rotation.y = flap;
      bf.rw.rotation.y = -flap;
    }

    // Distance-cull lake dragonflies (48 draw calls) & koi fish (10 draw calls) when far from the lake!
    const dxLake = LAKE_CENTER_X - carX;
    const dzLake = LAKE_CENTER_Z - carZ;
    const nearLake = !hasCarPos || dxLake * dxLake + dzLake * dzLake <= LAKE_CULL_SQ;

    for (const df of dragonflies) {
      df.root.visible = nearLake;
      if (!nearLake) continue;
      const t = elapsed * df.speed + df.phase;
      const dart = Math.sin(t) + Math.sin(t * 2.3) * 0.35;
      const x = df.cx + dart * 2.6;
      const z = df.cz + Math.cos(t * 1.4) * 2.2;
      const y = GROUND_Y + 1.1 + Math.sin(t * 3.1) * 0.32;
      df.root.position.set(x, y, z);
      df.root.rotation.y = Math.atan2(Math.cos(t) * 2.6, -Math.sin(t * 1.4) * 2.2);
      const buzz = Math.sin(elapsed * 42 + df.phase) * 0.42;
      df.w1.rotation.z = buzz;
      df.w2.rotation.z = -buzz;
    }

    // Drift sunlit meadow pollen motes lazily across the breeze
    const pAttr = pollenMotes.geometry.attributes.position;
    for (let i = 0; i < moteBase.length; i++) {
      const mb = moteBase[i];
      pAttr.setXYZ(
        i,
        mb.x + Math.sin(elapsed * 0.45 + mb.phase) * 2.8,
        mb.y + Math.sin(elapsed * 0.72 + mb.phase * 1.3) * 0.65,
        mb.z + Math.cos(elapsed * 0.38 + mb.phase) * 2.4,
      );
    }
    pAttr.needsUpdate = true;

    // Update gliding koi fish beneath lake surface (only when near the lake)
    for (const k of kois) {
      k.mesh.visible = nearLake;
      if (!nearLake) continue;
      const a = elapsed * k.speed + k.phase;
      const x = k.cx + Math.cos(a) * k.radius;
      const z = k.cz + Math.sin(a) * k.radius;
      k.mesh.position.set(x, GROUND_Y + 0.04, z);
      k.mesh.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a));
    }
  }

  return { update, setVisible };
}
