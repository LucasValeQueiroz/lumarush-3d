import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { createDriverAvatar } from './driverAvatar.js';
import { computeGearShiftBlend, computeShiftLightState } from '../core/armIk.js';
import {
  computeClusterModeBadge,
  formatClusterSpeedDisplay,
  formatClusterLapTime,
} from '../core/renderMath.js';
import { computeWiperSweepRate } from './windshieldRain.js';

/**
 * Photorealistic 3D GT cockpit for the Luma701:
 * - Real sculpted leather/carbon GT interior (`assets/models/gt-interior-draco.glb`, from the Three.js examples)
 *   with all exterior body parts hidden so the Luma701 outer shell stays spotless.
 * - Realistic skinned human driver (`assets/models/driver-avatar.glb`) driven by 2-bone arm IK and
 *   finger curling, gripping the real rotating steering wheel at 9 and 3 o'clock (see driverAvatar.js).
 * - Backlit 3-dial LUMA701 gauge cluster, shift lights and rain wipers.
 */

const INTERIOR_MODEL_URL = './assets/models/gt-interior-draco.glb';
const AVATAR_MODEL_URL = './assets/models/driver-avatar.glb';
const DRACO_DECODER_PATH = './vendor/three/addons/libs/draco/gltf/';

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
 * Procedural 2x2 diagonal twill carbon-fiber weave texture for authentic GT-RS cockpit trim.
 */
function createCarbonWeaveTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#141820';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const alt = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = alt ? '#232a38' : '#10141c';
      ctx.fillRect(x, y, 7, 3);
      ctx.fillStyle = alt ? '#1a202c' : '#283040';
      ctx.fillRect(x, y + 4, 7, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural fine perforated alcantara / racing leather grain bump map.
 */
function createLeatherGrainTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 2; y < 64; y += 6) {
    for (let x = 2; x < 64; x += 6) {
      const ox = (y % 12 === 2) ? 0 : 3;
      ctx.fillStyle = '#525252';
      ctx.beginPath();
      ctx.arc((x + ox) % 64, y, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}

export function createCockpitInterior() {
  const group = new THREE.Group();
  group.name = 'luma701-real-gt-cockpit';
  group.visible = true;

  // Warm cabin fill light so leather, carbon and skin read naturally without washing out hands.
  const carbonWeaveTex = createCarbonWeaveTexture();
  const leatherGrainTex = createLeatherGrainTexture();
  const cabinLight = new THREE.PointLight('#f1f5f9', 0, 4.5, 1.35);
  cabinLight.position.set(0.22, 1.06, 0.25);
  group.add(cabinLight);

  let realSteeringWheel = null;
  let realSteeringBaseRotY = 0;
  let realShiftLightMat = null;
  let realWipersMesh = null;
  let realWipersBaseRot = 0;
  let leftGripTarget = null;
  let rightGripTarget = null;
  let shifterPivot = null;
  let shifterGripTarget = null;
  let wheelMounted = false;
  const exteriorClipShellMeshes = [];
  const swCenterLocal = new THREE.Vector3(0.34, 0.78, 0.35);

  // Sculpted Curved Ergonomic GT3 Carbon-Shell Bucket Seats (zero boxy corners through rear quarter glass!)
  const bucketSeatsGroup = new THREE.Group();
  const seatLeatherMat = new THREE.MeshStandardMaterial({ color: '#181c24', roughness: 0.58, metalness: 0.16 });
  const seatCarbonMat = new THREE.MeshStandardMaterial({ color: '#11151d', roughness: 0.36, metalness: 0.38 });
  const seatBolsterMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.52, metalness: 0.18 });
  for (const sx of [0.34, -0.34]) {
    const seat = new THREE.Group();
    // Contoured rounded carbon-shell backrest (raised cleanly above y=0.34m floor pan)
    const backShell = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.31, 8, 12), seatCarbonMat);
    backShell.scale.set(1.18, 1.0, 0.34);
    backShell.position.set(0, 0.67, -0.39);
    backShell.rotation.x = -0.22;

    // Ergonomic sculpted backrest side bolsters (left & right)
    for (const bx of [-0.17, 0.17]) {
      const bolster = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.34, 6, 10), seatLeatherMat);
      bolster.position.set(bx, 0.66, -0.34);
      bolster.rotation.x = -0.22;
      seat.add(bolster);
    }

    // Physical GT3 Bucket Seat Base Cushion + Thigh Side Bolsters (supports driver pelvis strictly above floorPan y=0.34m!)
    const seatBaseCushion = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.085, 0.44), seatLeatherMat);
    seatBaseCushion.position.set(0, 0.415, -0.14);
    seatBaseCushion.rotation.x = -0.08;
    const seatCenterPad = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.025, 0.36), seatBolsterMat);
    seatCenterPad.position.set(0, 0.452, -0.13);
    seatCenterPad.rotation.x = -0.08;
    for (const bx of [-0.175, 0.175]) {
      const thighBolster = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.32, 6, 10), seatLeatherMat);
      thighBolster.rotation.x = Math.PI / 2 - 0.08;
      thighBolster.position.set(bx, 0.455, -0.12);
      seat.add(thighBolster);
    }

    // Smooth rounded racing headrest cushion
    const headrest = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.08, 8, 12), seatLeatherMat);
    headrest.scale.set(1.1, 1.0, 0.52);
    headrest.position.set(0, 0.94, -0.45);
    headrest.rotation.x = -0.14;

    // Contoured crimson alcantara center insert
    const stripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.28, 6, 10), seatBolsterMat);
    stripe.scale.set(1.0, 1.0, 0.28);
    stripe.position.set(0, 0.67, -0.345);
    stripe.rotation.x = -0.22;

    seat.add(backShell, seatBaseCushion, seatCenterPad, headrest, stripe);
    seat.position.x = sx;
    bucketSeatsGroup.add(seat);
  }
  group.add(bucketSeatsGroup);

  // Solid Dark 3rd-Person Cabin Tub (floor pan, rear parcel shelf sealing rear glass, inner door cards & sculpted low dash cowl)
  // Eliminates 100% of see-through road asphalt under the rear/side windows AND removes boxy grey cylinders from 3P view!
  const cabinTubGroup = new THREE.Group();
  const tubMat = new THREE.MeshStandardMaterial({ color: '#0d1017', roughness: 0.88, metalness: 0.06, side: THREE.DoubleSide });
  const dashCowlMat = new THREE.MeshStandardMaterial({
    color: '#151a24',
    roughness: 0.72,
    metalness: 0.12,
    bumpMap: leatherGrainTex || null,
    bumpScale: 0.004,
  });
  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.05, 1.85), tubMat);
  floorPan.position.set(0, 0.34, -0.18);
  const rearBulkhead = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.36, 0.06), tubMat);
  rearBulkhead.position.set(0, 0.52, -0.52);
  // Dark alcantara rear parcel shelf completely seals the rear glass deck so zero asphalt ever shows through!
  const rearParcelShelf = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.96), tubMat);
  rearParcelShelf.position.set(0, 0.64, -0.98);
  const centerTunnel = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.22, 1.06), dashCowlMat);
  centerTunnel.position.set(0, 0.46, 0.04);
  // Lower dark inner door cards & front firewall (seals side-window lower gaps cleanly)
  const leftDoorInner = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 1.24), tubMat);
  leftDoorInner.position.set(0.62, 0.51, 0.02);
  const rightDoorInner = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 1.24), tubMat);
  rightDoorInner.position.set(-0.62, 0.51, 0.02);
  const frontFirewall = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.34, 0.06), tubMat);
  frontFirewall.position.set(0, 0.52, 0.68);
  // Sleek low-profile sculpted dark leather GT dashboard cowl tucked cleanly AHEAD of the steering wheel!
  const dashSculptGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.12, 14, 1, false, 0, Math.PI);
  dashSculptGeo.rotateZ(Math.PI / 2);
  const dashUpper = new THREE.Mesh(dashSculptGeo, dashCowlMat);
  dashUpper.scale.set(1.0, 0.72, 1.35);
  dashUpper.position.set(0, 0.64, 0.56);
  cabinTubGroup.add(floorPan, rearBulkhead, rearParcelShelf, centerTunnel, leftDoorInner, rightDoorInner, frontFirewall, dashUpper);
  group.add(cabinTubGroup);

  // Sculpted 3D GT-RS Center-Console Transmission Tunnel + Gold-Stitched Leather Boot & Motorsport Shifter
  const shifterBase = new THREE.Group();
  const consoleCarbonMat = new THREE.MeshStandardMaterial({
    color: '#181e2a',
    map: carbonWeaveTex || null,
    roughness: 0.36,
    metalness: 0.42,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: '#12161f',
    bumpMap: leatherGrainTex || null,
    bumpScale: 0.004,
    roughness: 0.74,
    metalness: 0.08,
  });
  const bezelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.88 });
  const shaftMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.18, metalness: 0.90 });
  const knobMat = new THREE.MeshStandardMaterial({
    color: '#141922',
    bumpMap: leatherGrainTex || null,
    bumpScale: 0.0035,
    roughness: 0.48,
    metalness: 0.22,
  });
  const goldStitchMat = new THREE.MeshStandardMaterial({
    color: '#eab308',
    emissive: new THREE.Color('#854d0e'),
    emissiveIntensity: 0.18,
    roughness: 0.38,
    metalness: 0.25,
  });

  // 2x2 Carbon-weave GT center console tunnel + brushed-aluminum shifter surround trim plate
  const consoleTunnel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.56), consoleCarbonMat);
  consoleTunnel.position.set(0, -0.09, -0.04);
  const consoleTrimPlate = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.006, 0.185), bezelMat);
  consoleTrimPlate.position.set(0, 0.002, 0.0);
  shifterBase.add(consoleTunnel, consoleTrimPlate);

  const bootBezel = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.0055, 8, 24), bezelMat);
  bootBezel.rotation.x = Math.PI / 2;
  bootBezel.position.y = 0.006;
  shifterBase.add(bootBezel);

  const bootMesh = new THREE.Mesh(new THREE.ConeGeometry(0.050, 0.074, 18), bootMat);
  bootMesh.position.y = 0.038;
  shifterBase.add(bootMesh);

  // Twin racing-gold contrast stitching seams running down the GT-RS leather shift boot
  for (const sx of [-1, 1]) {
    const bootStitch = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0022, 0.072, 6), goldStitchMat);
    bootStitch.position.set(sx * 0.025, 0.038, -0.012);
    bootStitch.rotation.z = sx * 0.54;
    bootStitch.rotation.x = 0.18;
    shifterBase.add(bootStitch);
  }

  shifterPivot = new THREE.Group();
  shifterPivot.position.set(0, 0.03, 0);
  const shaftMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.010, 0.105, 12), shaftMat);
  shaftMesh.position.y = 0.054;
  const knobCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.012, 0.018, 16), bezelMat);
  knobCollar.position.y = 0.098;
  const knobMesh = new THREE.Mesh(new THREE.SphereGeometry(0.0285, 18, 14), knobMat);
  knobMesh.scale.set(1.0, 1.14, 1.0);
  knobMesh.position.y = 0.123;
  const knobCap = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.022, 0.004, 18), bezelMat);
  knobCap.position.y = 0.153;
  const knobRing = new THREE.Mesh(new THREE.TorusGeometry(0.0235, 0.0028, 8, 22), goldStitchMat);
  knobRing.rotation.x = Math.PI / 2;
  knobRing.position.y = 0.146;
  shifterGripTarget = new THREE.Object3D();
  shifterGripTarget.position.set(0, 0.128, 0);
  shifterPivot.add(shaftMesh, knobCollar, knobMesh, knobCap, knobRing, shifterGripTarget);
  shifterBase.add(shifterPivot);
  shifterBase.position.set(swCenterLocal.x - 0.29, swCenterLocal.y - 0.22, swCenterLocal.z + 0.14);
  group.add(shifterBase);

  // Lower-left inner door leather bolster panel (closes the door-sill asphalt gap cleanly!)
  const doorBolster = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.38, 0.92),
    new THREE.MeshStandardMaterial({ color: '#161b24', roughness: 0.72, metalness: 0.12 }),
  );
  doorBolster.position.set(swCenterLocal.x + 0.45, swCenterLocal.y - 0.18, swCenterLocal.z + 0.06);
  doorBolster.visible = false;
  group.add(doorBolster);

  // Dark lower passenger-dash backing panel (strictly on passenger side, 13cm clear of right KM/H gauge dial!)
  const dashMatDark = new THREE.MeshStandardMaterial({ color: '#121720', roughness: 0.78, metalness: 0.12 });
  const dashBacking = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.05), dashMatDark);
  dashBacking.position.set(swCenterLocal.x - 0.50, swCenterLocal.y - 0.14, swCenterLocal.z + 0.23);
  dashBacking.visible = false;
  group.add(dashBacking);

  // Full-width dark lower instrument-cluster shroud strictly BELOW the 3 dials (100% seals hood/road light leaks!)
  const clusterShroud = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 0.05), dashMatDark);
  clusterShroud.position.set(swCenterLocal.x - 0.08, swCenterLocal.y - 0.12, swCenterLocal.z + 0.22);
  clusterShroud.visible = false;
  group.add(clusterShroud);

  // Sculpted 3D Curved Alcantara GT-RS Instrument Binnacle Hood arching cleanly over the 3-dial cluster!
  const binnacleHoodGroup = new THREE.Group();
  const binnacleMat = new THREE.MeshStandardMaterial({
    color: '#141923',
    roughness: 0.72,
    metalness: 0.14,
    bumpMap: leatherGrainTex || null,
    bumpScale: 0.004,
  });
  const hoodArch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.175, 0.185, 0.11, 20, 1, true, -Math.PI * 0.44, Math.PI * 0.88),
    binnacleMat,
  );
  hoodArch.rotation.x = Math.PI * 0.5;
  hoodArch.scale.set(1.04, 1.0, 0.48);
  hoodArch.position.set(0, 0.008, -0.025);
  const hoodBack = new THREE.Mesh(new THREE.BoxGeometry(0.355, 0.132, 0.025), binnacleMat);
  hoodBack.position.set(0, -0.002, 0.02);
  binnacleHoodGroup.add(hoodArch, hoodBack);
  binnacleHoodGroup.position.set(0.35, 0.835, 0.565);
  binnacleHoodGroup.visible = false;
  group.add(binnacleHoodGroup);

  // Live Real-Time Rearview Mirror System (crisp 512x192 HDR-clean render target @ 25 Hz -> feeds center + left/right mirrors!)
  const mirrorRT = new THREE.WebGLRenderTarget(512, 192, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
    stencilBuffer: false,
  });
  mirrorRT.texture.colorSpace = THREE.SRGBColorSpace;
  // rotation.y = Math.PI on the mirror glass already maps left/right cleanly as a real mirror (no double-flip!)

  const mirrorCam = new THREE.PerspectiveCamera(54, 512 / 192, 0.5, 480);
  const mirrorGlassMat = new THREE.MeshBasicMaterial({
    map: mirrorRT.texture,
    color: '#eef5fc', // crisp GT auto-dimming anti-glare mirror tint
  });
  const mirrorFrameMat = new THREE.MeshStandardMaterial({
    color: '#111620',
    roughness: 0.28,
    metalness: 0.62,
  });
  const mirrorChromeMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.22,
    metalness: 0.86,
  });

  // Sculpted rounded-trapezoid GT-RS rearview mirror contour (authentic modern frameless sports-car silhouette!)
  function createGtMirrorShape(halfW, halfH, cornerR = 0.014, topTaper = 0.012) {
    const s = new THREE.Shape();
    const wTop = halfW - topTaper;
    s.moveTo(-wTop + cornerR, halfH);
    s.lineTo(wTop - cornerR, halfH);
    s.quadraticCurveTo(wTop, halfH, wTop + topTaper * 0.35, halfH - cornerR);
    s.lineTo(halfW, -halfH + cornerR);
    s.quadraticCurveTo(halfW, -halfH, halfW - cornerR, -halfH);
    s.lineTo(-halfW + cornerR, -halfH);
    s.quadraticCurveTo(-halfW, -halfH, -halfW, -halfH + cornerR);
    s.lineTo(-wTop - topTaper * 0.35, halfH - cornerR);
    s.quadraticCurveTo(-wTop, halfH, -wTop + cornerR, halfH);
    s.closePath();
    return s;
  }

  function makeNormalizedShapeGlassGeo(shape, uMin = 0, uMax = 1, vMin = 0, vMax = 1) {
    const geo = new THREE.ShapeGeometry(shape, 18);
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const spanX = Math.max(0.001, bb.max.x - bb.min.x);
    const spanY = Math.max(0.001, bb.max.y - bb.min.y);
    const pos = geo.attributes.position;
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const nx = (pos.getX(i) - bb.min.x) / spanX;
      const ny = (pos.getY(i) - bb.min.y) / spanY;
      uvs[i * 2] = uMin + nx * (uMax - uMin);
      uvs[i * 2 + 1] = vMin + ny * (vMax - vMin);
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    return geo;
  }

  // Asymmetric aerodynamic GT exterior side-mirror contour (flat inner edge toward A-pillar, tapered outer tip!)
  function createSideMirrorShape(sideSign) {
    const s = new THREE.Shape();
    const sx = sideSign; // +1 for left mirror, -1 for right mirror
    s.moveTo(-0.072 * sx, -0.044);
    s.lineTo(0.052 * sx, -0.040);
    s.quadraticCurveTo(0.088 * sx, -0.032, 0.086 * sx, 0.006);
    s.quadraticCurveTo(0.082 * sx, 0.044, 0.022 * sx, 0.048);
    s.lineTo(-0.064 * sx, 0.044);
    s.quadraticCurveTo(-0.082 * sx, 0.036, -0.082 * sx, 0.0);
    s.quadraticCurveTo(-0.082 * sx, -0.038, -0.072 * sx, -0.044);
    s.closePath();
    return s;
  }

  // 1. Sculpted Frameless GT-RS Top-Center Rearview Mirror with beveled aluminum shell & articulated ball-joint ceiling mount
  const topMirrorGroup = new THREE.Group();
  const housingShape = createGtMirrorShape(0.114, 0.031, 0.013, 0.012);
  const topMirrorHousingGeo = new THREE.ExtrudeGeometry(housingShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 3,
  });
  const topMirrorHousing = new THREE.Mesh(topMirrorHousingGeo, mirrorFrameMat);
  topMirrorHousing.position.z = 0.003;

  const glassShape = createGtMirrorShape(0.109, 0.027, 0.011, 0.011);
  const topMirrorGlass = new THREE.Mesh(makeNormalizedShapeGlassGeo(glassShape, 0.02, 0.98, 0.04, 0.96), mirrorGlassMat);
  topMirrorGlass.rotation.y = Math.PI; // faces -Z toward driver
  // Sit 5mm cleanly in front of the housing front bevel (-0.001) to guarantee ZERO z-fighting across the entire mirror!
  topMirrorGlass.position.z = -0.006;

  // Subtle auto-dimming sensor LED & metallic micro-bezel accent at bottom center
  const sensorLed = new THREE.Mesh(
    new THREE.CircleGeometry(0.0024, 10),
    new THREE.MeshBasicMaterial({ color: '#22c55e' }),
  );
  sensorLed.rotation.y = Math.PI;
  sensorLed.position.set(0, -0.024, -0.007);

  // Articulated rear ball-joint socket + tall angled aluminum stalk anchored solidly INTO the roof headliner!
  const ballJoint = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 10), mirrorChromeMat);
  ballJoint.position.set(0, 0.006, 0.020);
  const topMirrorStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.165, 10), mirrorFrameMat);
  topMirrorStalk.position.set(0, 0.092, 0.036);
  topMirrorStalk.rotation.x = -0.26;
  const roofMountPod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.015, 0.028, 12), mirrorFrameMat);
  roofMountPod.position.set(0, 0.168, 0.056);
  roofMountPod.rotation.x = -0.20;

  topMirrorGroup.add(topMirrorHousing, topMirrorGlass, sensorLed, ballJoint, topMirrorStalk, roofMountPod);
  topMirrorGroup.position.set(swCenterLocal.x - 0.30, swCenterLocal.y + 0.285, swCenterLocal.z + 0.10);
  topMirrorGroup.rotation.set(0.03, 0.14, 0);
  topMirrorGroup.visible = false;
  group.add(topMirrorGroup);

  // 2. Sculpted Left Side-View Mirror (aerodynamic asymmetric contour, cropped left-lane UVs u=0.55..0.98)
  const leftSideMirrorGroup = new THREE.Group();
  const leftShape = createSideMirrorShape(1);
  const leftBezelGeo = new THREE.ExtrudeGeometry(leftShape, {
    depth: 0.006,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  const leftBezel = new THREE.Mesh(leftBezelGeo, mirrorFrameMat);
  leftBezel.rotation.y = Math.PI;
  leftBezel.position.z = 0.005;
  const leftGlass = new THREE.Mesh(makeNormalizedShapeGlassGeo(leftShape, 0.55, 0.98, 0.08, 0.92), mirrorGlassMat);
  leftGlass.rotation.y = Math.PI;
  leftGlass.scale.setScalar(0.93);
  leftSideMirrorGroup.add(leftBezel, leftGlass);
  leftSideMirrorGroup.position.set(swCenterLocal.x + 0.62, swCenterLocal.y + 0.018, swCenterLocal.z - 0.048);
  leftSideMirrorGroup.rotation.set(0.01, -0.34, 0);
  leftSideMirrorGroup.visible = false;
  group.add(leftSideMirrorGroup);

  // 3. Sculpted Right Side-View Mirror (aerodynamic asymmetric contour, cropped right-lane UVs u=0.02..0.45)
  const rightSideMirrorGroup = new THREE.Group();
  const rightShape = createSideMirrorShape(-1);
  const rightBezelGeo = new THREE.ExtrudeGeometry(rightShape, {
    depth: 0.006,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  const rightBezel = new THREE.Mesh(rightBezelGeo, mirrorFrameMat);
  rightBezel.rotation.y = Math.PI;
  rightBezel.position.z = 0.005;
  const rightGlass = new THREE.Mesh(makeNormalizedShapeGlassGeo(rightShape, 0.02, 0.45, 0.08, 0.92), mirrorGlassMat);
  rightGlass.rotation.y = Math.PI;
  rightGlass.scale.setScalar(0.93);
  rightSideMirrorGroup.add(rightBezel, rightGlass);
  rightSideMirrorGroup.position.set(swCenterLocal.x - 1.26, swCenterLocal.y + 0.018, swCenterLocal.z - 0.048);
  rightSideMirrorGroup.rotation.set(0.01, 0.40, 0);
  rightSideMirrorGroup.visible = false;
  group.add(rightSideMirrorGroup);

  // Backlit 3-dial GT-RS HiDPI instrument cluster (1024x384 crisp motorsport dials)
  const gaugeCanvas = document.createElement('canvas');
  gaugeCanvas.width = 1024;
  gaugeCanvas.height = 384;
  const gaugeTex = new THREE.CanvasTexture(gaugeCanvas);
  gaugeTex.colorSpace = THREE.SRGBColorSpace;
  gaugeTex.anisotropy = 8;
  const gaugeMat = new THREE.MeshStandardMaterial({
    map: gaugeTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: gaugeTex,
    emissiveIntensity: 0.92,
    roughness: 0.22,
    metalness: 0.08,
    transparent: true,
  });
  const gaugeScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.118), gaugeMat);
  gaugeScreen.position.set(0.35, 0.835, 0.56);
  gaugeScreen.rotation.y = Math.PI;
  gaugeScreen.rotation.x = 0.08;
  gaugeScreen.visible = false;
  group.add(gaugeScreen);

  // Physical 3D Brushed-Aluminum GT-RS Dial Bezel Rings mounted directly onto gaugeScreen for genuine sports-car depth!
  const dialRingMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.88 });
  const centerRing = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.0024, 10, 32), dialRingMat);
  centerRing.position.set(0, -0.009, 0.003);
  const leftRing = new THREE.Mesh(new THREE.TorusGeometry(0.0335, 0.0021, 10, 28), dialRingMat);
  leftRing.position.set(-0.095, -0.010, 0.003);
  const rightRing = new THREE.Mesh(new THREE.TorusGeometry(0.0335, 0.0021, 10, 28), dialRingMat);
  rightRing.position.set(0.095, -0.010, 0.003);
  gaugeScreen.add(centerRing, leftRing, rightRing);

  // 9-LED Sequential F1/GT3 RPM Shift-Light Strip mounted right along the top gauge bezel!
  const shiftLedGroup = new THREE.Group();
  const shiftLedColors = ['#22c55e', '#22c55e', '#22c55e', '#f59e0b', '#f59e0b', '#f59e0b', '#ef4444', '#ef4444', '#ef4444'];
  const shiftLedMats = [];
  const shiftLedBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.155, 0.011, 0.012),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.45, metalness: 0.5 }),
  );
  shiftLedGroup.add(shiftLedBar);
  const ledDotGeo = new THREE.BoxGeometry(0.011, 0.006, 0.006);
  for (let i = 0; i < 9; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      emissive: new THREE.Color(shiftLedColors[i]),
      emissiveIntensity: 0.05,
      roughness: 0.2,
    });
    const dot = new THREE.Mesh(ledDotGeo, mat);
    dot.position.set(-0.064 + i * 0.016, 0, -0.005);
    shiftLedGroup.add(dot);
    shiftLedMats.push(mat);
  }
  shiftLedGroup.position.set(0.35, 0.902, 0.552);
  shiftLedGroup.visible = false;
  group.add(shiftLedGroup);

  let leftPaddle = null;
  let rightPaddle = null;

  let driver = null;
  let interiorLoaded = false;
  let avatarLoaded = false;
  let resolveReady = null;
  const readyPromise = new Promise((resolve) => {
    resolveReady = resolve;
  });
  function checkReady() {
    if (interiorLoaded && avatarLoaded && resolveReady) {
      const done = resolveReady;
      resolveReady = null;
      done(true);
    }
  }

  function mountWheelAnchors() {
    if (!realSteeringWheel || wheelMounted) return;
    wheelMounted = true;
    group.updateMatrixWorld(true);
    realSteeringWheel.getWorldPosition(swCenterLocal);
    group.worldToLocal(swCenterLocal);

    gaugeScreen.position.set(swCenterLocal.x, swCenterLocal.y + 0.055, swCenterLocal.z + 0.21);
    binnacleHoodGroup.position.set(swCenterLocal.x, swCenterLocal.y + 0.055, swCenterLocal.z + 0.215);
    shiftLedGroup.position.set(swCenterLocal.x, swCenterLocal.y + 0.112, swCenterLocal.z + 0.205);
    cabinLight.position.set(swCenterLocal.x - 0.1, swCenterLocal.y + 0.28, swCenterLocal.z - 0.12);
    shifterBase.position.set(swCenterLocal.x - 0.29, swCenterLocal.y - 0.22, swCenterLocal.z + 0.14);
    doorBolster.position.set(swCenterLocal.x + 0.45, swCenterLocal.y - 0.18, swCenterLocal.z + 0.06);
    dashBacking.position.set(swCenterLocal.x - 0.50, swCenterLocal.y - 0.14, swCenterLocal.z + 0.23);
    clusterShroud.position.set(swCenterLocal.x - 0.08, swCenterLocal.y - 0.12, swCenterLocal.z + 0.22);
    topMirrorGroup.position.set(swCenterLocal.x - 0.30, swCenterLocal.y + 0.285, swCenterLocal.z + 0.10);
    leftSideMirrorGroup.position.set(swCenterLocal.x + 0.62, swCenterLocal.y + 0.018, swCenterLocal.z - 0.048);
    rightSideMirrorGroup.position.set(swCenterLocal.x - 1.26, swCenterLocal.y + 0.018, swCenterLocal.z - 0.048);

    // Real GLB steering wheel already has sculpted motorsport controls; skip floating procedural paddle boxes!
    leftPaddle = null;
    rightPaddle = null;

    // True 9:00 (+X) and 3:00 (-X) rim centerline anchors calibrated for the 0.92-scaled steering wheel (r = 0.154m)!
    leftGripTarget = new THREE.Object3D();
    rightGripTarget = new THREE.Object3D();
    const leftWorld = group.localToWorld(
      new THREE.Vector3(swCenterLocal.x + 0.154, swCenterLocal.y + 0.018, swCenterLocal.z + 0.008),
    );
    const rightWorld = group.localToWorld(
      new THREE.Vector3(swCenterLocal.x - 0.154, swCenterLocal.y + 0.018, swCenterLocal.z + 0.008),
    );
    realSteeringWheel.worldToLocal(leftWorld);
    realSteeringWheel.worldToLocal(rightWorld);
    leftGripTarget.position.copy(leftWorld);
    rightGripTarget.position.copy(rightWorld);
    realSteeringWheel.add(leftGripTarget, rightGripTarget);

    // Helper: attach GT-RS motorsport wheel accents deterministically in cabin space -> wheel local space
    const wheelWorldQuatInv = new THREE.Quaternion();
    realSteeringWheel.getWorldQuaternion(wheelWorldQuatInv).invert();
    const groupWorldQuat = new THREE.Quaternion();
    group.getWorldQuaternion(groupWorldQuat);
    const attachWheelAccent = (mesh, cabinPos, localEuler) => {
      const wPos = group.localToWorld(cabinPos.clone());
      realSteeringWheel.worldToLocal(wPos);
      mesh.position.copy(wPos);
      const targetWorldQ = groupWorldQuat.clone().multiply(new THREE.Quaternion().setFromEuler(localEuler));
      mesh.quaternion.copy(wheelWorldQuatInv).multiply(targetWorldQ);
      realSteeringWheel.add(mesh);
    };

    // Signature GT-RS Racing Yellow 12 o'clock top-center steering marker band (rotates 1:1 with wheel)
    const topCenterBandMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.36,
      metalness: 0.18,
      emissive: new THREE.Color('#854d0e'),
      emissiveIntensity: 0.18,
    });
    const topCenterBand = new THREE.Mesh(new THREE.CylinderGeometry(0.0225, 0.0225, 0.026, 16), topCenterBandMat);
    attachWheelAccent(
      topCenterBand,
      new THREE.Vector3(swCenterLocal.x, swCenterLocal.y + 0.168, swCenterLocal.z + 0.012),
      new THREE.Euler(0, 0, Math.PI / 2),
    );

    // Sculpted LUMAIRAM Motorsport Shield Crest recessed on the steering wheel horn pad
    if (typeof document !== 'undefined') {
      const crestCanvas = document.createElement('canvas');
      crestCanvas.width = 128;
      crestCanvas.height = 128;
      const cctx = crestCanvas.getContext('2d');
      cctx.clearRect(0, 0, 128, 128);
      // Outer metallic silver-gold ring
      cctx.beginPath();
      cctx.ellipse(64, 64, 52, 58, 0, 0, Math.PI * 2);
      cctx.fillStyle = '#0f172a';
      cctx.fill();
      cctx.lineWidth = 6;
      cctx.strokeStyle = '#eab308';
      cctx.stroke();
      // Inner crimson racing quarters + carbon contrast
      cctx.beginPath();
      cctx.ellipse(64, 64, 42, 48, 0, 0, Math.PI * 2);
      cctx.fillStyle = '#111827';
      cctx.fill();
      cctx.fillStyle = '#b91c1c';
      cctx.fillRect(26, 28, 38, 34);
      cctx.fillRect(64, 66, 38, 34);
      // Bold gold 'L' LUMAIRAM monogram
      cctx.fillStyle = '#facc15';
      cctx.font = '900 54px "Segoe UI", Arial, sans-serif';
      cctx.textAlign = 'center';
      cctx.textBaseline = 'middle';
      cctx.fillText('L', 64, 67);
      const crestTex = new THREE.CanvasTexture(crestCanvas);
      crestTex.colorSpace = THREE.SRGBColorSpace;
      const hubCrestMat = new THREE.MeshStandardMaterial({
        map: crestTex,
        emissiveMap: crestTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.22,
        transparent: true,
        roughness: 0.25,
        metalness: 0.55,
        side: THREE.DoubleSide,
      });
      const hubCrest = new THREE.Mesh(new THREE.CircleGeometry(0.031, 24), hubCrestMat);
      attachWheelAccent(
        hubCrest,
        new THREE.Vector3(swCenterLocal.x, swCenterLocal.y - 0.028, swCenterLocal.z - 0.072),
        new THREE.Euler(0.18, Math.PI, 0),
      );
    }

    if (driver && driver.state.root) driver.seat(swCenterLocal);
  }

  if (typeof window !== 'undefined') {
    const loader = createSharedGltfLoader();

    driver = createDriverAvatar({
      group,
      loader,
      url: AVATAR_MODEL_URL,
      onLoaded: () => {
        if (wheelMounted) driver.seat(swCenterLocal);
        avatarLoaded = true;
        checkReady();
      },
    });

    loader.load(
      INTERIOR_MODEL_URL,
      (gltf) => {
        const interiorRoot = gltf.scene;
        interiorRoot.rotation.y = Math.PI;
        interiorRoot.scale.setScalar(0.92);
        interiorRoot.position.set(0, -0.02, 0.04);
        group.add(interiorRoot);
        group.updateMatrixWorld(true);
        const stripRootInv = group.matrixWorld.clone().invert();
        const vA = new THREE.Vector3();
        const vB = new THREE.Vector3();
        const vC = new THREE.Vector3();

        function stripStaticRearviewMirror(mesh) {
          const geo = mesh.geometry;
          const pos = geo?.attributes?.position;
          if (!pos) return;
          mesh.updateMatrixWorld(true);
          const toCabin = new THREE.Matrix4().multiplyMatrices(stripRootInv, mesh.matrixWorld);
          const srcIdx = geo.index ? geo.index.array : null;
          const triCount = srcIdx ? Math.floor(srcIdx.length / 3) : Math.floor(pos.count / 3);
          const kept = [];
          for (let t = 0; t < triCount; t++) {
            const i0 = srcIdx ? srcIdx[t * 3] : t * 3;
            const i1 = srcIdx ? srcIdx[t * 3 + 1] : t * 3 + 1;
            const i2 = srcIdx ? srcIdx[t * 3 + 2] : t * 3 + 2;
            vA.fromBufferAttribute(pos, i0).applyMatrix4(toCabin);
            vB.fromBufferAttribute(pos, i1).applyMatrix4(toCabin);
            vC.fromBufferAttribute(pos, i2).applyMatrix4(toCabin);
            const cx = (vA.x + vB.x + vC.x) / 3;
            const cy = (vA.y + vB.y + vC.y) / 3;
            const cz = (vA.z + vB.z + vC.z) / 3;
            // Remove static grey GLB center rearview mirror housing, bulky low driver sun-visor paddle (blocking upper-left windshield),
            // and any underbody interior floor dipping below the car's rocker panel (y < 0.31m)!
            if (cy < 0.31) {
              continue;
            }
            if (cx > -0.45 && cx < 0.62 && cy > 0.88 && cy < 1.25 && cz > -0.15 && cz < 0.78) {
              continue;
            }
            kept.push(i0, i1, i2);
          }
          if (kept.length !== triCount * 3) {
            const cloned = geo.clone();
            cloned.setIndex(kept);
            mesh.geometry = cloned;
          }
        }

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

          // Keep steering wheel visible in ALL cameras; hide wider interior GLB chassis/trim shell in 3rd-person
          // so ZERO fender/B-pillar/diffuser geometry ever clips outside the Luma701 exterior shell!
          let isWheelPart = /steering/i.test(name);
          let p = obj.parent;
          while (!isWheelPart && p) {
            if (/^steering_wheel$/i.test(p.name || '')) isWheelPart = true;
            p = p.parent;
          }
          if (!isWheelPart) {
            // Unconditionally strip static grey GLB rearview mirror across ALL non-wheel meshes (incl. interior_light!)
            stripStaticRearviewMirror(obj);
            exteriorClipShellMeshes.push(obj);
            obj.visible = false;
          }

          if (/steering_centre/i.test(name) && obj.material) {
            obj.material = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.72 });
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
            m.color.set('#222938');
            if (carbonWeaveTex) m.map = carbonWeaveTex;
            m.roughness = 0.32;
            m.metalness = 0.42;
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
            // Motorsport GT-RS racing-gold contrast stitching & dash trim (replaces washed-out salmon pink)
            const m = obj.material.clone();
            m.color.set('#d9a514');
            if (leatherGrainTex) {
              m.bumpMap = leatherGrainTex;
              m.bumpScale = 0.004;
            }
            m.roughness = 0.56;
            obj.material = m;
          } else if (matName.includes('leather') && obj.material && typeof obj.material.clone === 'function') {
            const m = obj.material.clone();
            m.color.set('#181d26');
            if (leatherGrainTex) {
              m.bumpMap = leatherGrainTex;
              m.bumpScale = 0.0045;
            }
            m.roughness = 0.70;
            obj.material = m;
          } else if (matName.includes('interior_dark') && obj.material && typeof obj.material.clone === 'function') {
            const m = obj.material.clone();
            m.color.set('#1c222e');
            if (leatherGrainTex) {
              m.bumpMap = leatherGrainTex;
              m.bumpScale = 0.003;
            }
            m.roughness = 0.74;
            obj.material = m;
          }
        });

        mountWheelAnchors();
        interiorLoaded = true;
        checkReady();
      },
      undefined,
      () => {
        interiorLoaded = true;
        checkReady();
      },
    );

    // Avatar and interior load independently; whichever finishes last seats the driver.
    driver.load();
  }

  // Crisp HiDPI (1024x384) sculpted rounded-bezel 3-dial GT-RS motorsport instrument cluster renderer
  let lastDrawMs = -1000;
  function drawGauges({
    kmh = 0,
    rpm = 0.15,
    gear = '1',
    boostPct = 0,
    leftBlink = false,
    rightBlink = false,
    headlightLevel = 0,
    modeText = 'SPORT+  4.2 BAR',
    modeColor = '#94a3b8',
    speedUnit = 'kmh',
    lapTimeSec = 0,
  }) {
    const ctx = gaugeCanvas.getContext('2d');
    ctx.save();
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 512, 192);

    // Rounded-corner sculpted GT-RS obsidian-carbon cluster housing
    const pad = 6;
    const rad = 34;
    ctx.beginPath();
    ctx.moveTo(pad + rad, pad);
    ctx.lineTo(512 - pad - rad, pad);
    ctx.quadraticCurveTo(512 - pad, pad, 512 - pad, pad + rad);
    ctx.lineTo(512 - pad, 192 - pad - rad);
    ctx.quadraticCurveTo(512 - pad, 192 - pad, 512 - pad - rad, 192 - pad);
    ctx.lineTo(pad + rad, 192 - pad);
    ctx.quadraticCurveTo(pad, 192 - pad, pad, 192 - pad - rad);
    ctx.lineTo(pad, pad + rad);
    ctx.quadraticCurveTo(pad, pad, pad + rad, pad);
    ctx.closePath();

    const panelGrad = ctx.createLinearGradient(0, 0, 0, 192);
    panelGrad.addColorStop(0, '#0a0f1a');
    panelGrad.addColorStop(0.5, '#060911');
    panelGrad.addColorStop(1, '#03050a');
    ctx.fillStyle = panelGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#334155';
    ctx.stroke();

    const drawDial = (cx, cy, r, ring = '#64748b') => {
      // Deep recessed motorsport dial well with subtle top specular rim
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      const dGrad = ctx.createRadialGradient(cx, cy - r * 0.35, r * 0.08, cx, cy, r);
      dGrad.addColorStop(0, '#141c2c');
      dGrad.addColorStop(0.75, '#080c15');
      dGrad.addColorStop(1, '#03060c');
      ctx.fillStyle = dGrad;
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = ring;
      ctx.stroke();

      // Inner brushed dark bezel hairline
      ctx.beginPath();
      ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(148,163,184,0.28)';
      ctx.stroke();
    };

    // 1. LEFT POD — Twin-Turbo Boost Pressure Gauge (0.0 - 2.2 BAR + segmented arc + live needle)
    drawDial(104, 114, 54, '#64748b');
    const clampedBoost = Math.max(0, Math.min(1, boostPct));
    // Background track arc
    ctx.beginPath();
    ctx.arc(104, 114, 42, Math.PI * 0.75, Math.PI * 2.25, false);
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();
    // Active luminous boost arc (cyan -> gold at peak boost)
    if (clampedBoost > 0.01) {
      ctx.beginPath();
      ctx.arc(104, 114, 42, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * clampedBoost, false);
      ctx.lineWidth = 7;
      ctx.strokeStyle = clampedBoost > 0.78 ? '#facc15' : '#38bdf8';
      ctx.stroke();
    }
    // Minor boost ticks
    for (let b = 0; b <= 10; b++) {
      const a = Math.PI * 0.75 + (b / 10) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(104 + Math.cos(a) * 35, 114 + Math.sin(a) * 35);
      ctx.lineTo(104 + Math.cos(a) * 46, 114 + Math.sin(a) * 46);
      ctx.lineWidth = b % 2 === 0 ? 1.8 : 1;
      ctx.strokeStyle = b >= 8 ? '#facc15' : 'rgba(203,213,225,0.65)';
      ctx.stroke();
    }
    const barVal = (clampedBoost * 2.2).toFixed(1);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 18px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(barVal, 104, 116);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 9px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('BAR TURBO', 104, 130);
    const chronoText = formatClusterLapTime(lapTimeSec);
    ctx.fillStyle = lapTimeSec > 0 ? '#cbd5e1' : '#64748b';
    ctx.font = '700 8px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(chronoText, 104, 146);

    // 2. CENTER POD — Signature Motorsport Tachometer (0..8 x1000 RPM, numbered, glowing redline & tapered needle)
    drawDial(256, 112, 68, '#cbd5e1');
    // Glowing crimson redline band (7.0k - 8.5k RPM)
    ctx.beginPath();
    ctx.arc(256, 112, 57, Math.PI * 0.75 + (7 / 8) * Math.PI * 1.5, Math.PI * 2.25, false);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#dc2626';
    ctx.stroke();

    // 40 fine minor ticks + 9 major numbered ticks (0..8)
    for (let t = 0; t <= 40; t++) {
      const a = Math.PI * 0.75 + (t / 40) * Math.PI * 1.5;
      const isMajor = t % 5 === 0;
      const rIn = isMajor ? 49 : 54;
      const rOut = 61;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * rIn, 112 + Math.sin(a) * rIn);
      ctx.lineTo(256 + Math.cos(a) * rOut, 112 + Math.sin(a) * rOut);
      ctx.lineWidth = isMajor ? (t >= 35 ? 3 : 2.2) : 1;
      ctx.strokeStyle = t >= 35 ? '#ef4444' : isMajor ? '#f8fafc' : 'rgba(148,163,184,0.6)';
      ctx.stroke();

      if (isMajor) {
        const num = t / 5;
        const nr = 39;
        ctx.fillStyle = num >= 7 ? '#ef4444' : '#e2e8f0';
        ctx.font = '800 10px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(num), 256 + Math.cos(a) * nr, 112 + Math.sin(a) * nr);
      }
    }
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 7.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('LUMA701 GT-RS', 256, 94);

    // Tapered luminous crimson motorsport needle
    const clampedRpm = Math.max(0, Math.min(1, rpm));
    const needleAngle = Math.PI * 0.75 + clampedRpm * Math.PI * 1.5;
    ctx.save();
    ctx.translate(256, 112);
    ctx.rotate(needleAngle);
    ctx.beginPath();
    ctx.moveTo(-12, -2.5);
    ctx.lineTo(54, -0.7);
    ctx.lineTo(54, 0.7);
    ctx.lineTo(-12, 2.5);
    ctx.closePath();
    ctx.fillStyle = '#ef4444';
    ctx.fill();
    ctx.restore();

    // Brushed metallic center needle cap
    ctx.beginPath();
    ctx.arc(256, 112, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#cbd5e1';
    ctx.stroke();

    // Recessed digital gear readout box
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(241, 132, 30, 27);
    ctx.strokeStyle = clampedRpm > 0.88 ? '#ef4444' : '#eab308';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(241, 132, 30, 27);
    ctx.fillStyle = gear === 'R' ? '#ffffff' : clampedRpm > 0.88 ? '#ef4444' : '#facc15';
    ctx.font = '900 22px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(String(gear), 256, 153);

    // 3. RIGHT POD — Digital GT-RS Speedometer + Circular Speed Arc + Tire/Track Telemetry
    drawDial(408, 114, 54, '#64748b');
    const spdPct = Math.max(0, Math.min(1, kmh / 320));
    ctx.beginPath();
    ctx.arc(408, 114, 44, Math.PI * 0.75, Math.PI * 2.25, false);
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();
    if (spdPct > 0.005) {
      ctx.beginPath();
      ctx.arc(408, 114, 44, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * spdPct, false);
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = spdPct > 0.75 ? '#facc15' : '#e2e8f0';
      ctx.stroke();
    }
    const clusterSpd = formatClusterSpeedDisplay(kmh, speedUnit);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 30px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(String(clusterSpd.value), 408, 118);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(clusterSpd.unitLabel, 408, 133);
    ctx.fillStyle = modeColor;
    ctx.font = '800 8.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(modeText, 408, 148);

    // Turn arrows & headlight indicator cleanly inset inside the rounded top bezel (zero clipping!)
    ctx.font = '900 20px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = leftBlink ? '#22c55e' : '#1e293b';
    ctx.fillText('◀', 162, 34);
    ctx.fillStyle = rightBlink ? '#22c55e' : '#1e293b';
    ctx.fillText('▶', 350, 34);

    ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = headlightLevel >= 2 ? '#60a5fa' : headlightLevel === 1 ? '#22d3ee' : '#64748b';
    ctx.fillText(headlightLevel >= 2 ? 'ALTO' : headlightLevel === 1 ? 'FAROL' : 'DRL', 256, 32);

    ctx.restore();
    gaugeTex.needsUpdate = true;
  }

  drawGauges({});

  let wiperPhase = 0;
  let cockpitClock = 0;
  let smoothWheelTurn = 0;
  let prevGearStr = null;
  let shiftTimer = 0;
  let shiftDir = 1;
  let lastMirrorMs = -1000;
  const SHIFT_DURATION = 0.56;

  function parseGearNum(g) {
    if (String(g) === 'R') return 0;
    const n = Number(g);
    return Number.isFinite(n) ? n : 1;
  }

  function setCockpitActive(isCockpit) {
    const active = Boolean(isCockpit);
    group.visible = true;
    for (let i = 0; i < exteriorClipShellMeshes.length; i++) {
      exteriorClipShellMeshes[i].visible = active;
    }
    bucketSeatsGroup.visible = !active;
    cabinTubGroup.visible = !active;
    doorBolster.visible = active;
    dashBacking.visible = active;
    clusterShroud.visible = active;
    binnacleHoodGroup.visible = active;
    topMirrorGroup.visible = active;
    // Exterior side mirrors render live reflection directly on the real GLB mirror glass meshes!
    leftSideMirrorGroup.visible = false;
    rightSideMirrorGroup.visible = false;
    shiftLedGroup.visible = active;
    gaugeScreen.visible = active;
    cabinLight.intensity = active ? 1.65 : 0.75;
    if (driver) {
      driver.setHeadVisible?.(!active);
    }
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
    renderer = null,
    scene = null,
    carState = null,
    speedUnit = 'kmh',
    lapTimeSec = 0,
    dt = 1 / 60,
  }) {
    const active = Boolean(isCockpit);
    setCockpitActive(active);
    if (!active) {
      prevGearStr = String(gear);
      shiftTimer = 0;
    }

    const gearStr = String(gear);
    if (active && prevGearStr !== null && gearStr !== prevGearStr) {
      shiftDir = parseGearNum(gearStr) >= parseGearNum(prevGearStr) ? 1 : -1;
      shiftTimer = SHIFT_DURATION;
    }
    prevGearStr = gearStr;
    if (shiftTimer > 0) {
      shiftTimer = Math.max(0, shiftTimer - dt);
    }
    const { handBlend: shiftBlend, leverPitch } = computeGearShiftBlend(shiftTimer, SHIFT_DURATION, shiftDir);
    if (shifterPivot) {
      shifterPivot.rotation.x = leverPitch;
      shifterPivot.updateMatrixWorld(true);
    }

    cockpitClock += dt;
    // Left steer (+steerAngle) turns the wheel counter-clockwise; authentic GT3 ±58° (±1.01 rad) quick-ratio rack
    // so hands & sleeves NEVER cross over 11h/1h or clip the steering wheel rim/hub!
    const targetWheelTurn = Math.max(-1.01, Math.min(1.01, steerAngle * 1.85));
    smoothWheelTurn += (targetWheelTurn - smoothWheelTurn) * (1 - Math.exp(-13.5 * dt));
    if (realSteeringWheel) {
      realSteeringWheel.rotation.y = realSteeringBaseRotY - smoothWheelTurn;
      realSteeringWheel.updateMatrixWorld(true);
    }
    if (leftPaddle && rightPaddle) {
      const paddleFlick = shiftTimer > 0.22 ? Math.sin(((shiftTimer - 0.22) / 0.24) * Math.PI) * 0.22 : 0;
      rightPaddle.rotation.z = shiftDir >= 0 ? paddleFlick : 0;
      leftPaddle.rotation.z = shiftDir < 0 ? -paddleFlick : 0;
    }
    if (driver && driver.state.ready && realSteeringWheel) {
      driver.update(leftGripTarget, rightGripTarget, realSteeringWheel, {
        shiftBlend,
        shifterTarget: shifterGripTarget,
      });
    }

    // Skip expensive 1st-person gauge redraws, shift LEDs, wipers & rearview mirror render pass when in 3rd-person!
    if (!active) return;

    // Drive 9-LED Sequential F1/GT3 RPM Shift-Light Strip + wheel red lights
    const ledState = computeShiftLightState(rpm, cockpitClock);
    for (let i = 0; i < shiftLedMats.length; i++) {
      const lit = i < ledState.litCount;
      shiftLedMats[i].emissiveIntensity = lit ? (ledState.redline ? 5.2 : 3.2) : 0.04;
    }
    if (realShiftLightMat) {
      realShiftLightMat.emissiveIntensity = rpm > 0.72 ? 1.8 + (rpm - 0.72) * 8.0 : 0.15;
    }

    if (realWipersMesh) {
      if (isRaining) {
        const rainLevel = carState?.roadWetness ?? 1;
        const spdRatio = Math.min(1.25, Math.abs(kmh) / 220);
        wiperPhase += dt * computeWiperSweepRate({ rainIntensity: rainLevel, speedRatio: spdRatio });
        realWipersMesh.rotation.z = realWipersBaseRot + Math.sin(wiperPhase) * 0.085;
      } else {
        realWipersMesh.rotation.z = realWipersBaseRot;
      }
    }

    const nowMs = typeof performance !== 'undefined' ? performance.now() : lastDrawMs + 50;
    if (nowMs - lastDrawMs >= 48) {
      lastDrawMs = nowMs;
      const badge = computeClusterModeBadge(carState);
      drawGauges({
        kmh,
        rpm,
        gear,
        boostPct,
        leftBlink: Boolean(lightSnap && lightSnap.leftBlink),
        rightBlink: Boolean(lightSnap && lightSnap.rightBlink),
        headlightLevel: lightSnap ? lightSnap.headlightLevel : 0,
        modeText: badge.text,
        modeColor: badge.color,
        speedUnit,
        lapTimeSec,
      });
    }

    // Real-Time Rearview Mirror Pass (~25 Hz, 256x96 -> shows live track, sky & rivals behind in BOTH mirrors!)
    if (renderer && scene && carState && nowMs - lastMirrorMs >= 40) {
      lastMirrorMs = nowMs;
      const yaw = (carState.heading || 0) + (carState.driftAngle || 0);
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      // Position rear camera cleanly behind rear spoiler so car roof/cabin never blocks the view
      mirrorCam.position.set(
        carState.x - fx * 3.85,
        carState.y + 2.08 + (carState.suspensionOffset || 0) * 1.7,
        carState.z - fz * 3.85,
      );
      mirrorCam.lookAt(
        carState.x - fx * 38,
        carState.y + 1.55,
        carState.z - fz * 38,
      );
      const prevTarget = renderer.getRenderTarget();
      const prevShadowAuto = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(mirrorRT);
      renderer.render(scene, mirrorCam);
      renderer.setRenderTarget(prevTarget);
      renderer.shadowMap.autoUpdate = prevShadowAuto;
    }
  }

  return { group, update, setCockpitActive, readyPromise, mirrorTexture: mirrorRT.texture };
}
