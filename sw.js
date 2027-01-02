const CACHE_NAME = 'lumarush-3d-v22';
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./manifest.webmanifest",
  "./icon.svg",
  "./vendor/three/three.module.min.js",
  "./vendor/ez-tree/ez-tree.es.js",
  "./vendor/three/addons/loaders/GLTFLoader.js",
  "./vendor/three/addons/loaders/DRACOLoader.js",
  "./vendor/three/addons/loaders/RGBELoader.js",
  "./vendor/three/addons/utils/BufferGeometryUtils.js",
  "./vendor/three/addons/libs/draco/gltf/draco_decoder.wasm",
  "./vendor/three/addons/libs/draco/gltf/draco_wasm_wrapper.js",
  "./vendor/three/addons/libs/draco/gltf/draco_decoder.js",
  "./assets/models/driver-avatar.glb",
  "./assets/models/gt911-draco.glb",
  "./assets/models/gt-interior-draco.glb",
  "./assets/env/sunny_sky_2k.jpg",
  "./assets/env/sunny_sky_1k.hdr",
  "./assets/audio/pt/luma-esportes.mp3",
  "./assets/audio/pt/voce-esta-preparado.mp3",
  "./assets/audio/en/luma-sports.mp3",
  "./assets/audio/en/are-you-ready.mp3",
  "./src/audio/carAudioEngine.js",
  "./src/audio/synthAudio.js",
  "./src/audio/voiceIntro.js",
  "./src/core/ai.js",
  "./src/core/armIk.js",
  "./src/core/autopilot.js",
  "./src/core/checkpointFx.js",
  "./src/core/dailyChallenge.js",
  "./src/core/dynamicResolution.js",
  "./src/core/dynamicWeather.js",
  "./src/core/ghostReplay.js",
  "./src/core/i18n.js",
  "./src/core/onlineLeaderboard.js",
  "./src/core/onlineRoomProtocol.js",
  "./src/core/physics.js",
  "./src/core/platform.js",
  "./src/core/renderMath.js",
  "./src/core/settings.js",
  "./src/core/storyManager.js",
  "./src/core/track.js",
  "./src/core/vehicleLights.js",
  "./src/input/gamepadInput.js",
  "./src/input/mobileControls.js",
  "./src/main.js",
  "./src/net/lanClient.js",
  "./src/net/onlineRoomClient.js",
  "./src/render/cameraChase.js",
  "./src/render/carMesh.js",
  "./src/render/cockpitInterior.js",
  "./src/render/driverAvatar.js",
  "./src/render/ezTreeFlora.js",
  "./src/render/fauna.js",
  "./src/render/foliageTextures.js",
  "./src/render/fx.js",
  "./src/render/ghostCar.js",
  "./src/render/grassField.js",
  "./src/render/gt911ModelLoader.js",
  "./src/render/hotAirBalloons.js",
  "./src/render/pbrTextures.js",
  "./src/render/pixarEyesAnimator.js",
  "./src/render/scene.js",
  "./src/render/staticBatcher.js",
  "./src/render/trackMesh.js",
  "./src/render/valleyLandmarks.js",
  "./src/render/windshieldRain.js",
  "./src/render/worldArt.js",
  "./src/ui/minimap.js"
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
    ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const isHeavyStaticAsset = /\.(glb|hdr|jpg|png|mp3|wasm)$/i.test(url.pathname);

  if (isHeavyStaticAsset) {
    // Cache-First for heavy static binary assets (.glb, .hdr, .mp3, .wasm)
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
          }
          return res;
        });
      }),
    );
    return;
  }

  // Network-First for HTML/JS/CSS so updates ALWAYS appear immediately on refresh (with full offline fallback!)
  event.respondWith(
    fetch(event.request, { cache: 'no-cache' })
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(event.request)),
  );
});
