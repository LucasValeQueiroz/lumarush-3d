const CACHE_NAME = 'lumarush-3d-v3';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icon.svg',
  './assets/audio/pt/luma-esportes.mp3',
  './assets/audio/pt/voce-esta-preparado.mp3',
  './assets/audio/en/luma-sports.mp3',
  './assets/audio/en/are-you-ready.mp3',
  './src/main.js',
  './src/core/track.js',
  './src/core/physics.js',
  './src/core/ai.js',
  './src/core/settings.js',
  './src/core/dynamicResolution.js',
  './src/core/i18n.js',
  './src/render/scene.js',
  './src/render/trackMesh.js',
  './src/render/carMesh.js',
  './src/render/cameraChase.js',
  './src/render/fx.js',
  './src/render/worldArt.js',
  './src/render/grassField.js',
  './src/render/pbrTextures.js',
  './src/render/foliageTextures.js',
  './src/audio/synthAudio.js',
  './src/audio/voiceIntro.js',
  './src/ui/minimap.js',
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
    fetch(event.request)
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
