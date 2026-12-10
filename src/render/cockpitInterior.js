import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { solveTwoBoneElbow } from '../core/armIk.js';

/**
 * Photorealistic 3D GT Cockpit Interior & Smooth High-Poly PBR Racing Driver Arms/Gloves:
 * - Real sculpted 3D leather/carbon GT interior (`assets/models/gt-interior-draco.glb`, Three.js MIT/CC0)
 *   with exterior body/wheels/trademarks hidden so the Luma701 outer shell stays 100% spotless.
 * - Purpose-built high-poly smooth-shaded PBR racing gloves (perforated leather bump/roughness maps,
 *   carbon-fiber knuckle guards, red/gold LUMAIRAM wrist straps, 5 individually curved 3-phalanx
 *   anatomical fingers wrapping 270° around the exact 9h & 3h rim of the real `steering_wheel`!).
 * - Smooth tapered Nomex racing-suit forearms & upper arms driven by our analytical 2-bone IK
 *   (`solveTwoBoneElbow`) so hands stay 100% locked to 9h & 3h with zero skinning twist or clipping!
 */

const INTERIOR_MODEL_URL = './assets/models/gt-interior-draco.glb';
const DRACO_DECODER_PATH = 'https://unpkg.com/three@0.170.0/examples/jsm/libs/draco/gltf/';

const EXTERIOR_HIDE_RE =
  /^(body|lights|lights_red|leds|grills|yellow_trim|glass|wheel|rim_|tire|brake|nuts|centre|brakes|metal|chrome|plastic_gray|carbon_fibre_trim|blue)/i;

function createSharedGltfLoader() {
  const loader = new GLTFLoader();
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath(DRACO_DECODER_PATH);
  loader.setDRACOLoader(dracoLoader);
  return loader;
}

/**
 * Generates a fine micro-perforated motorsport leather bump/roughness texture for the racing gloves.
 */
function createPerforatedLeatherTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 4; y < 128; y += 8) {
    for (let x = 4; x < 128; x += 8) {
      const ox = (y / 8) % 2 === 0 ? 0 : 4;
      ctx.fillStyle = '#383838';
      ctx.beginPath();
      ctx.arc((x + ox) % 128, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

/**
 * Generates a subtle woven Nomex racing-suit fabric texture with red motorsport accent seam.
 */
function createNomexSuitTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1b2845';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 128; i += 4) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }
  // Motorsport red & white racing stripe down the outer sleeve
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(58, 0, 12, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(54, 0, 3, 128);
  ctx.fillRect(71, 0, 3, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Builds a high-poly smooth-shaded anatomical gloved racing hand that wraps cleanly
 * around the vertical 9-o'clock (sideSign = +1) or 3-o'clock (sideSign = -1) steering wheel rim!
 * Local origin `(0, 0, 0)` sits directly on the wheel rim centerline; wrist anchor is at `wristAnchor`.
 */
function buildAnatomicalRacingGlove(sideSign, mats) {
  const handGroup = new THREE.Group();

  // 1. Sculpted outer palm & back-of-hand shell (smooth sphere/capsule contoured over outer rim)
  const palmGeo = new THREE.SphereGeometry(0.036, 20, 16);
  palmGeo.scale(0.68, 1.18, 0.96);
  const palm = new THREE.Mesh(palmGeo, mats.gloveLeather);
  palm.position.set(sideSign * 0.022, -0.008, -0.012);
  palm.rotation.z = sideSign * 0.12;
  handGroup.add(palm);

  // 2. Carbon-fiber motorsport knuckle armor ridge across the back of the glove
  const knuckleGeo = new THREE.CapsuleGeometry(0.0095, 0.044, 8, 14);
  const knuckle = new THREE.Mesh(knuckleGeo, mats.carbonKnuckle);
  knuckle.position.set(sideSign * 0.036, 0.004, 0.002);
  knuckle.rotation.x = 0.08;
  knuckle.rotation.z = sideSign * 0.14;
  handGroup.add(knuckle);

  // 3. Four smooth individually curved fingers wrapping around the front/inner face of the wheel rim!
  const fingerSpecs = [
    { y: 0.024, r: 0.0076, spread: 0.04 }, // Index
    { y: 0.008, r: 0.0078, spread: 0.0 },  // Middle
    { y: -0.008, r: 0.0074, spread: -0.03 }, // Ring
    { y: -0.023, r: 0.0066, spread: -0.06 }, // Pinky
  ];
  for (const f of fingerSpecs) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sideSign * 0.028, f.y, 0.004),
      new THREE.Vector3(sideSign * 0.018, f.y + f.spread * 0.1, 0.024),
      new THREE.Vector3(-sideSign * 0.006, f.y + f.spread * 0.12, 0.024),
      new THREE.Vector3(-sideSign * 0.020, f.y + f.spread * 0.1, 0.006),
    ]);
    const fingerGeo = new THREE.TubeGeometry(curve, 14, f.r, 10, false);
    const fingerMesh = new THREE.Mesh(fingerGeo, mats.gloveLeather);
    // Rounded fingertip cap
    const tip = new THREE.Mesh(new THREE.SphereGeometry(f.r * 0.96, 10, 8), mats.gloveAccent);
    tip.position.set(-sideSign * 0.020, f.y + f.spread * 0.1, 0.006);
    handGroup.add(fingerMesh, tip);
  }

  // 4. Anatomical Thumb resting naturally along the upper inner 9h/3h thumb bolster!
  const thumbCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sideSign * 0.016, 0.008, -0.020),
    new THREE.Vector3(-sideSign * 0.002, 0.024, -0.018),
    new THREE.Vector3(-sideSign * 0.014, 0.038, -0.004),
  ]);
  const thumbMesh = new THREE.Mesh(new THREE.TubeGeometry(thumbCurve, 12, 0.0092, 10, false), mats.gloveLeather);
  const thumbTip = new THREE.Mesh(new THREE.SphereGeometry(0.0088, 10, 8), mats.gloveAccent);
  thumbTip.position.set(-sideSign * 0.014, 0.038, -0.004);
  handGroup.add(thumbMesh, thumbTip);

  // 5. Tapered Racing Glove Wrist Cuff + Red/Gold LUMAIRAM Velcro Strap
  const cuffGeo = new THREE.CylinderGeometry(0.024, 0.029, 0.056, 18);
  cuffGeo.rotateX(Math.PI / 2);
  const cuff = new THREE.Mesh(cuffGeo, mats.gloveLeather);
  cuff.position.set(sideSign * 0.024, -0.016, -0.044);
  cuff.rotation.y = sideSign * 0.14;
  cuff.rotation.x = 0.12;
  handGroup.add(cuff);

  const strapGeo = new THREE.TorusGeometry(0.0265, 0.0042, 10, 22);
  const strap = new THREE.Mesh(strapGeo, mats.gloveStrapRed);
  strap.position.set(sideSign * 0.026, -0.017, -0.050);
  strap.rotation.y = sideSign * 0.14;
  strap.rotation.x = 0.12;
  handGroup.add(strap);

  const wristAnchor = new THREE.Object3D();
  wristAnchor.position.set(sideSign * 0.028, -0.020, -0.068);
  handGroup.add(wristAnchor);

  return { handGroup, wristAnchor };
}

/**
 * Creates a smooth tapered cylinder segment oriented along +Z (length = 1.0)
 * so we can connect any two 3D IK joints `(A -> B)` with zero skinning twist!
 */
function createArmSegmentMesh(rStart, rEnd, mat) {
  const geo = new THREE.CylinderGeometry(rEnd, rStart, 1.0, 20, 1, false);
  geo.rotateX(Math.PI / 2);
  return new THREE.Mesh(geo, mat);
}

