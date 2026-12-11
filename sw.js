const CACHE_NAME = 'lumarush-3d-v16';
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
  "./src/core/dynamicResolution.js",
  "./src/core/i18n.js",
  "./src/core/physics.js",
  "./src/core/platform.js",
  "./src/core/renderMath.js",
  "./src/core/settings.js",
  "./src/core/storyManager.js",
  "./src/core/track.js",
  "./src/core/vehicleLights.js",
  "./src/input/gamepadInput.js",
  "./src/main.js",
  "./src/net/lanClient.js",
  "./src/render/cameraChase.js",
  "./src/render/carMesh.js",
  "./src/render/cockpitInterior.js",
  "./src/render/ezTreeFlora.js",
  "./src/render/fauna.js",
  "./src/render/foliageTextures.js",
  "./src/render/fx.js",
  "./src/render/grassField.js",
  "./src/render/gt911ModelLoader.js",
  "./src/render/hotAirBalloons.js",
  "./src/render/pbrTextures.js",
  "./src/render/pixarEyesAnimator.js",
  "./src/render/scene.js",
  "./src/render/staticBatcher.js",
  "./src/render/trackMesh.js",
  "./src/render/valleyLandmarks.js",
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
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    }),
  );
});
