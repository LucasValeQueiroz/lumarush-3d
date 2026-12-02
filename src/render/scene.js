import * as THREE from 'three';

/**
 * Sets up the Pixar-inspired sunny daylight Three.js scene, renderer,
 * warm 3-point lighting, fluffy clouds, and rolling green valley ground.
 */
export function createGameScene(canvas, track) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#6ec6ff');
  scene.fog = new THREE.Fog('#9bd8ff', 140, 420);

  const camera = new THREE.PerspectiveCamera(
    64,
    window.innerWidth / window.innerHeight,
    0.2,
    600,
  );

  // Warm Pixar-style lighting: sky/grass bounce + warm golden sunlight
  const hemiLight = new THREE.HemisphereLight('#c4ecff', '#4ea832', 0.95);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#fff5d6', 2.0);
  sunLight.position.set(60, 95, 45);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 260;
  const d = 75;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Soft green valley ground plane
  const groundGeo = new THREE.PlaneGeometry(900, 900);
  const groundMat = new THREE.MeshStandardMaterial({
    color: '#5ec248',
    roughness: 0.92,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.35;
  ground.receiveShadow = true;
  scene.add(ground);

  // Add stylized Pixar trees around the track (keeping safe clearance from asphalt)
  addValleyTrees(scene, track);
  // Add fluffy white clouds floating above the valley
  addFluffyClouds(scene);

  function updateSunFollow(x, z) {
    sunLight.position.set(x + 48, 85, z + 38);
    sunLight.target.position.set(x, 0, z);
    sunLight.target.updateMatrixWorld();
  }

  function handleResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', handleResize);

  return {
    renderer,
    scene,
    camera,
    updateSunFollow,
    dispose: () => window.removeEventListener('resize', handleResize),
  };
}

function addValleyTrees(scene, track) {
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.9 });
  const leafPalette = ['#2eb85c', '#34d399', '#22c55e', '#4ade80'];
  const leafMats = leafPalette.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 }),
  );

  const trunkGeo = new THREE.CylinderGeometry(0.45, 0.65, 3.2, 8);
  const crownGeo = new THREE.SphereGeometry(2.3, 12, 10);

  const step = 9;
  for (let i = 0; i < track.samples.length; i += step) {
    const s = track.samples[i];
    for (const side of [-1, 1]) {
      const dist = track.halfWidth + 7 + ((i * 7 + (side > 0 ? 5 : 2)) % 14);
      const tx = s.x + s.rx * side * dist;
      const tz = s.z + s.rz * side * dist;

      // Skip if too close to any other track segment
      let tooClose = false;
      for (let k = 0; k < track.samples.length; k += 4) {
        const o = track.samples[k];
        const dx = tx - o.x;
        const dz = tz - o.z;
        if (dx * dx + dz * dz < (track.halfWidth + 4.5) ** 2) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const tree = new THREE.Group();
      const scale = 0.85 + ((i * 13) % 5) * 0.14;
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.6;
      trunk.castShadow = true;
      tree.add(trunk);

      const leafMat = leafMats[(i + (side > 0 ? 1 : 0)) % leafMats.length];
      const crown1 = new THREE.Mesh(crownGeo, leafMat);
      crown1.position.y = 4.2;
      crown1.castShadow = true;
      tree.add(crown1);

      const crown2 = new THREE.Mesh(crownGeo, leafMat);
      crown2.scale.setScalar(0.7);
      crown2.position.set(0.9, 5.1, 0.4);
      crown2.castShadow = true;
      tree.add(crown2);

      tree.position.set(tx, Math.max(-0.2, s.y - 0.35), tz);
      tree.scale.setScalar(scale);
      scene.add(tree);
    }
  }
}

function addFluffyClouds(scene) {
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#e0f2fe',
    emissiveIntensity: 0.38,
    roughness: 0.95,
    metalness: 0.0,
  });
  const puffGeo = new THREE.SphereGeometry(5.5, 12, 10);

  const cloudPositions = [
    [-40, 48, 40],
    [70, 56, 150],
    [180, 52, 60],
    [150, 60, -90],
    [20, 50, -140],
    [-80, 54, -50],
    [85, 62, 10],
  ];

  for (const [cx, cy, cz] of cloudPositions) {
    const cloud = new THREE.Group();
    const offsets = [
      [0, 0, 0, 1.1],
      [5.5, -0.8, 0.8, 0.85],
      [-5.2, -0.6, -0.6, 0.9],
      [2.2, 2.0, -1.0, 0.78],
    ];
    for (const [ox, oy, oz, sc] of offsets) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      puff.position.set(ox, oy, oz);
      puff.scale.set(sc * 1.2, sc * 0.8, sc);
      cloud.add(puff);
    }
    cloud.position.set(cx, cy, cz);
    scene.add(cloud);
  }
}