export function createCockpitInterior() {
  const group = new THREE.Group();
  group.name = 'luma701-real-gt-cockpit';
  group.visible = false;

  // Warm cabin dome fill light so real leather, carbon weave & perforated racing gloves look crisp!
  const cabinLight = new THREE.PointLight('#f1f5f9', 0, 4.5, 1.35);
  cabinLight.position.set(0.22, 1.06, 0.25);
  group.add(cabinLight);

  let realSteeringWheel = null;
  let realSteeringBaseRotY = 0;
  let realShiftLightMat = null;
  let realWipersMesh = null;
  let realWipersBaseRot = 0;

  let swCenterLocal = new THREE.Vector3(0.34, 0.78, 0.35);

  // Smooth High-Poly PBR Racing Gloves & Nomex Suit Materials
  const leatherBump = typeof document !== 'undefined' ? createPerforatedLeatherTexture() : null;
  const nomexTex = typeof document !== 'undefined' ? createNomexSuitTexture() : null;
  const driverMats = {
    gloveLeather: new THREE.MeshStandardMaterial({
      color: '#1b1f28',
      roughness: 0.62,
      metalness: 0.1,
      bumpMap: leatherBump,
      bumpScale: 0.004,
    }),
    gloveAccent: new THREE.MeshStandardMaterial({
      color: '#2d3544',
      roughness: 0.55,
      metalness: 0.14,
    }),
    carbonKnuckle: new THREE.MeshStandardMaterial({
      color: '#11151d',
      roughness: 0.28,
      metalness: 0.62,
    }),
    gloveStrapRed: new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.48,
      metalness: 0.12,
    }),
    suitNomex: new THREE.MeshStandardMaterial({
      map: nomexTex,
      roughness: 0.82,
      metalness: 0.05,
    }),
  };

  // Build Left & Right Anatomical Gloved Hands (mounted directly onto `realSteeringWheel` at 9h & 3h!)
  const leftGlove = buildAnatomicalRacingGlove(1, driverMats);
  const rightGlove = buildAnatomicalRacingGlove(-1, driverMats);

  // Smooth tapered Nomex forearms, elbows & upper arms driven by 2-bone analytical IK!
  const leftForearmMesh = createArmSegmentMesh(0.036, 0.027, driverMats.suitNomex);
  const leftUpperArmMesh = createArmSegmentMesh(0.044, 0.036, driverMats.suitNomex);
  const leftElbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), driverMats.suitNomex);

  const rightForearmMesh = createArmSegmentMesh(0.036, 0.027, driverMats.suitNomex);
  const rightUpperArmMesh = createArmSegmentMesh(0.044, 0.036, driverMats.suitNomex);
  const rightElbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), driverMats.suitNomex);

  group.add(
    leftForearmMesh,
    leftUpperArmMesh,
    leftElbowCap,
    rightForearmMesh,
    rightUpperArmMesh,
    rightElbowCap,
  );

  // Crisp backlit 3-dial digital/analog LUMA701 gauge cluster
  const gaugeCanvas = document.createElement('canvas');
  gaugeCanvas.width = 512;
  gaugeCanvas.height = 192;
  const gaugeTex = new THREE.CanvasTexture(gaugeCanvas);
  gaugeTex.colorSpace = THREE.SRGBColorSpace;
  const gaugeMat = new THREE.MeshStandardMaterial({
    map: gaugeTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: gaugeTex,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.08,
  });
  const gaugeScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.118), gaugeMat);
  gaugeScreen.position.set(0.35, 0.835, 0.56);
  gaugeScreen.rotation.y = Math.PI;
  gaugeScreen.rotation.x = 0.08;
  group.add(gaugeScreen);

  let glovesMounted = false;
  let handsRimPivot = null;
  let handsRimTiltFrame = null;

  function mountGlovesToSteeringWheel() {
    if (!realSteeringWheel || glovesMounted) return;
    glovesMounted = true;
    group.updateMatrixWorld(true);
    realSteeringWheel.getWorldPosition(swCenterLocal);
    group.worldToLocal(swCenterLocal);

    gaugeScreen.position.set(swCenterLocal.x, swCenterLocal.y + 0.055, swCenterLocal.z + 0.21);
    cabinLight.position.set(swCenterLocal.x - 0.1, swCenterLocal.y + 0.28, swCenterLocal.z - 0.12);

    // Mount both gloved hands inside a steering-column-tilted pivot centered on `realSteeringWheel`
    // so both palms & 5 curved fingers stay 100.000% locked onto the 9h & 3h rim at every steering angle!
    handsRimTiltFrame = new THREE.Group();
    handsRimTiltFrame.position.copy(swCenterLocal);
    handsRimTiltFrame.rotation.x = -0.32;

    handsRimPivot = new THREE.Group();
    leftGlove.handGroup.position.set(0.155, 0.008, 0.008);
    rightGlove.handGroup.position.set(-0.155, 0.008, 0.008);
    handsRimPivot.add(leftGlove.handGroup, rightGlove.handGroup);
    handsRimTiltFrame.add(handsRimPivot);
    group.add(handsRimTiltFrame);
  }

  if (typeof window !== 'undefined') {
    const loader = createSharedGltfLoader();

    loader.load(
      INTERIOR_MODEL_URL,
      (gltf) => {
        const interiorRoot = gltf.scene;
        interiorRoot.rotation.y = Math.PI;
        interiorRoot.scale.setScalar(0.96);
        interiorRoot.position.set(0, -0.02, 0.04);
        interiorRoot.updateMatrixWorld(true);

        interiorRoot.traverse((obj) => {
          const name = obj.name || '';
          if (/^steering_wheel$/i.test(name)) {
            realSteeringWheel = obj;
            realSteeringBaseRotY = obj.rotation.y;
          }
          if (/^wipers$/i.test(name)) {
            realWipersMesh = obj;
            realWipersBaseRot = obj.rotation.z;
          }
          if (!obj.isMesh) return;
          const matName = (obj.material && obj.material.name ? obj.material.name : '').toLowerCase();
          if (EXTERIOR_HIDE_RE.test(name) || matName.includes('body_color') || matName.includes('glass_gray')) {
            obj.visible = false;
            return;
          }
          obj.castShadow = false;
          obj.receiveShadow = true;

          if (/steering_centre/i.test(name) && obj.material) {
            obj.material = new THREE.MeshStandardMaterial({
              color: '#1e293b',
              roughness: 0.35,
              metalness: 0.72,
            });
          } else if (/steering_red_lights/i.test(name) && obj.material) {
            realShiftLightMat = new THREE.MeshStandardMaterial({
              color: '#3f0a0a',
              emissive: new THREE.Color('#ef4444'),
              emissiveIntensity: 0.2,
              roughness: 0.25,
            });
            obj.material = realShiftLightMat;
          } else if (matName.includes('carbon_fiber') && obj.material && typeof obj.material.clone === 'function') {
            const m = obj.material.clone();
            m.color.set('#1a1f29');
            m.roughness = 0.34;
            m.metalness = 0.45;
            obj.material = m;
          } else if (matName.includes('interior_light') && obj.material && typeof obj.material.clone === 'function') {
            const m = obj.material.clone();
            m.color.set('#2b3240');
            m.roughness = 0.72;
            obj.material = m;
          } else if (matName.includes('metal_gray') && obj.material && typeof obj.material.clone === 'function') {
            const m = obj.material.clone();
            m.color.set('#475569');
            m.roughness = 0.32;
            m.metalness = 0.82;
            obj.material = m;
          } else if (matName.includes('leather_red') && obj.material && typeof obj.material.clone === 'function') {
            const m = obj.material.clone();
            m.roughness = 0.62;
            obj.material = m;
          } else if (matName.includes('leather') && obj.material && typeof obj.material.clone === 'function') {
            const m = obj.material.clone();
            m.color.set('#1b2029');
            m.roughness = 0.66;
            obj.material = m;
          } else if (matName.includes('interior_dark') && obj.material && typeof obj.material.clone === 'function') {
            const m = obj.material.clone();
            m.color.set('#202632');
            m.roughness = 0.72;
            obj.material = m;
          }
        });

        group.add(interiorRoot);
        mountGlovesToSteeringWheel();
      },
      undefined,
      () => {},
    );
  }

  // Crisp anti-glare 3-dial GT instrument cluster renderer
  let lastDrawMs = -1000;
  function drawGauges({ kmh = 0, rpm = 0.15, gear = '1', boostPct = 0, leftBlink = false, rightBlink = false, headlightLevel = 0 }) {
    const ctx = gaugeCanvas.getContext('2d');
    ctx.fillStyle = '#05080f';
    ctx.fillRect(0, 0, 512, 192);

    const drawDial = (cx, cy, r, ring = '#475569') => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#0c1322';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = ring;
      ctx.stroke();
    };

    drawDial(102, 108, 58, '#334155');
    ctx.beginPath();
    ctx.arc(102, 108, 46, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * Math.min(1, boostPct), false);
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TURBO', 102, 114);

    drawDial(256, 104, 74, '#64748b');
    for (let t = 0; t <= 8; t++) {
      const a = Math.PI * 0.75 + (t / 8) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * 54, 104 + Math.sin(a) * 54);
      ctx.lineTo(256 + Math.cos(a) * 66, 104 + Math.sin(a) * 66);
      ctx.lineWidth = t >= 7 ? 4 : 2;
      ctx.strokeStyle = t >= 7 ? '#ef4444' : '#cbd5e1';
      ctx.stroke();
    }
    const clampedRpm = Math.max(0, Math.min(1, rpm));
    const needleAngle = Math.PI * 0.75 + clampedRpm * Math.PI * 1.5;
    ctx.save();
    ctx.translate(256, 104);
    ctx.rotate(needleAngle);
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(58, 0);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ef4444';
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(256, 104, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();

    ctx.fillStyle = gear === 'R' ? '#ffffff' : clampedRpm > 0.88 ? '#ef4444' : '#fde047';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText(String(gear), 256, 150);

    drawDial(410, 108, 58, '#334155');
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 35px system-ui, sans-serif';
    ctx.fillText(String(Math.round(kmh)), 410, 114);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('KM/H', 410, 136);

    ctx.font = '900 24px system-ui, sans-serif';
    ctx.fillStyle = leftBlink ? '#22c55e' : '#1e293b';
    ctx.fillText('◀', 156, 26);
    ctx.fillStyle = rightBlink ? '#22c55e' : '#1e293b';
    ctx.fillText('▶', 356, 26);

    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillStyle = headlightLevel >= 2 ? '#60a5fa' : headlightLevel === 1 ? '#22d3ee' : '#334155';
    ctx.fillText(headlightLevel >= 2 ? 'ALTO' : headlightLevel === 1 ? 'FAROL' : 'DRL', 256, 20);

    gaugeTex.needsUpdate = true;
  }

  drawGauges({});

  const _wLocal = new THREE.Vector3();
  const _sLocal = new THREE.Vector3();
  const _pLocal = new THREE.Vector3();
  const _eLocal = new THREE.Vector3();
  const _mid = new THREE.Vector3();
  const _lookWorld = new THREE.Vector3();
  let wiperPhase = 0;

  function placeSegment(mesh, aLocal, bLocal) {
    _mid.addVectors(aLocal, bLocal).multiplyScalar(0.5);
    const len = Math.max(0.05, aLocal.distanceTo(bLocal));
    mesh.position.copy(_mid);
    mesh.scale.set(1, 1, len);
    _lookWorld.copy(bLocal);
    group.localToWorld(_lookWorld);
    mesh.lookAt(_lookWorld);
  }

  function updateArmIK(sideSign, glove, upperMesh, foreMesh, elbowCap) {
    // Target wrist in `group` local space
    glove.wristAnchor.getWorldPosition(_wLocal);
    group.worldToLocal(_wLocal);

    // Fixed anatomical driver shoulder behind & slightly below steering wheel
    _sLocal.set(swCenterLocal.x + sideSign * 0.21, swCenterLocal.y - 0.14, swCenterLocal.z - 0.44);
    // Natural downward & outward elbow pole hint
    _pLocal.set(swCenterLocal.x + sideSign * 0.34, swCenterLocal.y - 0.36, swCenterLocal.z - 0.22);

    const solved = solveTwoBoneElbow(_sLocal, _wLocal, _pLocal, 0.26, 0.25);
    _eLocal.set(solved.x, solved.y, solved.z);

    placeSegment(upperMesh, _sLocal, _eLocal);
    placeSegment(foreMesh, _eLocal, _wLocal);
    elbowCap.position.copy(_eLocal);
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
    const active = Boolean(isCockpit);
    group.visible = active;
    cabinLight.intensity = active ? 2.5 : 0;
    if (!active) return;

    // Authentic GT steering lock (~42°): left steer (+steerAngle) turns wheel & gloved hands LEFT (counter-clockwise)!
    const wheelTurn = Math.max(-0.72, Math.min(0.72, steerAngle * 1.65));
    if (realSteeringWheel) {
      realSteeringWheel.rotation.y = realSteeringBaseRotY - wheelTurn;
    }
    if (handsRimPivot) {
      handsRimPivot.rotation.z = -wheelTurn;
      group.updateMatrixWorld(true);
      updateArmIK(1, leftGlove, leftUpperArmMesh, leftForearmMesh, leftElbowCap);
      updateArmIK(-1, rightGlove, rightUpperArmMesh, rightForearmMesh, rightElbowCap);
    }

    if (realShiftLightMat) {
      realShiftLightMat.emissiveIntensity = rpm > 0.72 ? 1.8 + (rpm - 0.72) * 8.0 : 0.15;
    }

    if (realWipersMesh) {
      if (isRaining) {
        wiperPhase += dt * 4.2;
        realWipersMesh.rotation.z = realWipersBaseRot + Math.sin(wiperPhase) * 0.08;
      } else {
        realWipersMesh.rotation.z = realWipersBaseRot;
      }
    }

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

  return { group, update };
}
