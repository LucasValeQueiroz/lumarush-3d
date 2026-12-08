import * as THREE from 'three';
import { GROUND_Y, isNearTrack } from './worldArt.js';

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

export function createLivingFauna(scene, detailGroup, track) {
  const birds = [];
  const butterflies = [];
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

  // 2. 48 Colorful Meadow Butterflies fluttering above roadside grass & flowers
  const wingGeo = createButterflyWingGeometry();
  const butterflyColors = ['#fb923c', '#38bdf8', '#fde047', '#f472b6', '#a78bfa'];
  const butterflyMats = butterflyColors.map(
    (c) =>
      new THREE.MeshBasicMaterial({
        color: c,
        side: THREE.DoubleSide,
      }),
  );

  for (let i = 0; i < 48; i++) {
    const sample = track.samples[(i * 7) % track.samples.length];
    const side = i % 2 === 0 ? 1 : -1;
    const dist = track.halfWidth + 4.0 + (i % 5) * 2.4;
    const bx = sample.x + sample.rx * side * dist;
    const bz = sample.z + sample.rz * side * dist;
    if (isNearTrack(track, bx, bz, track.halfWidth + 2.8)) continue;

    const bf = new THREE.Group();
    const mat = butterflyMats[i % butterflyMats.length];
    const lw = new THREE.Mesh(wingGeo, mat);
    lw.scale.x = -1;
    const rw = new THREE.Mesh(wingGeo, mat);
    bf.add(lw, rw);
    bf.scale.setScalar(0.85 + (i % 3) * 0.22);
    detailGroup.add(bf);

    butterflies.push({
      root: bf,
      lw,
      rw,
      baseX: bx,
      baseY: GROUND_Y + 1.15 + (i % 4) * 0.45,
      baseZ: bz,
      phase: i * 1.37,
      speed: 1.4 + (i % 4) * 0.35,
      flapFreq: 14 + (i % 5) * 2.2,
    });
  }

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

  function update(elapsed) {
    // Update soaring alpine birds with realistic glide-flap rhythm & turn banking
    for (const b of birds) {
      const a = elapsed * b.speed + b.phase;
      const x = b.centerX + Math.cos(a) * b.radiusX;
      const z = b.centerZ + Math.sin(a) * b.radiusZ;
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

    // Update fluttering meadow butterflies in figure-8 flight paths
    for (const bf of butterflies) {
      const t = elapsed * bf.speed + bf.phase;
      const x = bf.baseX + Math.sin(t) * 2.4;
      const z = bf.baseZ + Math.sin(t * 2) * 1.4;
      const y = bf.baseY + Math.sin(t * 2.7) * 0.45;
      bf.root.position.set(x, y, z);
      bf.root.rotation.y = Math.atan2(Math.cos(t) * 2.4, Math.cos(t * 2) * 2.8);

      const flap = Math.abs(Math.sin(elapsed * bf.flapFreq + bf.phase)) * 1.15 - 0.15;
      bf.lw.rotation.y = flap;
      bf.rw.rotation.y = -flap;
    }

    // Update gliding koi fish beneath lake surface
    for (const k of kois) {
      const a = elapsed * k.speed + k.phase;
      const x = k.cx + Math.cos(a) * k.radius;
      const z = k.cz + Math.sin(a) * k.radius;
      k.mesh.position.set(x, GROUND_Y + 0.04, z);
      k.mesh.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a));
    }
  }

  return { update };
}
