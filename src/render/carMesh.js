import * as THREE from 'three';

/**
 * Builds a sculpted, smooth Pixar/Forza-inspired sports coupe using beveled
 * Bezier-curved ExtrudeGeometry, flared fenders, curved tinted glass with
 * expressive eyes, aero spoiler, side mirrors, oval headlights, dual twin
 * taillights, and rounded 5-spoke wheels with brake calipers.
 */
export function createCarMesh(options = {}) {
  const primaryColor = options.primaryColor ?? '#2563eb';
  const accentColor = options.accentColor ?? '#fbbf24';

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Forza-inspired metallic clearcoat paint
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: primaryColor,
    roughness: 0.24,
    metalness: 0.48,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: accentColor,
    roughness: 0.22,
    metalness: 0.38,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
  });

  const darkCarbonMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.55,
    metalness: 0.35,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    metalness: 0.9,
    roughness: 0.18,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    roughness: 0.08,
    metalness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });

  // Soft baked contact AO shadow under the car (works even in Potato mode)
  const aoTex = createContactShadowTexture();
  const aoPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 5.2),
    new THREE.MeshBasicMaterial({
      map: aoTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  );
  aoPlane.rotation.x = -Math.PI / 2;
  aoPlane.position.set(0, 0.03, 0);
  root.add(aoPlane);

  // 1. Sculpted aerodynamic coupe silhouette via Bezier-curved ExtrudeGeometry
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-1.88, 0.34);                        // Rear diffuser bottom
  bodyShape.lineTo(1.88, 0.34);                         // Front splitter bottom
  bodyShape.quadraticCurveTo(2.04, 0.48, 1.92, 0.72);   // Rounded sporty nose
  bodyShape.quadraticCurveTo(1.45, 0.88, 0.88, 0.94);   // Sculpted sloping hood
  bodyShape.quadraticCurveTo(0.45, 1.38, -0.08, 1.44);  // Curved windshield -> roof apex
  bodyShape.quadraticCurveTo(-0.78, 1.44, -1.25, 1.02); // Fastback rear glass slope
  bodyShape.quadraticCurveTo(-1.72, 0.98, -1.96, 0.86); // Rear decklid
  bodyShape.quadraticCurveTo(-2.06, 0.62, -1.88, 0.34); // Rounded rear bumper

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 1.62,
    bevelEnabled: true,
    bevelThickness: 0.22,
    bevelSize: 0.16,
    bevelSegments: 5,
    curveSegments: 18,
  });
  // Center depth along X and orient length along +Z (front = +Z)
  bodyGeo.translate(0, 0, -0.81);
  bodyGeo.rotateY(-Math.PI / 2);

  const sculptedBody = new THREE.Mesh(bodyGeo, paintMat);
  sculptedBody.castShadow = true;
  sculptedBody.receiveShadow = true;
  bodyGroup.add(sculptedBody);

  // 2. Sculpted flared wheel-arch fenders (Pixar/Forza muscular stance)
  const fenderGeo = new THREE.SphereGeometry(0.62, 16, 12);
  const fenderCoords = [
    [-0.96, 0.64, 1.24],
    [0.96, 0.64, 1.24],
    [-1.0, 0.68, -1.24],
    [1.0, 0.68, -1.24],
  ];
  for (const [fx, fy, fz] of fenderCoords) {
    const fender = new THREE.Mesh(fenderGeo, paintMat);
    fender.scale.set(0.36, 0.56, 1.12);
    fender.position.set(fx, fy, fz);
    fender.castShadow = true;
    bodyGroup.add(fender);
  }

  // 3. Sleek racing stripe conforming over nose, roof, and rear deck
  const stripeGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 16,
  });
  stripeGeo.translate(0, 0.025, -0.18);
  stripeGeo.rotateY(-Math.PI / 2);
  const racingStripe = new THREE.Mesh(stripeGeo, accentMat);
  racingStripe.scale.set(1, 1.01, 1.005);
  bodyGroup.add(racingStripe);

  // 4. Lower carbon side skirts & rear diffuser
  const skirtGeo = new THREE.BoxGeometry(2.04, 0.16, 3.6);
  const skirts = new THREE.Mesh(skirtGeo, darkCarbonMat);
  skirts.position.set(0, 0.31, 0);
  bodyGroup.add(skirts);

  // 5. Expressive Pixar windshield with friendly eyes
  const eyesTex = createWindshieldEyesTexture();
  const windshieldMat = new THREE.MeshPhysicalMaterial({
    map: eyesTex,
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.58), windshieldMat);
  windshield.position.set(0, 1.25, 0.61);
  windshield.rotation.x = -0.68;
  bodyGroup.add(windshield);

  // Fastback tinted rear glass & side windows
  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.56), glassMat);
  rearGlass.position.set(0, 1.27, -0.98);
  rearGlass.rotation.y = Math.PI;
  rearGlass.rotation.x = -0.62;
  bodyGroup.add(rearGlass);

  const sideWinGeo = new THREE.PlaneGeometry(1.22, 0.34);
  const leftWin = new THREE.Mesh(sideWinGeo, glassMat);
  leftWin.position.set(-0.96, 1.22, -0.22);
  leftWin.rotation.y = -Math.PI / 2;
  const rightWin = new THREE.Mesh(sideWinGeo, glassMat);
  rightWin.position.set(0.96, 1.22, -0.22);
  rightWin.rotation.y = Math.PI / 2;
  bodyGroup.add(leftWin, rightWin);

  // 6. Rounded side mirrors
  const mirrorGeo = new THREE.SphereGeometry(0.14, 12, 10);
  for (const side of [-1, 1]) {
    const mirror = new THREE.Mesh(mirrorGeo, paintMat);
    mirror.scale.set(1.3, 0.72, 0.9);
    mirror.position.set(side * 1.12, 1.06, 0.42);
    bodyGroup.add(mirror);
  }

  // 7. Curved aerodynamic rear wing (beveled airfoil)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-0.22, 0);
  wingShape.quadraticCurveTo(0, 0.1, 0.24, 0.02);
  wingShape.quadraticCurveTo(0, -0.04, -0.22, 0);
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 1.96,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  wingGeo.translate(0, 0, -0.98);
  wingGeo.rotateY(-Math.PI / 2);
  const wing = new THREE.Mesh(wingGeo, accentMat);
  wing.position.set(0, 1.38, -1.78);
  wing.castShadow = true;
  bodyGroup.add(wing);

  const strutGeo = new THREE.CylinderGeometry(0.05, 0.07, 0.46, 10);
  for (const sx of [-0.62, 0.62]) {
    const strut = new THREE.Mesh(strutGeo, darkCarbonMat);
    strut.position.set(sx, 1.14, -1.74);
    strut.rotation.x = -0.18;
    bodyGroup.add(strut);
  }

  // 8. Oval glowing headlights
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#fef9c3',
    emissive: '#fef08a',
    emissiveIntensity: 1.1,
    roughness: 0.1,
  });
  const hlGeo = new THREE.SphereGeometry(0.22, 14, 10);
  for (const hx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.scale.set(1.25, 0.62, 0.55);
    hl.position.set(hx, 0.69, 2.02);
    bodyGroup.add(hl);
  }

  // 9. Twin supercar LED taillights (glow hot on brake/boost)
  const tailMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#ff1e38',
    emissiveIntensity: 0.65,
    roughness: 0.15,
  });
  const tlGeo = new THREE.SphereGeometry(0.14, 12, 10);
  for (const tx of [-0.76, -0.48, 0.48, 0.76]) {
    const tl = new THREE.Mesh(tlGeo, tailMat);
    tl.scale.set(1.05, 0.75, 0.45);
    tl.position.set(tx, 0.74, -2.06);
    bodyGroup.add(tl);
  }

  // 10. Chrome dual exhaust pipes
  const exhaustGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.36, 14);
  exhaustGeo.rotateX(Math.PI / 2);
  for (const ex of [-0.42, 0.42]) {
    const pipe = new THREE.Mesh(exhaustGeo, chromeMat);
    pipe.position.set(ex, 0.38, -2.1);
    bodyGroup.add(pipe);
  }

  // 11. Rounded sporty 5-spoke wheels with tires & red brake calipers
  const tireTorusGeo = new THREE.TorusGeometry(0.32, 0.14, 12, 22);
  tireTorusGeo.rotateY(Math.PI / 2);
  const tireCoreGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.28, 20);
  tireCoreGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.82 });

  const rimRingGeo = new THREE.TorusGeometry(0.24, 0.035, 8, 20);
  rimRingGeo.rotateY(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.3, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.05, 0.44, 0.055);

  const rimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: 0.72,
    roughness: 0.22,
  });

  const wheelSpins = [];
  const frontPivots = [];
  const wheelCoords = [
    { x: -1.04, y: 0.45, z: 1.24, front: true },
    { x: 1.04, y: 0.45, z: 1.24, front: true },
    { x: -1.06, y: 0.45, z: -1.24, front: false },
    { x: 1.06, y: 0.45, z: -1.24, front: false },
  ];

  for (const wc of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, wc.y, wc.z);

    const spinGroup = new THREE.Group();
    const tireTorus = new THREE.Mesh(tireTorusGeo, tireMat);
    tireTorus.castShadow = true;
    const tireCore = new THREE.Mesh(tireCoreGeo, tireMat);
    const hub = new THREE.Mesh(hubGeo, chromeMat);
    spinGroup.add(tireTorus, tireCore, hub);

    const sideSign = wc.x < 0 ? -1 : 1;
    const rimRing = new THREE.Mesh(rimRingGeo, rimMat);
    rimRing.position.x = sideSign * 0.13;
    spinGroup.add(rimRing);

    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.x = sideSign * 0.135;
      spoke.rotation.x = (s / 5) * Math.PI;
      spinGroup.add(spoke);
    }

    pivot.add(spinGroup);
    root.add(pivot);

    wheelSpins.push(spinGroup);
    if (wc.front) frontPivots.push(pivot);
  }

  function syncFromState(carState, active = true) {
    if (!active) {
      root.visible = false;
      return;
    }

    root.position.set(carState.x, carState.y, carState.z);

    // Respawn invulnerability blink after bot realigns onto track
    if (carState.respawnBlink > 0) {
      root.visible = Math.floor(carState.respawnBlink * 14) % 2 === 0;
    } else {
      root.visible = true;
    }

    if (carState.wrecked) {
      root.rotation.y = carState.heading + (carState.wreckSpinY || 0);
      bodyGroup.rotation.x = carState.wreckSpinX || 0;
      bodyGroup.rotation.z = carState.wreckSpinZ || 0;
    } else {
      root.rotation.y = carState.heading + (carState.driftAngle || 0);
      bodyGroup.rotation.z = carState.chassisRoll;
      bodyGroup.rotation.x = carState.chassisPitch;
    }

    for (const p of frontPivots) {
      p.rotation.y = carState.steerAngle;
    }
    for (const w of wheelSpins) {
      w.rotation.x = carState.wheelSpin;
    }

    tailMat.emissiveIntensity = carState.braking ? 2.6 : carState.boostActive ? 1.9 : 0.65;
  }

  function setColors(newPrimary, newAccent) {
    paintMat.color.set(newPrimary);
    accentMat.color.set(newAccent);
    rimMat.color.set(newAccent);
  }

  return { root, syncFromState, setColors };
}

function createWindshieldEyesTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 192);
  grad.addColorStop(0, '#e0f2fe');
  grad.addColorStop(1, '#bae6fd');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 192);

  ctx.fillStyle = 'rgba(37, 99, 235, 0.22)';
  ctx.fillRect(0, 0, 512, 26);

  for (const ex of [165, 347]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, 102, 56, 62, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.arc(ex, 106, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(ex, 106, 15, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 10, 94, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 128, 12, 64, 128, 62);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.85)');
  grad.addColorStop(0.65, 'rgba(15, 23, 42, 0.38)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  return new THREE.CanvasTexture(canvas);
}
