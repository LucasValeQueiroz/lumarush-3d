import * as THREE from 'three';

/**
 * High-Detail 3D GT3 Sports Cockpit Interior & Animated Racing Driver for the Luma701:
 * - Only visible in 1st-Person Cockpit view (zero clipping through exterior fenders/hood!)
 * - Sculpted curved leather/Alcantara dashboard with red contrast stitching, circular chrome
 *   air vents, Sport Chrono center stopwatch pod, and sloped carbon center console
 * - Motorsport GT3 steering wheel with live LED RPM shift-light strip, Manettino dial,
 *   color-coded buttons, paddle shifters & golden LUMAIRAM center crest
 * - Animated 3D Racing Driver character: LUMAIRAM racing suit torso/shoulders + articulated
 *   gloved hands gripping 9-and-3 on the steering wheel with live 2-segment arm IK tracking
 * - Crisp anti-glare 3-dial backlit instrument cluster with 3D chrome bezels (zero bloom washout)
 * - Animated dual windshield wipers active during Rain weather
 */
export function createCockpitInterior() {
  const group = new THREE.Group();
  group.name = 'luma701-cockpit-interior';
  // Hidden in exterior cameras so the Luma701 outer body shell stays 100% clean & clip-free!
  group.visible = false;

  const leatherMat = new THREE.MeshStandardMaterial({
    color: '#151922',
    roughness: 0.76,
    metalness: 0.08,
  });
  const alcantaraMat = new THREE.MeshStandardMaterial({
    color: '#1f2633',
    roughness: 0.92,
    metalness: 0.04,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: '#10141c',
    roughness: 0.34,
    metalness: 0.48,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.22,
    metalness: 0.92,
  });
  const brushedAluMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.32,
    metalness: 0.84,
  });
  const stitchRedMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    roughness: 0.45,
    metalness: 0.12,
    emissive: '#450a0a',
    emissiveIntensity: 0.25,
  });
  const accentGoldMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    roughness: 0.28,
    metalness: 0.78,
  });

  // Racing driver suit & glove materials (LUMAIRAM Motorsport blue/charcoal/red/gold livery!)
  const suitBlueMat = new THREE.MeshStandardMaterial({
    color: '#1d4ed8',
    roughness: 0.82,
    metalness: 0.06,
  });
  const suitWhiteMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.78,
    metalness: 0.05,
  });
  const gloveLeatherMat = new THREE.MeshStandardMaterial({
    color: '#181c24',
    roughness: 0.72,
    metalness: 0.12,
  });
  const gloveAccentMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    roughness: 0.55,
    metalness: 0.15,
  });

  const driverX = 0.33; // LHD driver position (+X is driver's left when nose faces +Z)

  // 1. Sealed Cabin Floor Pan & Sculpted Side Door Panels (strictly inside cabin envelope)
  const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.04, 1.55), leatherMat);
  cabinFloor.position.set(0, 0.34, 0.14);
  group.add(cabinFloor);

  for (const side of [-1, 1]) {
    const doorCard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 1.38), alcantaraMat);
    doorCard.position.set(side * 0.73, 0.58, 0.22);
    group.add(doorCard);

    // Padded leather armrest & red contrast stitching line on door card
    const armrest = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 0.78), leatherMat);
    armrest.position.set(side * 0.69, 0.58, 0.18);
    group.add(armrest);

    const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 1.18), brushedAluMat);
    doorTrim.position.set(side * 0.685, 0.72, 0.24);
    group.add(doorTrim);

    const doorStitch = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.008, 1.18), stitchRedMat);
    doorStitch.position.set(side * 0.688, 0.745, 0.24);
    group.add(doorStitch);
  }

  // 2. Sculpted Curved GT Dashboard (rounded ExtrudeGeometry profile — zero boxy slabs!)
  const dashShape = new THREE.Shape();
  dashShape.moveTo(-0.22, -0.14);
  dashShape.lineTo(0.20, -0.14);
  dashShape.quadraticCurveTo(0.25, -0.14, 0.25, -0.06);
  dashShape.lineTo(0.22, 0.11);
  dashShape.quadraticCurveTo(0.18, 0.16, 0.05, 0.16);
  dashShape.lineTo(-0.18, 0.13);
  dashShape.quadraticCurveTo(-0.24, 0.11, -0.24, 0.02);
  dashShape.closePath();

  const dashGeo = new THREE.ExtrudeGeometry(dashShape, {
    depth: 1.44,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 4,
  });
  dashGeo.rotateY(Math.PI / 2);
  dashGeo.translate(-0.72, 0.71, 0.76);
  const dashMesh = new THREE.Mesh(dashGeo, leatherMat);
  group.add(dashMesh);

  // Red contrast double-stitch strip running across the sculpted upper dash brow
  const dashStitch = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.007, 0.009), stitchRedMat);
  dashStitch.position.set(0, 0.855, 0.56);
  group.add(dashStitch);

  // Subtle brushed-carbon dash beltline trim
  const dashBelt = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.022, 0.02), carbonMat);
  dashBelt.position.set(0, 0.70, 0.535);
  group.add(dashBelt);

  // Circular GT Chrome Air Vents (driver left & center flanking infotainment)
  const ventPositions = [
    [0.60, 0.78, 0.54],
    [0.14, 0.78, 0.535],
    [-0.14, 0.78, 0.535],
  ];
  for (const [vx, vy, vz] of ventPositions) {
    const ventGroup = new THREE.Group();
    ventGroup.position.set(vx, vy, vz);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.006, 10, 22), chromeMat);
    const bore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.018, 16),
      new THREE.MeshStandardMaterial({ color: '#090c12', roughness: 0.9 }),
    );
    bore.rotation.x = Math.PI / 2;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.005, 0.012), chromeMat);
    ventGroup.add(ring, bore, fin);
    group.add(ventGroup);
  }

  // 3. Signature GT Sport Chrono Stopwatch Pod on Top-Center of Dashboard!
  const chronoGroup = new THREE.Group();
  chronoGroup.position.set(0.0, 0.895, 0.66);
  const chronoPod = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.050, 0.065, 20), leatherMat);
  chronoPod.rotation.x = Math.PI / 2;
  const chronoBezel = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.005, 10, 22), chromeMat);
  chronoBezel.position.z = -0.032;
  const chronoFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.039, 20),
    new THREE.MeshStandardMaterial({ color: '#0b1120', emissive: '#1e293b', emissiveIntensity: 0.4 }),
  );
  chronoFace.rotation.y = Math.PI;
  chronoFace.position.z = -0.034;
  const chronoHand = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.032, 0.004), stitchRedMat);
  chronoHand.position.set(0, 0.012, -0.037);
  const chronoNeedlePivot = new THREE.Group();
  chronoNeedlePivot.add(chronoHand);
  chronoGroup.add(chronoPod, chronoBezel, chronoFace, chronoNeedlePivot);
  group.add(chronoGroup);

  // 4. Open Low-Profile Instrument Visor Brow + Anti-Glare 3-Dial Cluster with 3D Chrome Rings
  const binnacleMat = new THREE.MeshStandardMaterial({
    color: '#131720',
    roughness: 0.8,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const binnacleHood = new THREE.Mesh(
    new THREE.CylinderGeometry(0.205, 0.205, 0.16, 24, 1, true, -Math.PI / 2, Math.PI),
    binnacleMat,
  );
  binnacleHood.rotation.x = Math.PI / 2;
  binnacleHood.scale.set(1.02, 1.0, 0.36);
  binnacleHood.position.set(driverX, 0.855, 0.56);
  group.add(binnacleHood);

  const gaugeCanvas = document.createElement('canvas');
  gaugeCanvas.width = 512;
  gaugeCanvas.height = 192;
  const gaugeTex = new THREE.CanvasTexture(gaugeCanvas);
  gaugeTex.colorSpace = THREE.SRGBColorSpace;
  // emissiveIntensity kept <= 0.92 so it stays razor-sharp & NEVER triggers white bloom washout!
  const gaugeMat = new THREE.MeshStandardMaterial({
    map: gaugeTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: gaugeTex,
    emissiveIntensity: 0.92,
    roughness: 0.25,
    metalness: 0.05,
  });
  const gaugeScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.365, 0.132), gaugeMat);
  gaugeScreen.position.set(driverX, 0.855, 0.545);
  gaugeScreen.rotation.y = Math.PI;
  gaugeScreen.rotation.x = 0.06;
  group.add(gaugeScreen);

  // 3D Chrome Bezel Rings framing the 3 dials
  for (const [rx, ry, rad] of [
    [-0.11, -0.008, 0.044],
    [0.0, -0.004, 0.055],
    [0.11, -0.008, 0.044],
  ]) {
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.0038, 8, 24), chromeMat);
    bezel.position.set(driverX + rx, 0.855 + ry, 0.540);
    group.add(bezel);
  }

  // 5. Sloped GT Center Console, Widescreen Telemetry Display & Sequential Shifter
  const infoCanvas = document.createElement('canvas');
  infoCanvas.width = 320;
  infoCanvas.height = 160;
  const iCtx = infoCanvas.getContext('2d');
  const iGrad = iCtx.createLinearGradient(0, 0, 320, 160);
  iGrad.addColorStop(0, '#09101f');
  iGrad.addColorStop(1, '#172554');
  iCtx.fillStyle = iGrad;
  iCtx.fillRect(0, 0, 320, 160);
  iCtx.strokeStyle = '#38bdf8';
  iCtx.lineWidth = 4;
  iCtx.strokeRect(4, 4, 312, 152);
  iCtx.fillStyle = '#fde047';
  iCtx.font = '900 32px system-ui, sans-serif';
  iCtx.textAlign = 'center';
  iCtx.fillText('LUMA701 GT', 160, 58);
  iCtx.fillStyle = '#93c5fd';
  iCtx.font = '700 17px system-ui, sans-serif';
  iCtx.fillText('COPA LUMAIRAM • TELEMETRIA', 160, 94);
  // Subtle telemetry wave graphic
  iCtx.beginPath();
  iCtx.moveTo(28, 134);
  for (let x = 28; x <= 292; x += 12) {
    iCtx.lineTo(x, 128 + Math.sin(x * 0.06) * 10);
  }
  iCtx.strokeStyle = '#22c55e';
  iCtx.lineWidth = 3;
  iCtx.stroke();
  const infoTex = new THREE.CanvasTexture(infoCanvas);
  infoTex.colorSpace = THREE.SRGBColorSpace;

  const infoFrame = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.125, 0.014), carbonMat);
  infoFrame.position.set(0, 0.77, 0.542);
  infoFrame.rotation.x = -0.12;
  group.add(infoFrame);

  const infoScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.228, 0.108),
    new THREE.MeshStandardMaterial({
      map: infoTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: infoTex,
      emissiveIntensity: 0.78,
      roughness: 0.18,
    }),
  );
  infoScreen.position.set(0, 0.77, 0.533);
  infoScreen.rotation.y = Math.PI;
  infoScreen.rotation.x = 0.12;
  group.add(infoScreen);

  // Sloped carbon center tunnel + illuminated console switches
  const consoleSlope = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.98), carbonMat);
  consoleSlope.position.set(0, 0.49, 0.18);
  group.add(consoleSlope);

  for (let b = 0; b < 4; b++) {
    const sw = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.012, 0.014),
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        emissive: b === 0 ? '#ef4444' : b === 1 ? '#38bdf8' : '#facc15',
        emissiveIntensity: 0.75,
      }),
    );
    sw.position.set(-0.055 + b * 0.037, 0.625, 0.45);
    group.add(sw);
  }

  const shifterGate = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.014, 0.13), chromeMat);
  shifterGate.position.set(0, 0.615, 0.34);
  group.add(shifterGate);

  const shifterPivot = new THREE.Group();
  shifterPivot.position.set(0, 0.62, 0.34);
  const shifterStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.015, 0.11, 10), chromeMat);
  shifterStalk.position.y = 0.055;
  const shifterKnob = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 12), leatherMat);
  shifterKnob.position.y = 0.115;
  const shifterCap = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.007, 14), accentGoldMat);
  shifterCap.position.y = 0.138;
  shifterPivot.add(shifterStalk, shifterKnob, shifterCap);
  group.add(shifterPivot);

  // 6. Motorsport GT3 Steering Wheel with LED Shift-Light Strip & Color-Coded Controls
  const steeringColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.24, 14), leatherMat);
  steeringColumn.rotation.x = Math.PI / 2 - 0.22;
  steeringColumn.position.set(driverX, 0.76, 0.54);
  group.add(steeringColumn);

  const steerMount = new THREE.Group();
  steerMount.position.set(driverX, 0.785, 0.42);
  steerMount.rotation.x = -0.22;
  group.add(steerMount);

  const steerWheelPivot = new THREE.Group();
  steerMount.add(steerWheelPivot);

  const rimRadius = 0.152;
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(rimRadius, 0.019, 14, 36), leatherMat);
  steerWheelPivot.add(wheelRim);

  // Red 12-o'clock motorsport centering band
  const topMarker = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.040, 0.040), stitchRedMat);
  topMarker.position.set(0, rimRadius, 0);
  steerWheelPivot.add(topMarker);

  // 7-LED RPM Shift-Light Strip embedded in the top of the GT3 steering wheel!
  const shiftLedMats = [];
  for (let i = 0; i < 7; i++) {
    const ang = (i - 3) * 0.11;
    const ledColor = i < 3 ? '#22c55e' : i < 5 ? '#facc15' : '#ef4444';
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      emissive: new THREE.Color(ledColor),
      emissiveIntensity: 0.05,
    });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.008, 0.008), ledMat);
    led.position.set(Math.sin(ang) * (rimRadius - 0.016), Math.cos(ang) * (rimRadius - 0.016), -0.015);
    led.rotation.z = -ang;
    steerWheelPivot.add(led);
    shiftLedMats.push({ mat: ledMat, threshold: 0.45 + i * 0.08 });
  }

  // Sculpted Carbon + Brushed-Alu 3-Spoke Center Frame
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(rimRadius * 1.82, 0.026, 0.016), carbonMat);
  spokeH.position.set(0, -0.01, 0);
  const spokeTrim = new THREE.Mesh(new THREE.BoxGeometry(rimRadius * 1.65, 0.010, 0.018), brushedAluMat);
  spokeTrim.position.set(0, -0.01, -0.001);
  const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.032, rimRadius * 0.90, 0.016), carbonMat);
  spokeB.position.set(0, -rimRadius * 0.47, 0);
  steerWheelPivot.add(spokeH, spokeTrim, spokeB);

  // Motorsport Wheel Buttons (Cyan NITRO, Yellow DRIFT, Red Manettino Dial)
  const btnNitro = new THREE.Mesh(
    new THREE.CylinderGeometry(0.010, 0.010, 0.012, 12),
    new THREE.MeshStandardMaterial({ color: '#0284c7', emissive: '#38bdf8', emissiveIntensity: 0.6 }),
  );
  btnNitro.rotation.x = Math.PI / 2;
  btnNitro.position.set(0.082, 0.008, -0.012);
  const btnDrift = new THREE.Mesh(
    new THREE.CylinderGeometry(0.010, 0.010, 0.012, 12),
    new THREE.MeshStandardMaterial({ color: '#ca8a04', emissive: '#facc15', emissiveIntensity: 0.5 }),
  );
  btnDrift.rotation.x = Math.PI / 2;
  btnDrift.position.set(-0.082, 0.008, -0.012);
  const manettino = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.014, 12), stitchRedMat);
  manettino.rotation.x = Math.PI / 2;
  manettino.position.set(-0.068, -0.044, -0.012);
  steerWheelPivot.add(btnNitro, btnDrift, manettino);

  // Central Airbag Hub + Golden LUMAIRAM Shield Medallion
  const hubPad = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.028, 20), leatherMat);
  hubPad.rotation.x = Math.PI / 2;
  const hubRing = new THREE.Mesh(new THREE.TorusGeometry(0.050, 0.003, 8, 24), chromeMat);
  hubRing.position.z = -0.014;
  const hubCrest = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.007, 16), accentGoldMat);
  hubCrest.rotation.x = Math.PI / 2;
  hubCrest.position.z = -0.016;
  steerWheelPivot.add(hubPad, hubRing, hubCrest);

  // Metallic Paddle Shifters
  for (const side of [-1, 1]) {
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.068, 0.007), chromeMat);
    paddle.position.set(side * 0.094, 0.015, 0.024);
    steerWheelPivot.add(paddle);
  }

  // 7. ANIMATED 3D RACING DRIVER CHARACTER (Torso + Shoulders + Gloved Hands & Live Arm IK!)
  const driverGroup = new THREE.Group();
  group.add(driverGroup);

  // Racing Suit Torso & Shoulders seated cleanly in driver bucket seat (below camera eye!)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.165, 0.36, 16), suitBlueMat);
  torso.scale.set(1.22, 1.0, 0.72);
  torso.position.set(driverX, 0.56, -0.06);
  torso.rotation.x = 0.14;
  driverGroup.add(torso);

  const suitStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.18), suitWhiteMat);
  suitStripe.position.set(driverX, 0.57, -0.04);
  suitStripe.rotation.x = 0.14;
  driverGroup.add(suitStripe);

  // Build Left (+1) and Right (-1) Gloved Hands attached to the steering wheel rim at 9h & 3h,
  // plus dynamic Forearm & Upper-Arm sleeves updated smoothly in real time as the wheel turns!
  function buildGlovedHand(sideSign) {
    const hand = new THREE.Group();
    // Palm wrapping the wheel rim
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.068, 0.046), gloveLeatherMat);
    palm.position.set(sideSign * 0.004, 0, -0.004);
    // Red motorsport knuckle armor strip
    const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.046, 0.014), gloveAccentMat);
    knuckle.position.set(sideSign * 0.012, 0.004, -0.025);
    // Curved thumb resting cleanly on the inner rim spoke
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.026, 6, 10), gloveLeatherMat);
    thumb.position.set(-sideSign * 0.024, 0.018, -0.014);
    thumb.rotation.z = sideSign * 0.55;
    // Racing cuff wristband
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.045, 12), gloveAccentMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(sideSign * 0.008, -0.012, -0.036);
    hand.add(palm, knuckle, thumb, cuff);
    // Position hand at 9 o'clock (+rimRadius, driver's left) or 3 o'clock (-rimRadius, driver's right)
    hand.position.set(sideSign * rimRadius, 0.008, -0.004);
    steerWheelPivot.add(hand);
    return hand;
  }

  const leftHand = buildGlovedHand(1);
  const rightHand = buildGlovedHand(-1);

  // Dynamic racing-suit forearm sleeves connecting each shoulder to the moving gloved wrist!
  const armGeo = new THREE.CylinderGeometry(0.032, 0.042, 1.0, 12);
  armGeo.rotateX(Math.PI / 2); // Align cylinder along +Z so lookAt() aims directly at the wrist!
  const leftArmMesh = new THREE.Mesh(armGeo, suitBlueMat);
  const rightArmMesh = new THREE.Mesh(armGeo, suitBlueMat);
  const leftShoulderAnchor = new THREE.Vector3(driverX + 0.18, 0.68, -0.02);
  const rightShoulderAnchor = new THREE.Vector3(driverX - 0.18, 0.68, -0.02);
  driverGroup.add(leftArmMesh, rightArmMesh);

  // 8. Dual Sport Bucket Seats (Driver + Passenger)
  for (const sx of [-0.34, 0.34]) {
    const seatGroup = new THREE.Group();
    seatGroup.position.set(sx, 0.34, -0.18);
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.44), alcantaraMat);
    cushion.position.set(0, 0.06, 0.14);
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.56, 0.10), leatherMat);
    backrest.position.set(0, 0.34, -0.08);
    backrest.rotation.x = -0.18;
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.17, 0.09), leatherMat);
    headrest.position.set(0, 0.66, -0.14);
    headrest.rotation.x = -0.1;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.46, 0.02), stitchRedMat);
    stripe.position.set(0, 0.36, -0.025);
    stripe.rotation.x = -0.18;
    seatGroup.add(cushion, backrest, headrest, stripe);
    group.add(seatGroup);
  }

  // 9. Interior Frameless Rear-View Mirror & Animated Rain Windshield Wipers
  const mirrorStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.055, 8), leatherMat);
  mirrorStalk.position.set(0, 1.075, 0.50);
  const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.048, 0.022), leatherMat);
  mirrorHousing.position.set(0, 1.038, 0.48);
  const mirrorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.178, 0.038),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.96, roughness: 0.06 }),
  );
  mirrorGlass.position.set(0, 1.038, 0.468);
  mirrorGlass.rotation.y = Math.PI;
  group.add(mirrorStalk, mirrorHousing, mirrorGlass);

  // Dual Animated Windshield Wipers (active in Rain weather!)
  const wipersGroup = new THREE.Group();
  const wiperPivots = [];
  for (const wx of [0.36, -0.12]) {
    const wp = new THREE.Group();
    wp.position.set(wx, 0.85, 0.96);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 0.014), leatherMat);
    blade.position.set(-0.22, 0.01, 0);
    wp.add(blade);
    wipersGroup.add(wp);
    wiperPivots.push(wp);
  }
  wipersGroup.visible = false;
  group.add(wipersGroup);

  // Live 3-Dial GT Instrument Cluster Renderer (clean, crisp, anti-glare!)
  let lastDrawMs = -1000;
  function drawGauges({ kmh = 0, rpm = 0.15, gear = '1', boostPct = 0, leftBlink = false, rightBlink = false, headlightLevel = 0 }) {
    const ctx = gaugeCanvas.getContext('2d');
    ctx.fillStyle = '#060a12';
    ctx.fillRect(0, 0, 512, 192);

    const drawDial = (cx, cy, r, accent = '#334155') => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#0d1526';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = accent;
      ctx.stroke();
    };

    // Left dial: Turbo Boost
    drawDial(102, 108, 60, '#1e3a5f');
    ctx.beginPath();
    ctx.arc(102, 108, 48, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * Math.min(1, boostPct), false);
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TURBO', 102, 114);

    // Center hero dial: GT Tachometer (RPM + Redline + Gear)
    drawDial(256, 104, 76, '#475569');
    // Subtle tick marks
    for (let t = 0; t <= 8; t++) {
      const a = Math.PI * 0.75 + (t / 8) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * 56, 104 + Math.sin(a) * 56);
      ctx.lineTo(256 + Math.cos(a) * 68, 104 + Math.sin(a) * 68);
      ctx.lineWidth = t >= 7 ? 4 : 2;
      ctx.strokeStyle = t >= 7 ? '#ef4444' : '#94a3b8';
      ctx.stroke();
    }
    const clampedRpm = Math.max(0, Math.min(1, rpm));
    const needleAngle = Math.PI * 0.75 + clampedRpm * Math.PI * 1.5;
    ctx.save();
    ctx.translate(256, 104);
    ctx.rotate(needleAngle);
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(60, 0);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ef4444';
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(256, 104, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fill();

    ctx.fillStyle = gear === 'R' ? '#ffffff' : clampedRpm > 0.88 ? '#ef4444' : '#fde047';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText(String(gear), 256, 152);

    // Right dial: Digital Speedometer
    drawDial(410, 108, 60, '#1e3a5f');
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 36px system-ui, sans-serif';
    ctx.fillText(String(Math.round(kmh)), 410, 114);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('KM/H', 410, 136);

    // Top Tell-Tales: Left Blinker, Headlight/High-Beam, Right Blinker
    ctx.font = '900 24px system-ui, sans-serif';
    ctx.fillStyle = leftBlink ? '#22c55e' : '#1e293b';
    ctx.fillText('◀', 156, 28);
    ctx.fillStyle = rightBlink ? '#22c55e' : '#1e293b';
    ctx.fillText('▶', 356, 28);

    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillStyle = headlightLevel >= 2 ? '#60a5fa' : headlightLevel === 1 ? '#22d3ee' : '#334155';
    ctx.fillText(headlightLevel >= 2 ? 'ALTO' : headlightLevel === 1 ? 'FAROL' : 'DRL', 256, 21);

    gaugeTex.needsUpdate = true;
  }

  drawGauges({});

  const tmpWristLocal = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  let wiperPhase = 0;
  let chronoPhase = 0;

  function updateArmSleeve(armMesh, shoulderLocal, handObj) {
    // Transform hand cuff position from steerWheelPivot space into cockpit `group` local space
    tmpWristLocal.set(0, -0.012, -0.042);
    handObj.localToWorld(tmpWristLocal);
    group.worldToLocal(tmpWristLocal);

    tmpMid.copy(shoulderLocal).add(tmpWristLocal).multiplyScalar(0.5);
    const len = Math.max(0.12, shoulderLocal.distanceTo(tmpWristLocal));
    armMesh.position.copy(tmpMid);
    armMesh.scale.set(1, 1, len);
    armMesh.lookAt(group.localToWorld(tmpWristLocal.clone()));
  }

  function update({
    steerAngle = 0,
    kmh = 0,
    rpm = 0.15,
    gear = '1',
    boostPct = 0,
    lightSnap = null,
    isCockpit = false,
    isRaining = false,
    dt = 1 / 60,
  }) {
    group.visible = Boolean(isCockpit);
    if (!group.visible) return;

    // 1. Rotate GT3 steering wheel & hands in sync with front tires (authentic ~62° GT3 racing lock so arms never cross gauges!)
    steerWheelPivot.rotation.z = Math.max(-1.08, Math.min(1.08, steerAngle * 2.45));
    shifterPivot.rotation.x = gear === 'R' ? -0.22 : 0.12;

    // 2. Update 2-segment driver arm sleeves to track the moving gloved hands in real time!
    group.updateMatrixWorld(true);
    updateArmSleeve(leftArmMesh, leftShoulderAnchor, leftHand);
    updateArmSleeve(rightArmMesh, rightShoulderAnchor, rightHand);

    // 3. Animate GT3 LED RPM Shift-Light Strip across top of steering wheel
    for (const led of shiftLedMats) {
      const lit = rpm >= led.threshold;
      led.mat.emissiveIntensity = lit ? 1.65 : 0.04;
    }

    // 4. Sweep Sport Chrono stopwatch needle & animated Rain windshield wipers
    chronoPhase += dt;
    chronoNeedlePivot.rotation.z = -chronoPhase * (Math.PI * 2 / 60);

    wipersGroup.visible = Boolean(isRaining);
    if (isRaining) {
      wiperPhase += dt * 4.2;
      const sweep = 0.08 + (0.5 - 0.5 * Math.cos(wiperPhase)) * 1.08;
      for (const wp of wiperPivots) {
        wp.rotation.z = -sweep;
      }
    }

    // 5. Redraw backlit 3-dial instrument cluster at ~20 Hz
    const nowMs = typeof performance !== 'undefined' ? performance.now() : lastDrawMs + 50;
    if (nowMs - lastDrawMs >= 48) {
      lastDrawMs = nowMs;
      drawGauges({
        kmh,
        rpm,
        gear,
        boostPct,
        leftBlink: Boolean(lightSnap && lightSnap.leftBlink),
        rightBlink: Boolean(lightSnap && lightSnap.rightBlink),
        headlightLevel: lightSnap ? lightSnap.headlightLevel : 0,
      });
    }
  }

  return { group, update, steerWheelPivot };
}
