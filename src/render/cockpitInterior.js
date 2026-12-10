import * as THREE from 'three';

/**
 * Detailed 3D GT Sports Cockpit Interior for the Luma701:
 * - Sculpted Alcantara/leather dashboard + carbon-fiber trim & center vents
 * - Live rotating 3-spoke GT sport steering wheel (with red 12-o'clock racing stripe)
 * - Live backlit 3-dial digital/analog instrument cluster (RPM needle, KM/H, Gear,
 *   Turbo bar, green ◀/▶ turn signal arrows, and blue headlight/high-beam indicators)
 * - Center console with infotainment screen & brushed-aluminum gear shifter
 * - Dual sport bucket seats & top rear-view mirror
 */
export function createCockpitInterior() {
  const group = new THREE.Group();
  group.name = 'luma701-cockpit-interior';

  const leatherMat = new THREE.MeshStandardMaterial({
    color: '#14171f',
    roughness: 0.78,
    metalness: 0.08,
  });
  const alcantaraMat = new THREE.MeshStandardMaterial({
    color: '#1e2430',
    roughness: 0.9,
    metalness: 0.04,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: '#11151d',
    roughness: 0.36,
    metalness: 0.45,
  });
  const brushedAluMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.28,
    metalness: 0.88,
  });
  const accentGoldMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    roughness: 0.3,
    metalness: 0.75,
  });
  const redStripeMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    roughness: 0.42,
    metalness: 0.15,
    emissive: '#7f1d1d',
    emissiveIntensity: 0.35,
  });

  // 1. Main Sculpted Dashboard, Upper Cowl, Cabin Floor Pan & Inner Door Panels (seals cabin cleanly!)
  const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.04, 1.65), leatherMat);
  cabinFloor.position.set(0, 0.35, 0.16);
  group.add(cabinFloor);

  for (const side of [-1, 1]) {
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 1.48), alcantaraMat);
    doorPanel.position.set(side * 0.74, 0.59, 0.24);
    group.add(doorPanel);

    const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 1.25), brushedAluMat);
    doorTrim.position.set(side * 0.695, 0.72, 0.26);
    group.add(doorTrim);
  }

  const dashBase = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.28, 0.46), leatherMat);
  dashBase.position.set(0, 0.71, 0.78);
  group.add(dashBase);

  const dashTopCowl = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.055, 0.50), alcantaraMat);
  dashTopCowl.position.set(0, 0.84, 0.80);
  dashTopCowl.rotation.x = 0.05;
  group.add(dashTopCowl);

  // Sleek low-profile open-ended gauge visor brow (NEVER occludes the 3-dial backlit cluster!)
  const driverX = 0.33;
  const binnacleMat = new THREE.MeshStandardMaterial({
    color: '#14171f',
    roughness: 0.78,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const binnacleHood = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 0.21, 0.18, 20, 1, true, -Math.PI / 2, Math.PI),
    binnacleMat,
  );
  binnacleHood.rotation.x = Math.PI / 2;
  binnacleHood.scale.set(1.0, 1.0, 0.42);
  binnacleHood.position.set(driverX, 0.855, 0.57);
  group.add(binnacleHood);

  // Brushed aluminum horizontal dash accent strip
  const dashTrim = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.028, 0.025), brushedAluMat);
  dashTrim.position.set(0, 0.72, 0.555);
  group.add(dashTrim);

  // 2. Live Backlit Instrument Cluster Canvas (512x192 — proud & 100% unobstructed through steering wheel!)
  const gaugeCanvas = document.createElement('canvas');
  gaugeCanvas.width = 512;
  gaugeCanvas.height = 192;
  const gaugeTex = new THREE.CanvasTexture(gaugeCanvas);
  gaugeTex.colorSpace = THREE.SRGBColorSpace;
  const gaugeMat = new THREE.MeshStandardMaterial({
    map: gaugeTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: gaugeTex,
    emissiveIntensity: 1.55,
    roughness: 0.14,
    metalness: 0.1,
  });
  // Faces driver (-Z direction -> rotateY(Math.PI)) cleanly inside the open visor brow
  const gaugeScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.37, 0.135), gaugeMat);
  gaugeScreen.position.set(driverX, 0.855, 0.55);
  gaugeScreen.rotation.y = Math.PI;
  gaugeScreen.rotation.x = 0.08;
  group.add(gaugeScreen);

  // 3. Center Infotainment Screen ("LUMA701 GT • COPA LUMAIRAM")
  const infoCanvas = document.createElement('canvas');
  infoCanvas.width = 256;
  infoCanvas.height = 128;
  const iCtx = infoCanvas.getContext('2d');
  const iGrad = iCtx.createLinearGradient(0, 0, 256, 128);
  iGrad.addColorStop(0, '#0f172a');
  iGrad.addColorStop(1, '#1e3a8a');
  iCtx.fillStyle = iGrad;
  iCtx.fillRect(0, 0, 256, 128);
  iCtx.strokeStyle = '#38bdf8';
  iCtx.lineWidth = 4;
  iCtx.strokeRect(4, 4, 248, 120);
  iCtx.fillStyle = '#fde047';
  iCtx.font = '900 28px system-ui, sans-serif';
  iCtx.textAlign = 'center';
  iCtx.fillText('LUMA701 GT', 128, 56);
  iCtx.fillStyle = '#e0f2fe';
  iCtx.font = '700 16px system-ui, sans-serif';
  iCtx.fillText('COPA LUMAIRAM • TELEMETRIA', 128, 92);
  const infoTex = new THREE.CanvasTexture(infoCanvas);
  infoTex.colorSpace = THREE.SRGBColorSpace;
  const infoScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.115),
    new THREE.MeshStandardMaterial({
      map: infoTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: infoTex,
      emissiveIntensity: 0.9,
      roughness: 0.15,
    }),
  );
  infoScreen.position.set(0, 0.78, 0.542);
  infoScreen.rotation.y = Math.PI;
  infoScreen.rotation.x = 0.12;
  group.add(infoScreen);

  // 4. Center Tunnel Console & Brushed-Aluminum Sport Gear Shifter
  const consoleBase = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 1.05), carbonMat);
  consoleBase.position.set(0, 0.48, 0.18);
  group.add(consoleBase);

  const shifterGate = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.015, 0.14), brushedAluMat);
  shifterGate.position.set(0, 0.605, 0.36);
  group.add(shifterGate);

  const shifterPivot = new THREE.Group();
  shifterPivot.position.set(0, 0.61, 0.36);
  const shifterStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.11, 10), brushedAluMat);
  shifterStalk.position.y = 0.055;
  const shifterKnob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), leatherMat);
  shifterKnob.position.y = 0.115;
  const shifterCap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.008, 12), accentGoldMat);
  shifterCap.position.y = 0.14;
  shifterPivot.add(shifterStalk, shifterKnob, shifterCap);
  group.add(shifterPivot);

  // 5. Live Rotating GT 3-Spoke Sport Steering Wheel
  const steeringColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.26, 12), leatherMat);
  steeringColumn.rotation.x = Math.PI / 2 - 0.24;
  steeringColumn.position.set(driverX, 0.76, 0.56);
  group.add(steeringColumn);

  const steerMount = new THREE.Group();
  steerMount.position.set(driverX, 0.79, 0.44);
  steerMount.rotation.x = -0.24;
  group.add(steerMount);

  const steerWheelPivot = new THREE.Group();
  steerMount.add(steerWheelPivot);

  const rimRadius = 0.155;
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(rimRadius, 0.018, 12, 32), leatherMat);
  steerWheelPivot.add(wheelRim);

  // Red 12-o'clock motorsport centering stripe at top of rim
  const topMarker = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.039, 0.039), redStripeMat);
  topMarker.position.set(0, rimRadius, 0);
  steerWheelPivot.add(topMarker);

  // 3 Brushed Aluminum Spokes (left, right, bottom)
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(rimRadius * 1.85, 0.026, 0.016), brushedAluMat);
  spokeH.position.set(0, -0.01, 0);
  const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.032, rimRadius * 0.92, 0.016), brushedAluMat);
  spokeB.position.set(0, -rimRadius * 0.48, 0);
  steerWheelPivot.add(spokeH, spokeB);

  // Central Airbag Hub + Golden LUMAIRAM Crest Medallion
  const hubPad = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.06, 0.032, 18), leatherMat);
  hubPad.rotation.x = Math.PI / 2;
  const hubCrest = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.008, 14), accentGoldMat);
  hubCrest.rotation.x = Math.PI / 2;
  hubCrest.position.z = -0.016;
  steerWheelPivot.add(hubPad, hubCrest);

  // Paddle shifters behind the steering wheel
  for (const side of [-1, 1]) {
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.068, 0.008), brushedAluMat);
    paddle.position.set(side * 0.095, 0.015, 0.026);
    steerWheelPivot.add(paddle);
  }

  // 6. Dual Sport Bucket Seats (Driver + Passenger)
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
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.46, 0.02), redStripeMat);
    stripe.position.set(0, 0.36, -0.025);
    stripe.rotation.x = -0.18;

    seatGroup.add(cushion, backrest, headrest, stripe);
    group.add(seatGroup);
  }

  // 7. Interior Top Rear-View Mirror
  const mirrorStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 8), leatherMat);
  mirrorStalk.position.set(0, 1.07, 0.52);
  const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.055, 0.025), leatherMat);
  mirrorHousing.position.set(0, 1.03, 0.50);
  const mirrorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.185, 0.044),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.96, roughness: 0.06 }),
  );
  mirrorGlass.position.set(0, 1.03, 0.486);
  mirrorGlass.rotation.y = Math.PI;
  group.add(mirrorStalk, mirrorHousing, mirrorGlass);

  // Render live 3-dial GT instrument cluster
  let lastDrawMs = -1000;
  function drawGauges({ kmh = 0, rpm = 0.15, gear = '1', boostPct = 0, leftBlink = false, rightBlink = false, headlightLevel = 0 }) {
    const ctx = gaugeCanvas.getContext('2d');
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, 512, 192);

    // Subtle metallic dial rings
    const drawDial = (cx, cy, r, accent = '#334155') => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = accent;
      ctx.stroke();
    };

    // Left dial: Turbo / Boost pressure
    drawDial(102, 108, 62, '#1e293b');
    ctx.beginPath();
    ctx.arc(102, 108, 50, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * Math.min(1, boostPct), false);
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TURBO', 102, 118);

    // Center hero dial: GT Tachometer (RPM + Redline!)
    drawDial(256, 104, 78, '#475569');
    // Redline arc
    ctx.beginPath();
    ctx.arc(256, 104, 66, Math.PI * 1.92, Math.PI * 2.25, false);
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#ef4444';
    ctx.stroke();

    // RPM needle
    const clampedRpm = Math.max(0, Math.min(1, rpm));
    const needleAngle = Math.PI * 0.75 + clampedRpm * Math.PI * 1.5;
    ctx.save();
    ctx.translate(256, 104);
    ctx.rotate(needleAngle);
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(62, 0);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#ff3b30';
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(256, 104, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();

    // Big Gear indicator inside tachometer
    ctx.fillStyle = gear === 'R' ? '#ffffff' : clampedRpm > 0.88 ? '#ef4444' : '#fde047';
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.fillText(String(gear), 256, 152);

    // Right dial: Digital Speedometer
    drawDial(410, 108, 62, '#1e293b');
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 36px system-ui, sans-serif';
    ctx.fillText(String(Math.round(kmh)), 410, 114);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('KM/H', 410, 136);

    // Top Tell-Tale Indicators: Left Blinker, Headlight/High-Beam, Right Blinker
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.fillStyle = leftBlink ? '#22c55e' : '#1e293b';
    ctx.fillText('◀', 156, 30);

    ctx.fillStyle = rightBlink ? '#22c55e' : '#1e293b';
    ctx.fillText('▶', 356, 30);

    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillStyle = headlightLevel >= 2 ? '#60a5fa' : headlightLevel === 1 ? '#22d3ee' : '#334155';
    ctx.fillText(headlightLevel >= 2 ? 'ALTO' : headlightLevel === 1 ? 'FAROL' : 'DRL', 256, 22);

    gaugeTex.needsUpdate = true;
  }

  // Initial cluster draw
  drawGauges({});

  function update({ steerAngle = 0, kmh = 0, rpm = 0.15, gear = '1', boostPct = 0, lightSnap = null, isCockpit = false }) {
    // Turning LEFT (+steerAngle) rotates steering wheel counter-clockwise (+Z around forward +Z axis)
    steerWheelPivot.rotation.z = steerAngle * 3.8;
    shifterPivot.rotation.x = gear === 'R' ? -0.22 : 0.12;

    // Throttle Canvas2D gauge redraws (~20 Hz in cockpit view, ~3 Hz in exterior views)
    const nowMs = typeof performance !== 'undefined' ? performance.now() : lastDrawMs + 50;
    const minInterval = isCockpit ? 48 : 320;
    if (nowMs - lastDrawMs >= minInterval) {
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
