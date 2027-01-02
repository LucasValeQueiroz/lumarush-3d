import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

/**
 * Lightweight 100% offline AAA Cinema Grading pass (active ONLY on Ultra):
 * - Filmic micro-contrast S-curve for crisp sunlight/shadow depth
 * - Smart vibrance boost that enriches sky, foliage & metallic clearcoat without clipping
 * - Subtle optical motorsport lens vignette framing the viewport
 */
const AAA_CINEMA_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.015 },
    uVibrance: { value: 0.025 },
    uVignette: { value: 0.045 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uVibrance;
    uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      gl_FragColor = texel;

      // Official Three.js Linear HDR -> ACES Filmic Tone Mapping -> sRGB output encoding
      #include <tonemapping_fragment>
      #include <colorspace_fragment>

      vec3 col = gl_FragColor.rgb;

      // Smart vibrance in display space: enriches foliage/sky/clearcoat without crushing shadows
      float maxC = max(col.r, max(col.g, col.b));
      float minC = min(col.r, min(col.g, col.b));
      float sat = maxC - minC;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, 1.0 + uVibrance * (1.0 - sat));

      // Gentle shadow-preserving filmic micro-contrast
      col = clamp((col - 0.48) * uContrast + 0.48, 0.0, 1.0);

      // Subtle optical motorsport camera vignette
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - smoothstep(0.35, 0.90, dot(centered, centered) * 1.45) * uVignette;
      col *= vig;

      gl_FragColor = vec4(col, gl_FragColor.a);
    }
  `,
};
import {
  addAlpineRangeAndHills,
  addPixarVegetation,
  addValleyLandmarks,
} from './worldArt.js';
import { createGrassField } from './grassField.js';
import { createLivingFauna } from './fauna.js';
import { createFestivalBalloons } from './hotAirBalloons.js';
import { snapShadowCoord, computeWeatherRimAtmosphere } from '../core/renderMath.js';
import { optimizeSceneryForMobile } from './staticBatcher.js';

/**
 * Sets up the Pixar-inspired sunny daylight Three.js scene:
 * - Gradient skydome + glowing stylized sun + drifting fluffy clouds + hot-air balloons
 * - Textured meadow ground + distant rolling hills & stylized mountains
 * - Lush 3-tier Pixar vegetation (broadleaf trees, layered pines, flowering bushes, rocks)
 */
export function createGameScene(canvas, track, options = {}) {
  const isMobile = Boolean(options.isMobile);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isMobile,
    powerPreference: 'high-performance',
    stencil: false,
    depth: true,
    preserveDrawingBuffer: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2d8cf0');
  // Crisp azure aerial perspective starting far behind the expanded alpine valley
  scene.fog = new THREE.Fog('#9cd8ff', 380, 1280);

  const camera = new THREE.PerspectiveCamera(
    64,
    window.innerWidth / window.innerHeight,
    isMobile ? 0.35 : 0.2,
    isMobile ? 780 : 820,
  );
  const cameraP2 = isMobile
    ? null
    : new THREE.PerspectiveCamera(
        64,
        (window.innerWidth * 0.5) / window.innerHeight,
        0.2,
        820,
      );

  // Cinematic Forza Golden-Daylight 3-point lighting (warm sun + deep cool sky/shadow contrast)
  const hemiLight = new THREE.HemisphereLight('#b8ddff', '#2b5e2e', 0.68);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight('#93c5fd', 0.42);
  rimLight.position.set(-90, 42, -80);
  scene.add(rimLight);

  const sunLight = new THREE.DirectionalLight('#ffe4b0', 2.65);
  sunLight.position.set(88, 60, 68);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 210;
  const d = 56;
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

  // 2. Seamless PBR Meadow Valley Ground with micro normal relief + world-space macro breakup shader
  // (eliminates visible tile seams & flat plastic green from close-up to the alpine horizon!)
  const meadowTex = createMeadowTexture();
  meadowTex.repeat.set(140, 140);
  const meadowNormalTex = createMeadowNormalMap();
  meadowNormalTex.repeat.set(140, 140);
  const groundGeo = new THREE.PlaneGeometry(2600, 2600);
  const groundMat = new THREE.MeshStandardMaterial({
    map: meadowTex,
    normalMap: meadowNormalTex,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.94,
    metalness: 0.01,
  });
  groundMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMeadowWorldPos;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvMeadowWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMeadowWorldPos;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        // Multi-scale world-space macro alpine meadow breakup (clover / sunlit grass / cool forest moss)
        float m1 = sin(vMeadowWorldPos.x * 0.014 + cos(vMeadowWorldPos.z * 0.011)) * cos(vMeadowWorldPos.z * 0.015 - sin(vMeadowWorldPos.x * 0.009));
        float m2 = sin((vMeadowWorldPos.x + vMeadowWorldPos.z) * 0.036) * cos((vMeadowWorldPos.x - vMeadowWorldPos.z) * 0.031);
        float macroTone = clamp(0.92 + m1 * 0.14 + m2 * 0.06, 0.74, 1.14);
        vec3 warmMeadow = vec3(1.06, 1.02, 0.88);
        vec3 coolMoss = vec3(0.84, 0.96, 0.88);
        diffuseColor.rgb *= mix(coolMoss, warmMeadow, clamp(m1 * 0.5 + 0.5, 0.0, 1.0)) * macroTone;`,
      );
  };
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(185, -0.35, 5);
  ground.receiveShadow = true;
  ground.matrixAutoUpdate = false;
  ground.updateMatrix();
  scene.add(ground);

  // 3. Sculpted alpine mountain range & rolling hills guaranteed clear of the track
  addAlpineRangeAndHills(scene, track);

  // 4. Layered Pixar forest (oaks, pines, Ipê/Sakura blossoms) & roadside flowering bushes
  const detailFoliageGroup = new THREE.Group();
  scene.add(detailFoliageGroup);
  addPixarVegetation(scene, detailFoliageGroup, track, { isMobile });

  // 5. Landmarks (reflective turquoise lake, LUMAIRAM grandstands, spinning windmill, birds)
  const landmarks = addValleyLandmarks(scene, detailFoliageGroup, track, { isMobile });

  // 5b. Scalable multi-species wind-animated undergrowth (grass, ferns, wild wheat, wildflowers & shrubs)
  const grassField = createGrassField(scene, track, { isMobile });

  // 5c. Living Valley Fauna integrated directly with grassField.flowerPatches!
  const fauna = createLivingFauna(scene, detailFoliageGroup, track, grassField.flowerPatches);

  // 6. Animated drifting clouds & realistic Forza festival hot-air balloons
  const clouds = addFluffyClouds(scene);
  const festivalBalloons = createFestivalBalloons(detailFoliageGroup);

  if (isMobile) {
    // Convert static matte scenery (alpine range, landmarks, fauna, clouds, balloons) to fast TBDR Lambert shaders
    // while keeping ground/track/lake/hero car PBR intact
    groundMat.userData.keepPBR = true;
    ground.userData.keepReceiveShadow = true;
    optimizeSceneryForMobile(scene, { disableReceiveShadow: true, maxAnisotropy: 4 });
  }

  // 6. Fallback procedural PMREM + Real CC0 Poly Haven 360° Photorealistic Sky & HDR IBL
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(createAutomotiveEnvDome());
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
  let fallbackEnvRT = pmremGenerator.fromScene(envScene, 0.025);

  let photoSkyTex = null;
  let hdrEnvTex = null;
  let lastEnvMapEnabled = true;

  // Load CC0 Poly Haven 2K photorealistic sunny blue sky with real cumulus clouds & sun
  new THREE.TextureLoader().load(
    './assets/env/sunny_sky_2k.jpg',
    (tex) => {
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      photoSkyTex = tex;
      scene.background = tex;
      skyDome.visible = false;
      physicalSky.visible = false;
      sunGroup.visible = false;
    },
    undefined,
    () => {
      // Keep procedural sky fallback if offline
    },
  );

  // Load CC0 Poly Haven 1K HDRI for true Forza Image-Based Lighting (real cloud/sun reflections on car!)
  new RGBELoader().load(
    './assets/env/sunny_sky_1k.hdr',
    (hdrDataTex) => {
      const hdrRT = pmremGenerator.fromEquirectangular(hdrDataTex);
      hdrEnvTex = hdrRT.texture;
      hdrDataTex.dispose();
      pmremGenerator.dispose();
      if (lastEnvMapEnabled) {
        scene.environment = hdrEnvTex;
      }
      if (fallbackEnvRT) {
        fallbackEnvRT.dispose();
        fallbackEnvRT = null;
      }
    },
    undefined,
    () => {
      pmremGenerator.dispose();
    },
  );

  // 7. Lazy Post-processing composer (allocates HalfFloat 4x MSAA RT ONLY when Bloom/Ultra is active, saving mobile VRAM!)
  let composerRenderTarget = null;
  let composer = null;
  let bloomPass = null;
  let gradePass = null;
  let bloomEnabled = false;

  function ensureComposer(pr, enableGrading = false) {
    if (!composer) {
      composerRenderTarget = new THREE.WebGLRenderTarget(
        Math.max(1, window.innerWidth),
        Math.max(1, window.innerHeight),
        {
          type: THREE.HalfFloatType,
          samples: isMobile ? 0 : 4,
        },
      );
      composer = new EffectComposer(renderer, composerRenderTarget);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(
          Math.max(1, Math.floor(window.innerWidth * 0.5)),
          Math.max(1, Math.floor(window.innerHeight * 0.5)),
        ),
        0.34,
        0.58,
        1.05,
      );
      composer.addPass(bloomPass);
      gradePass = new ShaderPass(AAA_CINEMA_GRADE_SHADER);
      composer.addPass(gradePass);
    }
    gradePass.enabled = Boolean(enableGrading);
    composer.setPixelRatio(pr);
    composer.setSize(window.innerWidth, window.innerHeight);
    bloomPass.resolution.set(
      Math.max(1, Math.floor(window.innerWidth * 0.5)),
      Math.max(1, Math.floor(window.innerHeight * 0.5)),
    );
  }

  function disposeComposer() {
    if (gradePass) {
      gradePass.dispose?.();
      gradePass = null;
    }
    if (bloomPass) {
      bloomPass.dispose?.();
      bloomPass = null;
    }
    if (composer) {
      composer.dispose?.();
      composer = null;
    }
    if (composerRenderTarget) {
      composerRenderTarget.dispose();
      composerRenderTarget = null;
    }
  }
  let elapsed = 0;
  let shadowUpdateAccum = 0;
  let ambientAnimAccum = 0;
  let ambientInitialized = false;
  let currentWeatherId = 'sunny';
  let currentShadowFrustum = d;
  let currentWeatherBaseExposure = 0.96;
  let currentWeatherBaseSun = 2.65;
  let currentPresetExposureBoost = 1.0;

  // 7b. Lightweight GPU-Instanced 3D Rain Streaks (320 streaks in 1 draw call, active only in Rain weather!)
  const RAIN_COUNT = 320;
  const rainGeo = new THREE.BoxGeometry(0.035, 1.55, 0.035);
  const rainMat = new THREE.MeshBasicMaterial({
    color: '#dbeafe',
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const rainInst = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_COUNT);
  rainInst.visible = false;
  rainInst.frustumCulled = false;
  scene.add(rainInst);
  const rainDrops = Array.from({ length: RAIN_COUNT }, () => ({
    ox: (Math.random() - 0.5) * 78,
    y: Math.random() * 34,
    oz: (Math.random() - 0.5) * 78,
    spd: 34 + Math.random() * 14,
  }));
  const rainDummy = new THREE.Object3D();

  // 7c. Golden Sunset Atmospheric God-Ray Sun Disc & Diagonal Light Shafts (active in Sunset mode!)
  const sunsetRaysGroup = new THREE.Group();
  sunsetRaysGroup.visible = false;
  const sunGlowCanvas = document.createElement('canvas');
  sunGlowCanvas.width = 256;
  sunGlowCanvas.height = 256;
  const sgCtx = sunGlowCanvas.getContext('2d');
  const sgGrad = sgCtx.createRadialGradient(128, 128, 4, 128, 128, 126);
  sgGrad.addColorStop(0.0, 'rgba(255, 250, 220, 0.95)');
  sgGrad.addColorStop(0.24, 'rgba(255, 190, 105, 0.62)');
  sgGrad.addColorStop(0.55, 'rgba(255, 130, 60, 0.22)');
  sgGrad.addColorStop(1.0, 'rgba(255, 110, 45, 0.0)');
  sgCtx.fillStyle = sgGrad;
  sgCtx.fillRect(0, 0, 256, 256);
  const sunGlowTex = new THREE.CanvasTexture(sunGlowCanvas);
  sunGlowTex.colorSpace = THREE.SRGBColorSpace;
  const sunsetDisc = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: sunGlowTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  sunsetDisc.scale.set(175, 175, 1);
  sunsetRaysGroup.add(sunsetDisc);

  const shaftMat = new THREE.MeshBasicMaterial({
    color: '#ffba73',
    transparent: true,
    opacity: 0.085,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 3; i++) {
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(52 + i * 24, 240), shaftMat);
    shaft.position.set((i - 1) * 42, -55, 0);
    shaft.rotation.z = -0.32 + i * 0.24;
    sunsetRaysGroup.add(shaft);
  }
  scene.add(sunsetRaysGroup);

  let currentRenderDistanceFogFar = 1280;
  let currentPresetRimIntensity = 0.42;
  let currentSunsetGlow = 0;
  let currentShaftBaseOpacity = 0;

  function applyWeatherPreset(weather, trackMesh) {
    if (!weather) return;
    currentWeatherId = weather.dominantPhase || weather.id || 'sunny';
    sunLight.color.set(weather.sunColor || '#ffe4b0');
    currentWeatherBaseSun = weather.sunIntensity ?? 2.65;
    sunLight.intensity = lastEnvMapEnabled ? currentWeatherBaseSun : currentWeatherBaseSun * 0.82;
    hemiLight.color.set(weather.hemiSky || '#b8ddff');
    hemiLight.groundColor.set(weather.hemiGround || '#2b5e2e');
    hemiLight.intensity = weather.hemiIntensity ?? 0.68;

    const weatherFogRatio = (weather.fogFar ?? 980) / 980;
    const effectiveFogFar = Math.max((weather.fogNear ?? 240) + 80, currentRenderDistanceFogFar * weatherFogRatio);
    if (!scene.fog) {
      scene.fog = new THREE.Fog(weather.fogColor || '#bfe3ff', weather.fogNear ?? 240, effectiveFogFar);
    } else {
      scene.fog.color.set(weather.fogColor || '#bfe3ff');
      scene.fog.near = weather.fogNear ?? 240;
      scene.fog.far = effectiveFogFar;
    }

    if (currentWeatherId === 'sunset') {
      // Golden Sunset dramatic low-elevation Rayleigh/Mie sky!
      scene.background = null;
      physicalSky.visible = true;
      skyDome.visible = false;
      sunGroup.visible = false;
      skyUniforms.turbidity.value = 8.5;
      skyUniforms.rayleigh.value = 3.3;
      skyUniforms.mieCoefficient.value = 0.012;
      skyUniforms.mieDirectionalG.value = 0.88;
      sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 4.5), THREE.MathUtils.degToRad(138));
      skyUniforms.sunPosition.value.copy(sunDir);
      currentWeatherBaseExposure = 1.04;
    } else if (currentWeatherId === 'rain') {
      // Dramatic Alpine Rainstorm atmospheric scattering sky (replaces flat single-color void!)
      scene.background = null;
      physicalSky.visible = true;
      skyDome.visible = false;
      sunGroup.visible = false;
      skyUniforms.turbidity.value = 14.0;
      skyUniforms.rayleigh.value = 0.65;
      skyUniforms.mieCoefficient.value = 0.032;
      skyUniforms.mieDirectionalG.value = 0.72;
      sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 8.0), THREE.MathUtils.degToRad(138));
      skyUniforms.sunPosition.value.copy(sunDir);
      currentWeatherBaseExposure = 0.88;
    } else {
      // Sunny Alpine Daylight (restores photorealistic 360° HDRI sky!)
      if (photoSkyTex) {
        scene.background = photoSkyTex;
        physicalSky.visible = false;
        skyDome.visible = false;
        sunGroup.visible = false;
      } else {
        scene.background = null;
        physicalSky.visible = true;
        skyUniforms.turbidity.value = 2.2;
        skyUniforms.rayleigh.value = 2.4;
        skyUniforms.mieCoefficient.value = 0.002;
        skyUniforms.mieDirectionalG.value = 0.76;
        sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 15), THREE.MathUtils.degToRad(138));
        skyUniforms.sunPosition.value.copy(sunDir);
      }
      currentWeatherBaseExposure = 0.96;
    }
    renderer.toneMappingExposure = currentWeatherBaseExposure * currentPresetExposureBoost;

    const rainIntensity = weather.rainIntensity ?? (weather.rain ? 1 : 0);
    rainInst.visible = rainIntensity > 0.04;
    rainMat.opacity = 0.58 * Math.min(1, Math.max(0, rainIntensity));

    const sunsetGlow = weather.sunsetGlow ?? (currentWeatherId === 'sunset' ? 1 : 0);
    currentSunsetGlow = sunsetGlow;
    const rimAtmo = computeWeatherRimAtmosphere(currentWeatherId, currentPresetRimIntensity, sunsetGlow);
    rimLight.color.set(rimAtmo.color);
    rimLight.intensity = rimAtmo.intensity;
    currentShaftBaseOpacity = rimAtmo.shaftBaseOpacity;
    sunsetRaysGroup.visible = sunsetGlow > 0.05;
    shaftMat.opacity = currentShaftBaseOpacity;

    if (trackMesh && typeof trackMesh.userData.setRoadWetness === 'function') {
      trackMesh.userData.setRoadWetness(weather.wetness ?? 0);
    }
  }

  function updateWorld(dt, carX, carZ) {
    elapsed += dt;

    // Keep skydome & radiant sun centered relative to player (visible in upper-right blue sky!)
    skyDome.position.set(carX, 0, carZ);
    physicalSky.position.set(carX, 0, carZ);
    sunGroup.position.set(carX + 115, 112, carZ + 330);
    if (sunsetRaysGroup.visible) {
      sunsetRaysGroup.position.set(carX + 260, 44, carZ - 290);
      sunsetRaysGroup.lookAt(carX, 12, carZ);
      shaftMat.opacity = currentShaftBaseOpacity * (0.9 + 0.16 * Math.sin(elapsed * 0.65));
    }
    grassField.update(dt, carX, carZ);

    // Follow player with texel-snapped directional shadow camera (zero shadow-edge swimming!)
    const shadowSpan = currentShadowFrustum * 2;
    const shadowMapDim = sunLight.shadow.mapSize.width || 1024;
    const snapX = snapShadowCoord(carX, shadowSpan, shadowMapDim);
    const snapZ = snapShadowCoord(carZ, shadowSpan, shadowMapDim);
    sunLight.position.set(snapX + 86, 58, snapZ + 66);
    sunLight.target.position.set(snapX, 0, snapZ);
    sunLight.target.updateMatrixWorld();

    // Cadence shadow-map redraws at 60 Hz even on 90/120 Hz mobile displays (halves shadow GPU cost!)
    if (renderer.shadowMap.enabled) {
      shadowUpdateAccum += dt;
      if (shadowUpdateAccum >= (isMobile ? 0.033 : 0.0165)) {
        shadowUpdateAccum = 0;
        renderer.shadowMap.needsUpdate = true;
      }
    }

    // Subtle atmospheric drift on the photorealistic 360° sky dome
    if (photoSkyTex && scene.backgroundRotation) {
      scene.backgroundRotation.y = elapsed * 0.0035;
    }

    if (rainInst.visible) {
      for (let i = 0; i < RAIN_COUNT; i++) {
        const drop = rainDrops[i];
        drop.y -= drop.spd * dt;
        if (drop.y < 0.2) {
          drop.y = 26 + Math.random() * 10;
        }
        rainDummy.position.set(carX + drop.ox, drop.y, carZ + drop.oz);
        rainDummy.rotation.set(0.14, 0, 0.08);
        rainDummy.scale.set(1, 1, 1);
        rainDummy.updateMatrix();
        rainInst.setMatrixAt(i, rainDummy.matrix);
      }
      rainInst.instanceMatrix.needsUpdate = true;
    }

    // On mobile, throttle distant ambient scenery animations (clouds, balloons, crowd, fauna, birds)
    // to ~30 Hz while keeping accumulated dt accurate — cuts CPU/GPU matrix uploads by ~66% on 90/120 Hz screens!
    ambientAnimAccum += dt;
    const shouldStepAmbient = !isMobile || !ambientInitialized || ambientAnimAccum >= 0.033;
    if (shouldStepAmbient) {
      const ambientDt = isMobile ? ambientAnimAccum : dt;
      ambientAnimAccum = 0;
      ambientInitialized = true;

      // Real parallax drift for the volumetric 3D cumulus cloud layers
      for (const c of clouds) {
        c.mesh.position.x += c.speed * ambientDt;
        if (c.mesh.position.x > 360) c.mesh.position.x = -290;
      }

      // Festival hot-air balloons bobbing, swaying & firing periodic propane burner flames
      if (detailFoliageGroup.visible) {
        festivalBalloons.update(elapsed, ambientDt);
      }

      // Spinning windmill blades, cheering stadium crowd + flags, soaring valley birds, butterflies & koi
      if (landmarks.windmillBlades) {
        landmarks.windmillBlades.rotation.z -= ambientDt * 0.72;
      }
      if (landmarks.updateCrowd) {
        landmarks.updateCrowd(elapsed);
      }
      if (landmarks.updateLake) {
        landmarks.updateLake(elapsed, ambientDt);
      }
      if (detailFoliageGroup.visible) {
        fauna.update(elapsed, carX, carZ);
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
  }

  let currentPixelRatioCap = 2.0;
  let currentResolutionScale = 1.0;
  let dynamicResMultiplier = 1.0;

  function computeEffectivePixelRatio() {
    const baseDpr = Math.min(window.devicePixelRatio || 1, Math.max(1.0, currentPixelRatioCap));
    const userBase =
      currentPixelRatioCap < 1.0 && currentResolutionScale === 1.0
        ? currentPixelRatioCap
        : baseDpr * currentResolutionScale;
    return Math.min(isMobile ? 1.65 : 2.5, Math.max(0.5, userBase * dynamicResMultiplier));
  }

  function setDynamicResolutionScale(multiplier = 1.0) {
    const clamped = Math.min(1.0, Math.max(0.65, Number.isFinite(multiplier) ? multiplier : 1.0));
    if (Math.abs(clamped - dynamicResMultiplier) < 0.005) return;
    dynamicResMultiplier = clamped;
    const pr = computeEffectivePixelRatio();
    renderer.setPixelRatio(pr);
    if (bloomEnabled && composer) {
      composer.setPixelRatio(pr);
    }
  }

  function applyGraphicsPreset(preset, trackMesh = null, resolutionScale = 1.0, renderDistanceSpec = null) {
    currentPixelRatioCap = preset.pixelRatioCap ?? 1.25;
    currentResolutionScale = Number.isFinite(resolutionScale) ? resolutionScale : 1.0;
    const pr = computeEffectivePixelRatio();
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
    const targetFrustum = preset.shadowFrustum ?? d;
    if (Math.abs(currentShadowFrustum - targetFrustum) > 0.1) {
      currentShadowFrustum = targetFrustum;
      sunLight.shadow.camera.left = -targetFrustum;
      sunLight.shadow.camera.right = targetFrustum;
      sunLight.shadow.camera.top = targetFrustum;
      sunLight.shadow.camera.bottom = -targetFrustum;
      sunLight.shadow.camera.updateProjectionMatrix();
    }
    sunLight.shadow.radius = preset.shadowRadius ?? 2.0;
    renderer.shadowMap.needsUpdate = true;

    // Scalable view distance: respects user Render Distance selector (up to 2200m Cinema alpine range!)
    const requestedFar = renderDistanceSpec?.cameraFar ?? (preset.drawDistance ?? 820);
    const targetFar = isMobile ? Math.min(requestedFar, 1380) : requestedFar;
    if (Math.abs(camera.far - targetFar) > 1) {
      camera.far = targetFar;
      camera.updateProjectionMatrix();
    }
    if (cameraP2 && Math.abs(cameraP2.far - targetFar) > 1) {
      cameraP2.far = targetFar;
      cameraP2.updateProjectionMatrix();
    }
    if (renderDistanceSpec?.fogFar) {
      currentRenderDistanceFogFar = renderDistanceSpec.fogFar;
      if (scene.fog) {
        scene.fog.far = Math.max(scene.fog.near + 80, renderDistanceSpec.fogFar);
      }
    }
    if (renderDistanceSpec && typeof grassField.setRenderDistance === 'function') {
      grassField.setRenderDistance(renderDistanceSpec.grassFadeStart, renderDistanceSpec.grassFadeEnd);
    }

    // Real CC0 Poly Haven HDR IBL reflections + photorealistic 360° sky + volumetric clouds
    lastEnvMapEnabled = Boolean(preset.envMap);
    scene.environment = lastEnvMapEnabled ? (hdrEnvTex || fallbackEnvRT?.texture || null) : null;
    if ('environmentIntensity' in scene) {
      scene.environmentIntensity = lastEnvMapEnabled ? (preset.envMapIntensity ?? 0.92) : 0;
    }
    if (photoSkyTex && currentWeatherId === 'sunny') {
      scene.background = photoSkyTex;
      physicalSky.visible = false;
      skyDome.visible = false;
      sunGroup.visible = false;
    } else if (currentWeatherId === 'sunny') {
      physicalSky.visible = false;
      skyDome.visible = true;
      sunGroup.visible = true;
    }
    currentPresetExposureBoost = preset.exposureBoost ?? 1.0;
    renderer.toneMappingExposure = currentWeatherBaseExposure * currentPresetExposureBoost;
    sunLight.intensity = lastEnvMapEnabled ? currentWeatherBaseSun : currentWeatherBaseSun * 0.82;
    currentPresetRimIntensity = preset.rimLightIntensity ?? 0.42;
    const rimAtmo = computeWeatherRimAtmosphere(currentWeatherId, currentPresetRimIntensity, currentSunsetGlow);
    rimLight.color.set(rimAtmo.color);
    rimLight.intensity = rimAtmo.intensity;

    const showClouds = preset.cloudsVisible !== false;
    for (let i = 0; i < clouds.length; i++) {
      clouds[i].mesh.visible = showClouds;
    }

    const showDetail = preset.foliageDetail !== false;
    detailFoliageGroup.visible = showDetail;
    fauna.setVisible?.(showDetail);
    if (isMobile) {
      detailFoliageGroup.traverse((obj) => {
        if (obj.isMesh) obj.castShadow = false;
      });
    }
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

    // Ultra Forza HDR Bloom + AAA Cinema Grading post-processing (lazily allocated only when enabled!)
    bloomEnabled = Boolean(preset.bloom);
    if (bloomEnabled) {
      ensureComposer(pr, Boolean(preset.cinemaGrading));
      bloomPass.strength = preset.bloomStrength ?? 0.34;
      bloomPass.threshold = preset.bloomThreshold ?? 1.05;
      bloomPass.radius = preset.bloomRadius ?? 0.58;
    } else {
      disposeComposer();
    }
  }

  function renderFrame(splitScreen = false) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (splitScreen && cameraP2) {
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

    if (bloomEnabled && composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  function handleResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    if (cameraP2) {
      cameraP2.aspect = (window.innerWidth * 0.5) / window.innerHeight;
      cameraP2.updateProjectionMatrix();
    }
    const pr = computeEffectivePixelRatio();
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (bloomEnabled && composer && bloomPass) {
      composer.setPixelRatio(pr);
      composer.setSize(window.innerWidth, window.innerHeight);
      bloomPass.resolution.set(
        Math.max(1, Math.floor(window.innerWidth * 0.5)),
        Math.max(1, Math.floor(window.innerHeight * 0.5)),
      );
    }
  }
  window.addEventListener('resize', handleResize);

  /**
   * Pre-compiles all active WebGL2 shaders up front (using boot CPU/RAM)
   * so mid-race camera sweeps & landmark reveals have zero shader-compile stutters.
   */
  function prewarmShaders() {
    try {
      renderer.compile(scene, camera);
    } catch {
      // Safe no-op in headless/mock contexts
    }
  }

  return {
    renderer,
    scene,
    camera,
    cameraP2,
    updateWorld,
    applyGraphicsPreset,
    applyWeatherPreset,
    setDynamicResolutionScale,
    prewarmShaders,
    renderFrame,
    dispose: () => {
      window.removeEventListener('resize', handleResize);
      disposeComposer();
    },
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
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');

  // 1. Vibrant Pixar / Forza Horizon Mediterranean blue sky gradient (zero grey blur!)
  const grad = ctx.createLinearGradient(0, 0, 0, 1024);
  grad.addColorStop(0.0, '#0a4cc4');   // Rich cobalt zenith
  grad.addColorStop(0.18, '#1973e8');  // Deep vibrant blue
  grad.addColorStop(0.36, '#48a9ff');  // Bright summer sky blue
  grad.addColorStop(0.47, '#99dcff');  // Clean crisp horizon azure
  grad.addColorStop(0.505, '#d6f2ff'); // Subtle sunlit horizon band
  grad.addColorStop(0.54, '#7cd168');  // Ground-side blend
  grad.addColorStop(1.0, '#4ca83e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2048, 1024);

  // 2. High-altitude wispy cirrus cloud streaks across upper sky
  ctx.save();
  for (let i = 0; i < 28; i++) {
    const cx = ((i * 211 + 83) % 2048);
    const cy = 125 + ((i * 53) % 165);
    const rx = 95 + (i % 5) * 42;
    const ry = 10 + (i % 3) * 6;
    const g = ctx.createRadialGradient(cx, cy, ry * 0.2, cx, cy, rx);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
    g.addColorStop(0.6, 'rgba(232, 246, 255, 0.12)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, ((i % 7) - 3) * 0.04, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 3. Soft distant cumulus cloud banks encircling the valley horizon (360°)
  for (let b = 0; b < 22; b++) {
    const bx = (b / 22) * 2048 + ((b * 37) % 55);
    const by = 438 + ((b * 19) % 34);
    const puffCount = 5 + (b % 4);
    for (let p = 0; p < puffCount; p++) {
      const px = (bx + (p - puffCount / 2) * 34 + 2048) % 2048;
      const py = by - Math.sin((p / Math.max(1, puffCount - 1)) * Math.PI) * (24 + (b % 3) * 10);
      const r = 34 + ((b + p * 7) % 24);

      // Soft blue-grey cloud belly shadow
      const shadeGrad = ctx.createRadialGradient(px, py + r * 0.28, r * 0.1, px, py + r * 0.28, r);
      shadeGrad.addColorStop(0, 'rgba(176, 212, 245, 0.55)');
      shadeGrad.addColorStop(1, 'rgba(176, 212, 245, 0)');
      ctx.fillStyle = shadeGrad;
      ctx.beginPath();
      ctx.arc(px, py + r * 0.28, r, 0, Math.PI * 2);
      ctx.fill();

      // Sunlit crisp white cumulus top
      const topGrad = ctx.createRadialGradient(px - r * 0.15, py - r * 0.15, r * 0.1, px, py, r);
      topGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      topGrad.addColorStop(0.65, 'rgba(244, 250, 255, 0.55)');
      topGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = topGrad;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const geo = new THREE.SphereGeometry(560, 32, 24);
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

  // Soft radial golden sun-corona billboard (crisp sun disc + gentle warm rays, zero blur blowout)
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 14, 128, 128, 124);
  g.addColorStop(0.0, 'rgba(255, 253, 232, 1.0)');
  g.addColorStop(0.22, 'rgba(255, 242, 168, 0.95)');
  g.addColorStop(0.42, 'rgba(253, 224, 71, 0.36)');
  g.addColorStop(0.72, 'rgba(251, 191, 36, 0.1)');
  g.addColorStop(1.0, 'rgba(251, 191, 36, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  const sunTex = new THREE.CanvasTexture(canvas);
  sunTex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: sunTex,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  sprite.scale.set(115, 115, 1);
  group.add(sprite);
  return group;
}

function createMeadowTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // 100% Seamlessly tileable uniform base (NO linear gradient seam across tile borders!)
  ctx.fillStyle = '#3f8a36';
  ctx.fillRect(0, 0, size, size);

  // Toroidally wrapped organic soil, clover & deep-grass patches (draw across wrap edges for zero seams!)
  const drawWrappedCircle = (x, y, r, innerCol, outerCol) => {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const cx = x + ox;
        const cy = y + oy;
        if (cx + r < 0 || cx - r > size || cy + r < 0 || cy - r > size) continue;
        const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
        g.addColorStop(0, innerCol);
        g.addColorStop(1, outerCol);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  for (let i = 0; i < 84; i++) {
    const x = (i * 97 + 31) % size;
    const y = (i * 173 + 47) % size;
    const r = 20 + (i % 6) * 14;
    if (i % 4 === 0) {
      drawWrappedCircle(x, y, r, 'rgba(30, 78, 32, 0.24)', 'rgba(30, 78, 32, 0)');
    } else if (i % 4 === 1) {
      drawWrappedCircle(x, y, r, 'rgba(98, 152, 54, 0.18)', 'rgba(98, 152, 54, 0)');
    } else if (i % 4 === 2) {
      drawWrappedCircle(x, y, r, 'rgba(84, 72, 42, 0.14)', 'rgba(84, 72, 42, 0)');
    } else {
      drawWrappedCircle(x, y, r, 'rgba(54, 120, 44, 0.20)', 'rgba(54, 120, 44, 0)');
    }
  }

  // Fine multi-angle organic grass blade micro-texture
  for (let i = 0; i < 2400; i++) {
    const x = (i * 73 + 17) % size;
    const y = (i * 137 + 29) % size;
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(132, 188, 78, 0.18)'
        : i % 4 === 1
          ? 'rgba(20, 62, 24, 0.22)'
          : i % 4 === 2
            ? 'rgba(96, 108, 48, 0.16)'
            : 'rgba(66, 134, 48, 0.16)';
    ctx.fillRect(x, y, 2, 5 + (i % 6));
  }

  // Subtle wildflower & clover flecks
  const flowerColors = ['rgba(254,240,138,0.45)', 'rgba(255,255,255,0.38)', 'rgba(253,164,175,0.35)'];
  for (let i = 0; i < 48; i++) {
    ctx.fillStyle = flowerColors[i % flowerColors.length];
    ctx.fillRect((i * 89 + 11) % size, (i * 53 + 19) % size, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Seamlessly tileable procedural meadow grass & earth micro-normal map.
 */
function createMeadowNormalMap() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const h = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const ay = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const ax = (x / size) * Math.PI * 2;
      // Periodic multi-frequency waves guarantee 100% seamless wrap across tile edges!
      const n =
        Math.sin(ax * 6 + Math.cos(ay * 5)) * 0.35 +
        Math.cos(ay * 11 - ax * 7) * 0.3 +
        Math.sin((ax + ay) * 19) * 0.2 +
        Math.cos((ax * 23 - ay * 17)) * 0.15;
      h[y * size + x] = n;
    }
  }

  const strength = 1.8;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      const dx = (h[y * size + xp] - h[y * size + xm]) * strength;
      const dy = (h[yp * size + x] - h[ym * size + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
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

/**
 * Generates a photorealistic soft volumetric cumulus cloud sprite texture
 * using multi-octave FBM noise with sunlit warm-white crowns and soft
 * atmospheric blue-grey shaded undersides (zero cartoon sphere edges!).
 */
function createVolumetricCloudTexture(seed = 1) {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  // Fast deterministic 2D value noise for organic wispy cumulus edges
  function hash2(ix, iy) {
    const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  }
  function noise2(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function fbm(x, y) {
    let val = 0;
    let amp = 0.52;
    let freq = 1;
    for (let o = 0; o < 5; o++) {
      val += amp * noise2(x * freq, y * freq);
      freq *= 2.05;
      amp *= 0.5;
    }
    return val;
  }

  // Sculpted cumulus silhouette lobes (flat atmospheric base + billowing upper crowns)
  const lobes = [
    { cx: 0.5, cy: 0.56, rx: 0.34, ry: 0.3 },
    { cx: 0.32, cy: 0.62, rx: 0.24, ry: 0.24 },
    { cx: 0.69, cy: 0.62, rx: 0.23, ry: 0.23 },
    { cx: 0.44, cy: 0.44, rx: 0.21, ry: 0.24 },
    { cx: 0.6, cy: 0.48, rx: 0.19, ry: 0.22 },
  ];

  for (let py = 0; py < h; py++) {
    const v = py / h;
    for (let px = 0; px < w; px++) {
      const u = px / w;

      let shape = 0;
      for (const l of lobes) {
        const dx = (u - l.cx) / l.rx;
        const dy = (v - l.cy) / l.ry;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1.35) {
          shape = Math.max(shape, Math.max(0, 1 - d2));
        }
      }

      // Flatten cloud underside gently like real cumulus condensation level
      if (v > 0.72) {
        shape *= Math.max(0, 1 - (v - 0.72) * 3.6);
      }

      const n = fbm(u * 6.5, v * 5.2);
      const density = Math.max(0, Math.min(1, (shape * 1.18 + (n - 0.46) * 0.72) * 1.45 - 0.18));
      const alpha = Math.pow(density, 1.25);

      // Volumetric self-shadowing: warm sunlit cream top -> cool blue-grey underside
      const sunHeight = Math.max(0, Math.min(1, 1.08 - v * 1.15 + (n - 0.5) * 0.28));
      const r = Math.round(168 + sunHeight * 87);
      const g = Math.round(186 + sunHeight * 67);
      const b = Math.round(210 + sunHeight * 42);

      const idx = (py * w + px) * 4;
      data[idx] = Math.min(255, r);
      data[idx + 1] = Math.min(255, g);
      data[idx + 2] = Math.min(255, b);
      data[idx + 3] = Math.round(alpha * 235);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addFluffyClouds(scene) {
  // 3 distinct FBM volumetric cumulus textures for natural non-repeating drifting clouds
  const cloudTextures = [
    createVolumetricCloudTexture(1.3),
    createVolumetricCloudTexture(4.7),
    createVolumetricCloudTexture(9.2),
  ];

  const cloudDefs = [
    { pos: [-85, 68, 80], sx: 58, sy: 26, speed: 1.8, opacity: 0.78 },
    { pos: [70, 74, 195], sx: 74, sy: 32, speed: 1.35, opacity: 0.82 },
    { pos: [215, 70, 95], sx: 64, sy: 28, speed: 2.0, opacity: 0.74 },
    { pos: [175, 80, -110], sx: 72, sy: 32, speed: 1.5, opacity: 0.76 },
    { pos: [20, 68, -175], sx: 60, sy: 27, speed: 1.85, opacity: 0.74 },
    { pos: [-125, 72, -70], sx: 66, sy: 29, speed: 1.6, opacity: 0.76 },
    { pos: [95, 88, 25], sx: 78, sy: 34, speed: 1.15, opacity: 0.72 },
    { pos: [-185, 76, 150], sx: 68, sy: 30, speed: 1.55, opacity: 0.75 },
    { pos: [155, 78, 245], sx: 84, sy: 36, speed: 1.25, opacity: 0.7 },
    { pos: [-20, 82, 255], sx: 76, sy: 33, speed: 1.4, opacity: 0.72 },
    { pos: [275, 78, -30], sx: 80, sy: 34, speed: 1.65, opacity: 0.68 },
    { pos: [-225, 74, -155], sx: 68, sy: 30, speed: 1.45, opacity: 0.72 },
  ];

  const clouds = [];
  cloudDefs.forEach((def, idx) => {
    const cloudGroup = new THREE.Group();
    const texA = cloudTextures[idx % cloudTextures.length];
    const texB = cloudTextures[(idx + 1) % cloudTextures.length];

    // Layered multi-depth volumetric sprite cluster for real 3D cloud parallax
    const layers = [
      { ox: 0, oy: 0, oz: 0, scale: 1.0, op: def.opacity, tex: texA },
      { ox: def.sx * 0.22, oy: -2.2, oz: -6, scale: 0.78, op: def.opacity * 0.72, tex: texB },
      { ox: -def.sx * 0.2, oy: -1.5, oz: 5, scale: 0.72, op: def.opacity * 0.65, tex: texB },
    ];
    for (const l of layers) {
      const mat = new THREE.SpriteMaterial({
        map: l.tex,
        transparent: true,
        opacity: l.op,
        depthWrite: false,
        fog: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(l.ox, l.oy, l.oz);
      sprite.scale.set(def.sx * l.scale, def.sy * l.scale, 1);
      cloudGroup.add(sprite);
    }

    cloudGroup.position.set(...def.pos);
    scene.add(cloudGroup);
    clouds.push({ mesh: cloudGroup, speed: def.speed });
  });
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
