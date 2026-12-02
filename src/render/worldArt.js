import * as THREE from 'three';

/**
 * Rich Pixar / Forza Horizon-inspired procedural world art for Sunny Valley:
 * - Sculpted multi-octave alpine mountain range with vertex-colored rock & organic snowlines
 * - Layered Pixar broadleaf oaks (with sun-kissed highlights), alpine pines, and flowering Ipê/Sakura trees
 * - Reflective turquoise valley lake, festive LUMAIRAM race grandstands, spinning windmill, and soaring birds
 * Every prop is mathematically checked against all track samples to guarantee zero road invasion.
 */

export const GROUND_Y = -0.35;

export function isNearTrack(track, x, z, minDist) {
  const minDistSq = minDist * minDist;
  for (let k = 0; k < track.samples.length; k++) {
    const o = track.samples[k];
    const dx = x - o.x;
    const dz = z - o.z;
    if (dx * dx + dz * dz < minDistSq) return true;
  }
  return false;
}

/**
 * Builds an organic, sculpted alpine mountain geometry with irregular ridges
 * and vertex-colored elevation bands (forest -> slate rock -> snow cap).
 */
function createSculptedMountainGeometry(radius, height, seed) {
  const geo = new THREE.ConeGeometry(radius, height, 32, 12, false);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const cForest = new THREE.Color('#3b8c52');
  const cRockLow = new THREE.Color('#5a758c');
  const cRockHigh = new THREE.Color('#7c95ad');
  const cSnow = new THREE.Color('#f8fafc');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    let vy = pos.getY(i); // -height/2 .. +height/2
    let vz = pos.getZ(i);

    const hNorm = (vy + height * 0.5) / height; // 0 at base, 1 at peak
    const angle = Math.atan2(vz, vx);
    const radialDist = Math.hypot(vx, vz);

    // Multi-octave organic ridge displacement (strongest mid-slope, smooth at peak)
    const ridge1 = Math.sin(angle * 3 + seed) * 0.18;
    const ridge2 = Math.cos(angle * 5 - seed * 1.7) * 0.11;
    const ridge3 = Math.sin(angle * 8 + hNorm * 4 + seed * 0.6) * 0.05;
    const bulge = 1 + (ridge1 + ridge2 + ridge3) * (1 - hNorm * 0.72) * Math.sin(hNorm * Math.PI);

    if (radialDist > 0.001) {
      vx *= bulge;
      vz *= bulge;
    }

    // Slight organic height undulation along ridges
    vy += (ridge1 * 0.35 + ridge2 * 0.25) * height * hNorm * (1 - hNorm);
    pos.setXYZ(i, vx, vy, vz);

    // Irregular natural snowline & elevation vertex coloring
    const snowNoise = Math.sin(angle * 4 + seed) * 0.07 + Math.cos(angle * 7 - seed) * 0.04;
    const snowLine = 0.62 + snowNoise;

    if (hNorm < 0.22) {
      tmp.copy(cForest).lerp(cRockLow, hNorm / 0.22);
    } else if (hNorm < snowLine - 0.08) {
      tmp.copy(cRockLow).lerp(cRockHigh, (hNorm - 0.22) / Math.max(0.01, snowLine - 0.3));
    } else if (hNorm < snowLine) {
      tmp.copy(cRockHigh).lerp(cSnow, (hNorm - (snowLine - 0.08)) / 0.08);
    } else {
      tmp.copy(cSnow);
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export function addAlpineRangeAndHills(scene, track) {
  const center = { x: 112, z: 18 };

  // 1. Soft sunlit rolling hills ringing the valley
  const hillGeo = new THREE.SphereGeometry(1, 32, 20);
  const hillMats = [
    new THREE.MeshStandardMaterial({ color: '#4fc045', roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ color: '#3fae56', roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: '#5ccb4d', roughness: 0.86 }),
  ];

  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const rx = 56 + (i % 4) * 15;
    const ry = 20 + (i % 5) * 6;
    const rz = 52 + ((i + 2) % 4) * 15;
    const maxFootprint = Math.max(rx, rz);

    let dist = 285 + (i % 3) * 35;
    let hx = center.x + Math.cos(angle) * dist;
    let hz = center.z + Math.sin(angle) * dist;

    const requiredClearance = track.halfWidth + maxFootprint + 28;
    while (isNearTrack(track, hx, hz, requiredClearance) && dist < 580) {
      dist += 28;
      hx = center.x + Math.cos(angle) * dist;
      hz = center.z + Math.sin(angle) * dist;
    }

    const hill = new THREE.Mesh(hillGeo, hillMats[i % hillMats.length]);
    hill.scale.set(rx, ry, rz);
    hill.position.set(hx, -5, hz);
    scene.add(hill);
  }

  // 2. Sculpted organic alpine mountain range with vertex colors
  const mountainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.02,
    flatShading: false,
  });

  // Reuse 4 varied sculpted mountain geometries rotated/scaled for fast load + rich variety
  const mountainGeos = [0.7, 2.3, 4.1, 5.8].map((seed) =>
    createSculptedMountainGeometry(1, 1, seed),
  );

  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 + 0.1;
    const width = 95 + (i % 4) * 24;
    const height = 88 + (i % 5) * 26;
    let dist = 465 + (i % 3) * 42;
    let mx = center.x + Math.cos(angle) * dist;
    let mz = center.z + Math.sin(angle) * dist;

    while (isNearTrack(track, mx, mz, track.halfWidth + width + 45) && dist < 680) {
      dist += 30;
      mx = center.x + Math.cos(angle) * dist;
      mz = center.z + Math.sin(angle) * dist;
    }

    const mountain = new THREE.Mesh(mountainGeos[i % mountainGeos.length], mountainMat);
    mountain.scale.set(width, height, width * (0.85 + (i % 3) * 0.12));
    mountain.rotation.y = i * 1.1;
    mountain.position.set(mx, height * 0.44 - 6, mz);
    scene.add(mountain);
  }
}

