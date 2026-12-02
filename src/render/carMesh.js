import * as THREE from 'three';

/**
 * Builds a charismatic Pixar-inspired stylized sports car with expressive
 * windshield eyes, glossy rounded bodywork, golden racing stripe, rear wing,
 * dual exhausts, reactive brake lights, and rotating/steering wheels.
 */
export function createCarMesh(options = {}) {
  const primaryColor = options.primaryColor ?? '#2563eb';
  const accentColor = options.accentColor ?? '#fbbf24';

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Forza-inspired clearcoat metallic paint (shines with PMREM envMap on Medium/High/Ultra)
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: primaryColor,
    roughness: 0.28,
    metalness: 0.45,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: accentColor,
    roughness: 0.25,
    metalness: 0.35,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
  });

  // Soft baked contact AO shadow under the car (keeps cars grounded even in Potato mode!)
  const aoTex = createContactShadowTexture();
  const aoPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.0, 5.1),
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

  const darkMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.7,
  });

  // Main lower chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.62, 4.1), paintMat);
  chassis.position.set(0, 0.62, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // Rounded front hood slope
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.36, 1.35), paintMat);
  hood.position.set(0, 0.92, 1.05);
  hood.rotation.x = 0.14;
  hood.castShadow = true;
  bodyGroup.add(hood);

  // Golden racing stripe along hood & roof
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 4.02), accentMat);
  stripe.position.set(0, 0.94, 0.02);
  bodyGroup.add(stripe);

  // Cabin / Roof
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.62, 1.75), paintMat);
  cabin.position.set(0, 1.24, -0.22);
  cabin.castShadow = true;
  bodyGroup.add(cabin);

  const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 1.76), accentMat);
  roofStripe.position.set(0, 1.56, -0.22);
  bodyGroup.add(roofStripe);

  // Pixar-style expressive windshield with friendly eyes!
  const eyesTex = createWindshieldEyesTexture();
  const windshieldMat = new THREE.MeshStandardMaterial({
    map: eyesTex,
    roughness: 0.15,
    metalness: 0.1,
  });
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.56), windshieldMat);
  windshield.position.set(0, 1.24, 0.67);
  windshield.rotation.x = -0.25;
  bodyGroup.add(windshield);

  // Rear window
  const rearWindowMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.15,
    metalness: 0.4,
  });
  const rearWindow = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.46), rearWindowMat);
  rearWindow.position.set(0, 1.24, -1.11);
  rearWindow.rotation.y = Math.PI;
  rearWindow.rotation.x = -0.2;
  bodyGroup.add(rearWindow);

  // Sporty rear spoiler
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 0.46), accentMat);
  wing.position.set(0, 1.38, -1.85);
  wing.castShadow = true;
  bodyGroup.add(wing);

  const strutGeo = new THREE.BoxGeometry(0.12, 0.45, 0.2);
  const leftStrut = new THREE.Mesh(strutGeo, darkMat);
  leftStrut.position.set(-0.65, 1.12, -1.8);
  const rightStrut = new THREE.Mesh(strutGeo, darkMat);
  rightStrut.position.set(0.65, 1.12, -1.8);
  bodyGroup.add(leftStrut, rightStrut);

  // Bright headlights
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#fef9c3',
    emissive: '#fef08a',
    emissiveIntensity: 0.85,
  });
  const lampGeo = new THREE.BoxGeometry(0.42, 0.2, 0.1);
  const hlLeft = new THREE.Mesh(lampGeo, headlightMat);
  hlLeft.position.set(-0.68, 0.72, 2.06);
  const hlRight = new THREE.Mesh(lampGeo, headlightMat);
  hlRight.position.set(0.68, 0.72, 2.06);
  bodyGroup.add(hlLeft, hlRight);

  // Reactive tail/brake lights
  const tailMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#dc2626',
    emissiveIntensity: 0.5,
  });
  const tlLeft = new THREE.Mesh(lampGeo, tailMat);
  tlLeft.position.set(-0.68, 0.72, -2.06);
  const tlRight = new THREE.Mesh(lampGeo, tailMat);
  tlRight.position.set(0.68, 0.72, -2.06);
  bodyGroup.add(tlLeft, tlRight);

  // Dual exhaust pipes
  const exhaustGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.35, 10);
  const exhaustMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    metalness: 0.8,
    roughness: 0.25,
  });
  for (const ex of [-0.42, 0.42]) {
    const pipe = new THREE.Mesh(exhaustGeo, exhaustMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, 0.4, -2.12);
    bodyGroup.add(pipe);
  }

  // Four wheels (front two sit inside steering pivots)
  const tireGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.36, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });

  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.38, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: 0.55,
    roughness: 0.3,
  });

  const wheelSpins = [];
  const frontPivots = [];
  const wheelCoords = [
    { x: -1.06, y: 0.45, z: 1.25, front: true },
    { x: 1.06, y: 0.45, z: 1.25, front: true },
    { x: -1.06, y: 0.45, z: -1.25, front: false },
    { x: 1.06, y: 0.45, z: -1.25, front: false },
  ];

  for (const wc of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, wc.y, wc.z);

    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    spinGroup.add(tire, rim);

    pivot.add(spinGroup);
    root.add(pivot);

    wheelSpins.push(spinGroup);
    if (wc.front) frontPivots.push(pivot);
  }

  function syncFromState(carState) {
    root.position.set(carState.x, carState.y, carState.z);
    // Add visual drift slip angle for expressive Asphalt/Pixar powerslides
    root.rotation.y = carState.heading + (carState.driftAngle || 0);

    bodyGroup.rotation.z = carState.chassisRoll;
    bodyGroup.rotation.x = carState.chassisPitch;

    for (const p of frontPivots) {
      p.rotation.y = carState.steerAngle;
    }
    for (const w of wheelSpins) {
      w.rotation.x = carState.wheelSpin;
    }

    tailMat.emissiveIntensity = carState.braking ? 2.4 : carState.boostActive ? 1.8 : 0.45;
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

  // Light icy-blue windshield base
  const grad = ctx.createLinearGradient(0, 0, 0, 192);
  grad.addColorStop(0, '#e0f2fe');
  grad.addColorStop(1, '#bae6fd');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 192);

  // Subtle eyelid top shadow
  ctx.fillStyle = 'rgba(37, 99, 235, 0.22)';
  ctx.fillRect(0, 0, 512, 26);

  // Two big joyful Pixar eyes
  for (const ex of [165, 347]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, 102, 56, 62, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iris
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.arc(ex, 106, 28, 0, Math.PI * 2);
    ctx.fill();

    // Pupil
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(ex, 106, 15, 0, Math.PI * 2);
    ctx.fill();

    // Specular sparkle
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
