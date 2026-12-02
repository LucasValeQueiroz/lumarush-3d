import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Sky } from 'three/addons/objects/Sky.js';
import {
  addAlpineRangeAndHills,
  addPixarVegetation,
  addValleyLandmarks,
} from './worldArt.js';
import { createGrassField } from './grassField.js';

/**
 * Sets up the Pixar-inspired sunny daylight Three.js scene:
 * - Gradient skydome + glowing stylized sun + drifting fluffy clouds + hot-air balloons
 * - Textured meadow ground + distant rolling hills & stylized mountains
 * - Lush 3-tier Pixar vegetation (broadleaf trees, layered pines, flowering bushes, rocks)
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
  renderer.toneMappingExposure = 1.14;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#66c2ff');
  scene.fog = new THREE.FogExp2('#b8e6ff', 0.00175);

  const camera = new THREE.PerspectiveCamera(
    64,
    window.innerWidth / window.innerHeight,
    0.2,
    820,
  );
  const cameraP2 = new THREE.PerspectiveCamera(
    64,
    (window.innerWidth * 0.5) / window.innerHeight,
    0.2,
    820,
  );

  // Warm Pixar 3-point sunlight + subtle rim fill light
  const hemiLight = new THREE.HemisphereLight('#d6f1ff', '#5cb83c', 1.05);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight('#bae6fd', 0.45);
  rimLight.position.set(-80, 45, -70);
  scene.add(rimLight);

  const sunLight = new THREE.DirectionalLight('#fff4d2', 2.05);
  sunLight.position.set(70, 105, 55);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 280;
  const d = 80;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // 1. Dual Sky System: lightweight gradient skydome (Potato/Low) + physical Rayleigh/Mie Sky (Medium/High/Ultra Forza)
  const skyDome = createSkyDome();
  scene.add(skyDome);

  const physicalSky = new Sky();
  physicalSky.scale.setScalar(1800);
  const skyUniforms = physicalSky.material.uniforms;
  skyUniforms.turbidity.value = 2.2;
  skyUniforms.rayleigh.value = 2.4;
  skyUniforms.mieCoefficient.value = 0.002;
  skyUniforms.mieDirectionalG.value = 0.76;
  const sunDir = new THREE.Vector3();
  const phi = THREE.MathUtils.degToRad(90 - 15);
  const theta = THREE.MathUtils.degToRad(138);
  sunDir.setFromSphericalCoords(1, phi, theta);
  skyUniforms.sunPosition.value.copy(sunDir);
  physicalSky.visible = false;
  scene.add(physicalSky);

  const sunGroup = createStylizedSun();
  sunGroup.position.set(220, 185, 240);
  scene.add(sunGroup);

  // 2. Textured meadow valley ground
  const meadowTex = createMeadowTexture();
  meadowTex.repeat.set(75, 75);
  const groundGeo = new THREE.PlaneGeometry(1600, 1600);
  const groundMat = new THREE.MeshStandardMaterial({
    map: meadowTex,
    roughness: 0.92,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.35;
  ground.receiveShadow = true;
  scene.add(ground);

  // 3. Sculpted alpine mountain range & rolling hills guaranteed clear of the track
  addAlpineRangeAndHills(scene, track);

  // 4. Layered Pixar forest (oaks, pines, Ipê/Sakura blossoms) & roadside flowering bushes
  const detailFoliageGroup = new THREE.Group();
  scene.add(detailFoliageGroup);
  addPixarVegetation(scene, detailFoliageGroup, track);

  // 5. Landmarks (reflective turquoise lake, LUMAIRAM grandstands, spinning windmill, birds)
  const landmarks = addValleyLandmarks(scene, detailFoliageGroup, track);

  // 5b. Scalable wind-animated 3D grass field (0 in Potato/Low -> 3,500 GTX 1050 Ti -> 14,000 ULTRA RTX)
  const grassField = createGrassField(scene, track);

  // 6. Animated drifting clouds & festive hot-air balloons
  const clouds = addFluffyClouds(scene);
  const balloons = addHotAirBalloons(detailFoliageGroup);

  // 6. High-contrast Forza/GT automotive PMREM reflection environment
  //    (dark asphalt lower bounce + warm golden horizon band + crisp sky highlight ribbons)
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(createAutomotiveEnvDome());
  // Crisp overhead sun/cloud specular strips that sculpt metallic car fenders
  const stripMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const warmStripMat = new THREE.MeshBasicMaterial({ color: '#ffecd1' });
  const topStrip1 = new THREE.Mesh(new THREE.PlaneGeometry(260, 42), stripMat);
  topStrip1.position.set(0, 175, 90);
  topStrip1.rotation.x = Math.PI / 2.2;
  const topStrip2 = new THREE.Mesh(new THREE.PlaneGeometry(220, 34), warmStripMat);
  topStrip2.position.set(-140, 110, -80);
  topStrip2.lookAt(0, 0, 0);
  const envSun = new THREE.Mesh(
    new THREE.SphereGeometry(42, 14, 14),
    new THREE.MeshBasicMaterial({ color: '#fff7d6' }),
  );
  envSun.position.set(160, 115, 170);
  envScene.add(topStrip1, topStrip2, envSun);
  const envRT = pmremGenerator.fromScene(envScene, 0.025);
  pmremGenerator.dispose();

  // 7. Post-processing composer (active in ULTRA FORZA mode)
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.26,
    0.45,
    1.05,
  );
  composer.addPass(renderPass);
  composer.addPass(bloomPass);

  let bloomEnabled = false;
  let elapsed = 0;

  function updateWorld(dt, carX, carZ) {
    elapsed += dt;

    // Keep skydome centered on player so horizon never clips
    skyDome.position.set(carX, 0, carZ);
    physicalSky.position.set(carX, 0, carZ);
    grassField.update(dt);

    // Follow player with directional shadow camera
    sunLight.position.set(carX + 52, 88, carZ + 42);
    sunLight.target.position.set(carX, 0, carZ);
    sunLight.target.updateMatrixWorld();

    // Gentle cloud drift
    for (const c of clouds) {
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > 320) c.mesh.position.x = -260;
    }

    // Gentle hot-air balloon bobbing
    for (const b of balloons) {
      b.mesh.position.y = b.baseY + Math.sin(elapsed * b.freq + b.phase) * 2.6;
      b.mesh.rotation.y += dt * 0.12;
    }

    // Spinning windmill blades & soaring valley birds
    if (landmarks.windmillBlades) {
      landmarks.windmillBlades.rotation.z -= dt * 0.85;
    }
    for (const bird of landmarks.birds) {
      const a = elapsed * bird.speed + bird.phase;
      bird.mesh.position.set(
        95 + Math.cos(a) * bird.radius,
        bird.height + Math.sin(elapsed * 1.4 + bird.phase) * 1.8,
        25 + Math.sin(a) * bird.radius,
      );
      bird.mesh.rotation.y = -a;
      const flap = Math.sin(elapsed * 7.5 + bird.phase) * 0.42;
      bird.lw.rotation.z = 0.2 + flap;
      bird.rw.rotation.z = -0.2 - flap;
    }
  }

  let currentPixelRatioCap = 2.0;

  function applyGraphicsPreset(preset, trackMesh = null) {
    currentPixelRatioCap = preset.pixelRatioCap ?? 1.25;
    const pr = Math.min(window.devicePixelRatio || 1, currentPixelRatioCap);
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight);

    renderer.shadowMap.enabled = Boolean(preset.shadows);
    sunLight.castShadow = Boolean(preset.shadows);
    if (preset.shadowMapSize && sunLight.shadow.mapSize.width !== preset.shadowMapSize) {
      sunLight.shadow.mapSize.width = preset.shadowMapSize;
      sunLight.shadow.mapSize.height = preset.shadowMapSize;
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
    }
    renderer.shadowMap.needsUpdate = true;

    // Reflections (PMREM), physical Rayleigh Sky, 3D grass density & detail foliage toggle
    scene.environment = preset.envMap ? envRT.texture : null;
    physicalSky.visible = Boolean(preset.physicalSky);
    skyDome.visible = !preset.physicalSky;
    sunGroup.visible = !preset.physicalSky;
    renderer.toneMappingExposure = preset.physicalSky ? 0.78 : 1.14;
    sunLight.intensity = preset.physicalSky ? 2.55 : 2.05;
    detailFoliageGroup.visible = preset.foliageDetail !== false;
    grassField.setGrassCount(preset.grassCount ?? 0);

    // Anisotropic filtering & Forza PBR asphalt normal/roughness maps
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const targetAniso = Math.min(maxAniso, preset.anisotropy ?? 4);
    meadowTex.anisotropy = targetAniso;
    meadowTex.needsUpdate = true;
    if (trackMesh && typeof trackMesh.userData.setAnisotropy === 'function') {
      trackMesh.userData.setAnisotropy(targetAniso);
    }
    if (trackMesh && typeof trackMesh.userData.setPbrEnabled === 'function') {
      trackMesh.userData.setPbrEnabled(Boolean(preset.pbrRoad));
    }

    // Ultra Forza Bloom post-processing
    bloomEnabled = Boolean(preset.bloom);
    bloomPass.strength = preset.bloomStrength ?? 0.42;
    composer.setPixelRatio(pr);
    composer.setSize(window.innerWidth, window.innerHeight);
  }

  function renderFrame(splitScreen = false) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (splitScreen) {
      const halfW = Math.floor(w / 2);
      const splitAspect = Math.max(0.4, halfW / Math.max(1, h));
      if (Math.abs(camera.aspect - splitAspect) > 0.01) {
        camera.aspect = splitAspect;
        camera.updateProjectionMatrix();
      }
      if (Math.abs(cameraP2.aspect - splitAspect) > 0.01) {
        cameraP2.aspect = splitAspect;
        cameraP2.updateProjectionMatrix();
      }

      renderer.setScissorTest(true);
      // Left viewport: Player 1
      renderer.setViewport(0, 0, halfW, h);
      renderer.setScissor(0, 0, halfW, h);
      renderer.render(scene, camera);

      // Right viewport: Player 2
      renderer.setViewport(halfW, 0, w - halfW, h);
      renderer.setScissor(halfW, 0, w - halfW, h);
      renderer.render(scene, cameraP2);

      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, w, h);
      return;
    }

    const fullAspect = w / Math.max(1, h);
    if (Math.abs(camera.aspect - fullAspect) > 0.01) {
      camera.aspect = fullAspect;
      camera.updateProjectionMatrix();
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, w, h);

    if (bloomEnabled) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  function handleResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    cameraP2.aspect = (window.innerWidth * 0.5) / window.innerHeight;
    cameraP2.updateProjectionMatrix();
    const pr = Math.min(window.devicePixelRatio || 1, currentPixelRatioCap);
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setPixelRatio(pr);
    composer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', handleResize);

  return {
    renderer,
    scene,
    camera,
    cameraP2,
    updateWorld,
    applyGraphicsPreset,
    renderFrame,
    dispose: () => window.removeEventListener('resize', handleResize),
  };
}

function createAutomotiveEnvDome() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  // Crisp sky zenith -> bright upper reflection band -> warm golden-hour horizon -> dark asphalt ground bounce
  grad.addColorStop(0.0, '#1e40af');
  grad.addColorStop(0.24, '#60a5fa');
  grad.addColorStop(0.42, '#e0f2fe');
  grad.addColorStop(0.49, '#fff1d6'); // Warm golden horizon line (gives Forza liquid-silver sheen!)
  grad.addColorStop(0.515, '#1e2430'); // Sharp horizon contrast transition!
  grad.addColorStop(0.68, '#11151d'); // Deep asphalt reflection on lower doors/bumpers
  grad.addColorStop(1.0, '#090b10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.SphereGeometry(500, 24, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide }),
  );
}

function createSkyDome() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#1d7cf2');   // Deep Pixar zenith blue
  grad.addColorStop(0.32, '#4fb8ff');  // Bright daylight sky
  grad.addColorStop(0.47, '#a8e3ff');  // Soft horizon cyan
  grad.addColorStop(0.52, '#fff1cc');  // Warm golden Pixar horizon glow
  grad.addColorStop(0.58, '#8ed973');  // Ground-side blend
  grad.addColorStop(1.0, '#5ec248');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const geo = new THREE.SphereGeometry(520, 24, 18);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  return new THREE.Mesh(geo, mat);
}

function createStylizedSun() {
  const group = new THREE.Group();

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(18, 16, 16),
    new THREE.MeshBasicMaterial({ color: '#fff9db', fog: false }),
  );
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(28, 16, 16),
    new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.28,
      fog: false,
    }),
  );
  group.add(core, halo);
  return group;
}

function createMeadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const baseGrad = ctx.createLinearGradient(0, 0, 256, 256);
  baseGrad.addColorStop(0, '#58c444');
  baseGrad.addColorStop(0.5, '#62cc4c');
  baseGrad.addColorStop(1, '#52ba3e');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle organic grass blades & soft light variation (no repetitive polka dots)
  for (let i = 0; i < 420; i++) {
    const x = (i * 73 + 17) % 256;
    const y = (i * 137 + 29) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(163, 245, 120, 0.14)' : 'rgba(28, 130, 52, 0.12)';
    ctx.fillRect(x, y, 2, 7 + (i % 6));
  }

  // Tiny wildflower flecks
  const flowerColors = ['#fef08a', '#ffffff', '#fda4af'];
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = flowerColors[i % flowerColors.length];
    ctx.fillRect((i * 89 + 11) % 256, (i * 53 + 19) % 256, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addRollingHills(scene, track) {
  const hillGeo = new THREE.SphereGeometry(1, 28, 18);
  const nearHillMat = new THREE.MeshStandardMaterial({ color: '#4db844', roughness: 0.9 });
  const midHillMat = new THREE.MeshStandardMaterial({ color: '#3ea457', roughness: 0.92 });
  const mountainMat = new THREE.MeshStandardMaterial({ color: '#6b9ac4', roughness: 0.9 });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.78 });

  const center = { x: 112, z: 18 };

  // Soft green rolling hills ringing the valley — mathematically guaranteed NEVER to touch the track!
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const rx = 56 + (i % 4) * 14;
    const ry = 22 + (i % 5) * 7;
    const rz = 52 + ((i + 2) % 4) * 14;
    const maxFootprint = Math.max(rx, rz);

    let dist = 285 + (i % 3) * 35;
    let hx = center.x + Math.cos(angle) * dist;
    let hz = center.z + Math.sin(angle) * dist;

    // Push outward until completely clear of every track sample + generous margin
    const requiredClearance = track.halfWidth + maxFootprint + 24;
    while (isNearTrack(track, hx, hz, requiredClearance) && dist < 560) {
      dist += 28;
      hx = center.x + Math.cos(angle) * dist;
      hz = center.z + Math.sin(angle) * dist;
    }

    const hill = new THREE.Mesh(hillGeo, i % 2 === 0 ? nearHillMat : midHillMat);
    hill.scale.set(rx, ry, rz);
    hill.position.set(hx, -5, hz);
    scene.add(hill);
  }

  // Smooth, high-subdivision snow-capped Pixar mountains in the distance
  const peakGeo = new THREE.ConeGeometry(1, 1, 24);
  const capGeo = new THREE.ConeGeometry(0.36, 0.34, 24);
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 + 0.14;
    const width = 82 + (i % 4) * 20;
    const height = 78 + (i % 5) * 24;
    let dist = 470 + (i % 3) * 40;
    let mx = center.x + Math.cos(angle) * dist;
    let mz = center.z + Math.sin(angle) * dist;

    while (isNearTrack(track, mx, mz, track.halfWidth + width + 40) && dist < 660) {
      dist += 30;
      mx = center.x + Math.cos(angle) * dist;
      mz = center.z + Math.sin(angle) * dist;
    }

    const mountain = new THREE.Group();
    const peak = new THREE.Mesh(peakGeo, mountainMat);
    peak.scale.set(width, height, width);
    peak.position.y = height * 0.44;
    mountain.add(peak);

    const snowCap = new THREE.Mesh(capGeo, snowMat);
    snowCap.scale.set(width * 0.98, height, width * 0.98);
    snowCap.position.y = height * 0.78;
    mountain.add(snowCap);

    mountain.position.set(mx, 0, mz);
    scene.add(mountain);
  }
}

function isNearTrack(track, x, z, minDist) {
  const minDistSq = minDist * minDist;
  for (let k = 0; k < track.samples.length; k++) {
    const o = track.samples[k];
    const dx = x - o.x;
    const dz = z - o.z;
    if (dx * dx + dz * dz < minDistSq) return true;
  }
  return false;
}

function addLushVegetation(scene, detailGroup, track) {
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.9 });
  const pineTrunkMat = new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.92 });
  const rockMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.88 });

  const broadleafMats = ['#22c55e', '#2eb85c', '#34d399', '#4ade80', '#84cc16'].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 }),
  );
  const pineMats = ['#15803d', '#166534', '#16a34a'].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.82 }),
  );
  const bushMat = new THREE.MeshStandardMaterial({ color: '#27ae60', roughness: 0.82 });
  const flowerMats = ['#facc15', '#fb7185', '#ffffff', '#f97316', '#c084fc'].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }),
  );

  const trunkGeo = new THREE.CylinderGeometry(0.42, 0.68, 3.4, 12);
  const crownGeo = new THREE.SphereGeometry(2.35, 18, 14);
  const pineConeGeo = new THREE.ConeGeometry(2.2, 3.6, 16);
  const bushGeo = new THREE.SphereGeometry(1.1, 16, 12);
  const flowerGeo = new THREE.SphereGeometry(0.24, 8, 8);
  const rockGeo = new THREE.DodecahedronGeometry(0.85, 1);

  // 1. Dense multi-species treeline (broadleaf + stylized pines) safely clear of all 3 lanes
  const treeStep = 7;
  for (let i = 0; i < track.samples.length; i += treeStep) {
    const s = track.samples[i];
    for (const side of [-1, 1]) {
      const hash = (i * 17 + (side > 0 ? 11 : 3)) % 19;
      const dist = track.halfWidth + 8.5 + hash * 1.25;
      const tx = s.x + s.rx * side * dist;
      const tz = s.z + s.rz * side * dist;

      if (isNearTrack(track, tx, tz, track.halfWidth + 7.2)) continue;

      const tree = new THREE.Group();
      const isPine = (i + (side > 0 ? 1 : 0)) % 3 === 0;
      const scale = 0.88 + (hash % 6) * 0.14;

      if (isPine) {
        const trunk = new THREE.Mesh(trunkGeo, pineTrunkMat);
        trunk.scale.set(0.8, 0.75, 0.8);
        trunk.position.y = 1.25;
        trunk.castShadow = true;
        tree.add(trunk);

        const pMat = pineMats[hash % pineMats.length];
        for (let tier = 0; tier < 3; tier++) {
          const cone = new THREE.Mesh(pineConeGeo, pMat);
          const sTier = 1 - tier * 0.22;
          cone.scale.set(sTier, sTier * 0.95, sTier);
          cone.position.y = 3.0 + tier * 1.75;
          cone.castShadow = true;
          tree.add(cone);
        }
      } else {
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 1.7;
        trunk.castShadow = true;
        tree.add(trunk);

        const leafMat = broadleafMats[hash % broadleafMats.length];
        const crown1 = new THREE.Mesh(crownGeo, leafMat);
        crown1.position.y = 4.3;
        crown1.castShadow = true;
        tree.add(crown1);

        const crown2 = new THREE.Mesh(crownGeo, leafMat);
        crown2.scale.setScalar(0.74);
        crown2.position.set(1.05, 5.1, 0.45);
        crown2.castShadow = true;
        tree.add(crown2);

        const crown3 = new THREE.Mesh(crownGeo, leafMat);
        crown3.scale.setScalar(0.65);
        crown3.position.set(-1.1, 4.7, -0.5);
        crown3.castShadow = true;
        tree.add(crown3);
      }

      tree.position.set(tx, Math.max(-0.25, s.y - 0.35), tz);
      tree.scale.setScalar(scale);
      tree.rotation.y = hash * 0.7;
      scene.add(tree);
    }
  }

  // 2. Roadside flowering bushes & stylized Pixar rocks right next to barriers
  const bushStep = 5;
  for (let i = 2; i < track.samples.length; i += bushStep) {
    const s = track.samples[i];
    const side = i % 2 === 0 ? 1 : -1;
    const dist = track.halfWidth + 4.6 + (i % 3) * 1.3;
    const bx = s.x + s.rx * side * dist;
    const bz = s.z + s.rz * side * dist;

    if (isNearTrack(track, bx, bz, track.halfWidth + 4.2)) continue;

    if (i % 4 === 0) {
      // Stylized rounded rock cluster
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.scale.set(1.2, 0.72, 1.0);
      rock.position.set(bx, Math.max(-0.1, s.y - 0.1), bz);
      rock.rotation.set(0.2, i * 0.5, 0.1);
      rock.castShadow = true;
      detailGroup.add(rock);
    } else {
      // Flowering Pixar bush
      const bush = new THREE.Group();
      const b1 = new THREE.Mesh(bushGeo, bushMat);
      b1.scale.set(1.25, 0.85, 1.15);
      b1.position.y = 0.65;
      b1.castShadow = true;
      bush.add(b1);

      const b2 = new THREE.Mesh(bushGeo, bushMat);
      b2.scale.set(0.85, 0.7, 0.85);
      b2.position.set(0.85, 0.5, 0.2);
      bush.add(b2);

      const fMat = flowerMats[i % flowerMats.length];
      for (const [fx, fy, fz] of [
        [-0.45, 1.15, 0.55],
        [0.35, 1.25, -0.35],
        [0.95, 0.92, 0.35],
      ]) {
        const flower = new THREE.Mesh(flowerGeo, fMat);
        flower.position.set(fx, fy, fz);
        bush.add(flower);
      }

      bush.position.set(bx, Math.max(-0.25, s.y - 0.3), bz);
      detailGroup.add(bush);
    }
  }
}

function addFluffyClouds(scene) {
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#f0f9ff',
    emissiveIntensity: 0.45,
    roughness: 0.95,
    metalness: 0.0,
  });
  const puffGeo = new THREE.SphereGeometry(5.5, 12, 10);

  const cloudDefs = [
    { pos: [-55, 52, 40], scale: 1.15, speed: 1.4 },
    { pos: [70, 58, 155], scale: 1.35, speed: 1.1 },
    { pos: [190, 54, 65], scale: 1.1, speed: 1.6 },
    { pos: [155, 62, -95], scale: 1.25, speed: 1.2 },
    { pos: [20, 52, -145], scale: 1.05, speed: 1.5 },
    { pos: [-95, 56, -50], scale: 1.2, speed: 1.3 },
    { pos: [90, 66, 15], scale: 1.4, speed: 0.95 },
    { pos: [-160, 60, 120], scale: 1.3, speed: 1.25 },
  ];

  const clouds = [];
  for (const def of cloudDefs) {
    const cloud = new THREE.Group();
    const offsets = [
      [0, 0, 0, 1.15],
      [5.4, -0.7, 0.8, 0.88],
      [-5.2, -0.6, -0.6, 0.92],
      [2.1, 2.2, -0.9, 0.8],
      [-2.3, 1.7, 1.1, 0.72],
    ];
    for (const [ox, oy, oz, sc] of offsets) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      puff.position.set(ox, oy, oz);
      puff.scale.set(sc * 1.25, sc * 0.78, sc);
      cloud.add(puff);
    }
    cloud.position.set(...def.pos);
    cloud.scale.setScalar(def.scale);
    scene.add(cloud);
    clouds.push({ mesh: cloud, speed: def.speed });
  }
  return clouds;
}

function addHotAirBalloons(scene) {
  const balloonDefs = [
    { pos: [55, 42, 175], color: '#ff6b6b', stripe: '#fde047', phase: 0 },
    { pos: [195, 48, -20], color: '#38bdf8', stripe: '#ffffff', phase: 2.1 },
    { pos: [-45, 45, -110], color: '#a855f7', stripe: '#fbbf24', phase: 4.2 },
  ];

  const balloons = [];
  const basketMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.9 });

  for (const def of balloonDefs) {
    const group = new THREE.Group();

    const envelope = new THREE.Mesh(
      new THREE.SphereGeometry(6.5, 16, 14),
      new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.45 }),
    );
    envelope.scale.set(1, 1.2, 1);
    group.add(envelope);

    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(6.55, 6.55, 2.1, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: def.stripe, roughness: 0.4, side: THREE.DoubleSide }),
    );
    group.add(band);

    const basket = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0, 2.4), basketMat);
    basket.position.y = -9.6;
    group.add(basket);

    group.position.set(...def.pos);
    scene.add(group);
    balloons.push({ mesh: group, baseY: def.pos[1], freq: 0.85, phase: def.phase });
  }

  return balloons;
}