export function addPixarVegetation(scene, detailGroup, track) {
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#7c4d2b', roughness: 0.92 });
  const pineTrunkMat = new THREE.MeshStandardMaterial({ color: '#5c3820', roughness: 0.94 });
  const rockMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.85 });

  // Multi-tone Pixar foliage palettes (shaded base -> vibrant mid -> sunlit crown)
  const oakPalettes = [
    ['#1e8449', '#2ecc71', '#82e0aa'],
    ['#196f3d', '#27ae60', '#a3e635'],
    ['#15803d', '#22c55e', '#86efac'],
  ].map((triplet) =>
    triplet.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.76 })),
  );

  // Vibrant Brazilian Ipê Amarelo & Sakura Coral accent trees!
  const blossomPalettes = [
    ['#d97706', '#facc15', '#fef08a'], // Golden Ipê
    ['#e11d48', '#fb7185', '#fecdd3'], // Coral Sakura
  ].map((triplet) =>
    triplet.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.68 })),
  );

  const pineMats = ['#14532d', '#166534', '#15803d', '#0f766e'].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }),
  );
  const bushMat = new THREE.MeshStandardMaterial({ color: '#27ae60', roughness: 0.8 });
  const flowerMats = ['#facc15', '#fb7185', '#ffffff', '#fb923c', '#c084fc'].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 }),
  );

  const trunkGeo = new THREE.CylinderGeometry(0.36, 0.72, 3.8, 12);
  const branchGeo = new THREE.CylinderGeometry(0.16, 0.28, 1.8, 8);
  const crownGeo = new THREE.SphereGeometry(2.1, 18, 14);
  const pineConeGeo = new THREE.ConeGeometry(2.3, 3.2, 16);
  const bushGeo = new THREE.SphereGeometry(1.05, 16, 12);
  const flowerGeo = new THREE.SphereGeometry(0.24, 8, 8);
  const rockGeo = new THREE.DodecahedronGeometry(0.9, 1);

  // 1. Rich multi-species Pixar forest safely clear of the 3-lane track
  const treeStep = 6;
  for (let i = 0; i < track.samples.length; i += treeStep) {
    const s = track.samples[i];
    for (const side of [-1, 1]) {
      const hash = (i * 19 + (side > 0 ? 11 : 5)) % 23;
      const dist = track.halfWidth + 9.0 + hash * 1.4;
      const tx = s.x + s.rx * side * dist;
      const tz = s.z + s.rz * side * dist;

      if (isNearTrack(track, tx, tz, track.halfWidth + 7.5)) continue;

      const tree = new THREE.Group();
      const speciesRoll = (i + (side > 0 ? 2 : 0)) % 9;
      const scale = 0.88 + (hash % 6) * 0.14;

      if (speciesRoll === 0 || speciesRoll === 3 || speciesRoll === 6) {
        // Layered 4-tier Alpine Pine
        const trunk = new THREE.Mesh(trunkGeo, pineTrunkMat);
        trunk.scale.set(0.72, 0.75, 0.72);
        trunk.position.y = 1.3;
        trunk.castShadow = true;
        tree.add(trunk);

        const pMat = pineMats[hash % pineMats.length];
        for (let tier = 0; tier < 4; tier++) {
          const cone = new THREE.Mesh(pineConeGeo, pMat);
          const sTier = 1.08 - tier * 0.2;
          cone.scale.set(sTier, sTier * 0.92, sTier);
          cone.position.y = 2.8 + tier * 1.55;
          cone.rotation.y = tier * 0.45;
          cone.castShadow = true;
          tree.add(cone);
        }
      } else {
        // Sculpted Pixar Oak or Blossom Tree (Ipê / Sakura)
        const isBlossom = speciesRoll === 8;
        const palette = isBlossom
          ? blossomPalettes[hash % blossomPalettes.length]
          : oakPalettes[hash % oakPalettes.length];

        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 1.9;
        trunk.rotation.z = ((hash % 3) - 1) * 0.06;
        trunk.castShadow = true;
        tree.add(trunk);

        const branch = new THREE.Mesh(branchGeo, trunkMat);
        branch.position.set(0.65, 3.1, 0.2);
        branch.rotation.z = -0.55;
        tree.add(branch);

        // 5-puff layered crown: shaded base, mid volume, sunlit top highlight
        const puffs = [
          [0, 4.1, 0, 1.15, 0],
          [-1.35, 3.85, 0.45, 0.82, 0],
          [1.25, 4.2, -0.35, 0.88, 1],
          [-0.45, 4.85, -0.7, 0.85, 1],
          [0.4, 5.45, 0.35, 0.76, 2],
        ];
        for (const [px, py, pz, ps, matIdx] of puffs) {
          const puff = new THREE.Mesh(crownGeo, palette[matIdx]);
          puff.position.set(px, py, pz);
          puff.scale.set(ps * 1.1, ps * 0.88, ps);
          puff.castShadow = true;
          tree.add(puff);
        }
      }

      // Always plant firmly in the meadow ground (never float beside elevated track hills!)
      tree.position.set(tx, GROUND_Y - 0.08, tz);
      tree.scale.setScalar(scale);
      tree.rotation.y = hash * 0.65;
      scene.add(tree);
    }
  }

  // 2. Roadside flowering bushes & sculpted rock clusters firmly grounded on meadow
  const bushStep = 5;
  for (let i = 2; i < track.samples.length; i += bushStep) {
    const s = track.samples[i];
    const side = i % 2 === 0 ? 1 : -1;
    const dist = track.halfWidth + 5.2 + (i % 3) * 1.4;
    const bx = s.x + s.rx * side * dist;
    const bz = s.z + s.rz * side * dist;

    if (isNearTrack(track, bx, bz, track.halfWidth + 4.8)) continue;

    if (i % 4 === 0) {
      const cluster = new THREE.Group();
      const r1 = new THREE.Mesh(rockGeo, rockMat);
      r1.scale.set(1.25, 0.68, 1.05);
      r1.castShadow = true;
      const r2 = new THREE.Mesh(rockGeo, rockMat);
      r2.scale.set(0.75, 0.5, 0.7);
      r2.position.set(0.95, -0.1, 0.4);
      cluster.add(r1, r2);
      cluster.position.set(bx, GROUND_Y + 0.22, bz);
      cluster.rotation.y = i * 0.7;
      detailGroup.add(cluster);
    } else {
      const bush = new THREE.Group();
      const b1 = new THREE.Mesh(bushGeo, bushMat);
      b1.scale.set(1.3, 0.82, 1.15);
      b1.position.y = 0.62;
      b1.castShadow = true;
      const b2 = new THREE.Mesh(bushGeo, bushMat);
      b2.scale.set(0.88, 0.68, 0.88);
      b2.position.set(0.88, 0.48, 0.25);
      bush.add(b1, b2);

      const fMat = flowerMats[i % flowerMats.length];
      for (const [fx, fy, fz] of [
        [-0.45, 1.12, 0.55],
        [0.35, 1.22, -0.35],
        [0.92, 0.9, 0.35],
        [-0.1, 1.0, -0.55],
      ]) {
        const flower = new THREE.Mesh(flowerGeo, fMat);
        flower.position.set(fx, fy, fz);
        bush.add(flower);
      }

      bush.position.set(bx, GROUND_Y - 0.05, bz);
      detailGroup.add(bush);
    }
  }
}

export function addValleyLandmarks(scene, detailGroup, track) {
  const animated = { windmillBlades: null, birds: [] };

  // 1. Reflective Turquoise Valley Lake in the central meadow (verified clear of track)
  const lakeCenter = { x: 96, z: 32 };
  if (!isNearTrack(track, lakeCenter.x, lakeCenter.z, track.halfWidth + 28)) {
    const lakeGroup = new THREE.Group();

    const shore = new THREE.Mesh(
      new THREE.CylinderGeometry(36, 39, 0.25, 32),
      new THREE.MeshStandardMaterial({ color: '#e9d5a1', roughness: 0.92 }),
    );
    shore.scale.set(1.35, 1, 0.82);
    shore.position.y = -0.3;

    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(33, 33, 0.28, 32),
      new THREE.MeshPhysicalMaterial({
        color: '#0ea5e9',
        roughness: 0.08,
        metalness: 0.15,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        transparent: true,
        opacity: 0.92,
      }),
    );
    water.scale.set(1.35, 1, 0.82);
    water.position.y = -0.24;

    lakeGroup.add(shore, water);
    lakeGroup.position.set(lakeCenter.x, 0, lakeCenter.z);
    scene.add(lakeGroup);
  }

  // 2. Festive LUMAIRAM Race Grandstands near Start/Finish straight
  const startS = track.samples[4];
  const standDist = track.halfWidth + 11.5;
  const sx = startS.x - startS.rx * standDist;
  const sz = startS.z - startS.rz * standDist;
  if (!isNearTrack(track, sx, sz, track.halfWidth + 7.0)) {
    const stand = new THREE.Group();
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.7 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.4 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.35 });

    for (let row = 0; row < 4; row++) {
      const tier = new THREE.Mesh(new THREE.BoxGeometry(22, 0.9, 2.2), concreteMat);
      tier.position.set(0, 0.5 + row * 0.9, -row * 1.6);
      tier.castShadow = true;
      tier.receiveShadow = true;
      stand.add(tier);
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(23, 0.45, 7.6), roofMat);
    roof.position.set(0, 7.2, -2.5);
    roof.rotation.x = 0.12;
    roof.castShadow = true;
    stand.add(roof);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(23.2, 0.45, 0.4), trimMat);
    trim.position.set(0, 6.9, 1.25);
    stand.add(trim);

    const poleGeo = new THREE.CylinderGeometry(0.18, 0.22, 7.2, 8);
    for (const px of [-10, 0, 10]) {
      const pole = new THREE.Mesh(poleGeo, concreteMat);
      pole.position.set(px, 3.6, -5.6);
      stand.add(pole);
    }

    // Cheerful colorful festival crowd dots
    const crowdColors = ['#ff5c77', '#38bdf8', '#fde047', '#4ade80', '#c084fc'];
    const headGeo = new THREE.SphereGeometry(0.35, 8, 8);
    for (let c = 0; c < 28; c++) {
      const row = c % 4;
      const col = (c * 2.3) % 19 - 9.5;
      const fan = new THREE.Mesh(
        headGeo,
        new THREE.MeshStandardMaterial({ color: crowdColors[c % crowdColors.length], roughness: 0.5 }),
      );
      fan.position.set(col, 1.25 + row * 0.9, -row * 1.6);
      stand.add(fan);
    }

    stand.position.set(sx, startS.y - 0.2, sz);
    stand.rotation.y = Math.atan2(startS.tx, startS.tz) - Math.PI / 2;
    detailGroup.add(stand);
  }

  // 3. Charming Pixar Windmill spinning on a scenic hillside
  const millPos = { x: -46, z: 128 };
  if (!isNearTrack(track, millPos.x, millPos.z, track.halfWidth + 16)) {
    const windmill = new THREE.Group();
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 3.6, 13, 14),
      new THREE.MeshStandardMaterial({ color: '#fff7ed', roughness: 0.8 }),
    );
    tower.position.y = 6.5;
    tower.castShadow = true;

    const dome = new THREE.Mesh(
      new THREE.ConeGeometry(2.7, 3.4, 14),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5 }),
    );
    dome.position.y = 14.6;
    dome.castShadow = true;

    const bladesGroup = new THREE.Group();
    bladesGroup.position.set(0, 11.4, 2.55);
    const bladeMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.6 });
    const hub = new THREE.Mesh(
      new THREE.SphereGeometry(0.65, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.7 }),
    );
    bladesGroup.add(hub);

    for (let b = 0; b < 4; b++) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7.6, 0.16), bladeMat);
      arm.position.y = 4.0;
      const pivot = new THREE.Group();
      pivot.rotation.z = (b * Math.PI) / 2;
      pivot.add(arm);
      bladesGroup.add(pivot);
    }

    windmill.add(tower, dome, bladesGroup);
    windmill.position.set(millPos.x, -0.3, millPos.z);
    windmill.rotation.y = 0.6;
    detailGroup.add(windmill);
    animated.windmillBlades = bladesGroup;
  }

  // 4. Stylized soaring valley birds high in the sky
  const birdMat = new THREE.MeshBasicMaterial({ color: '#1e293b', side: THREE.DoubleSide });
  const wingGeo = new THREE.PlaneGeometry(1.2, 0.35);
  for (let i = 0; i < 6; i++) {
    const bird = new THREE.Group();
    const lw = new THREE.Mesh(wingGeo, birdMat);
    lw.position.x = -0.55;
    lw.rotation.z = 0.25;
    const rw = new THREE.Mesh(wingGeo, birdMat);
    rw.position.x = 0.55;
    rw.rotation.z = -0.25;
    bird.add(lw, rw);
    detailGroup.add(bird);
    animated.birds.push({
      mesh: bird,
      lw,
      rw,
      radius: 58 + i * 11,
      height: 44 + (i % 3) * 7,
      speed: 0.28 + (i % 3) * 0.05,
      phase: i * 1.1,
    });
  }

  return animated;
}
