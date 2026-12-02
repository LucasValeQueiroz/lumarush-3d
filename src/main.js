import { SUNNY_VALLEY_TRACK, createTrack } from './core/track.js';
import {
  DEFAULT_CAR_CONFIG,
  createCarState,
  resetCarToTrack,
  speedToKmh,
  stepCarPhysics,
} from './core/physics.js';
import { createGameScene } from './render/scene.js';
import { buildTrackMesh } from './render/trackMesh.js';
import { createCarMesh } from './render/carMesh.js';
import { createCameraChase } from './render/cameraChase.js';
import { createCarEffects } from './render/fx.js';

function formatTime(seconds) {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

const canvas = document.getElementById('game-canvas');
const hudTop = document.getElementById('hud-top');
const hudBottom = document.getElementById('hud-bottom');
const lapValueEl = document.getElementById('hud-lap-value');
const timeValueEl = document.getElementById('hud-time-value');
const speedValueEl = document.getElementById('hud-speed-value');
const speedometerEl = document.getElementById('hud-speedometer');
const turboFillEl = document.getElementById('hud-turbo-fill');
const turboLabelEl = document.getElementById('hud-turbo-label');
const driftBadgeEl = document.getElementById('drift-status-badge');
const wrongWayBanner = document.getElementById('wrong-way-banner');

const startOverlay = document.getElementById('start-overlay');
const finishOverlay = document.getElementById('finish-overlay');
const finishTotalEl = document.getElementById('finish-total-time');
const finishBestEl = document.getElementById('finish-best-lap');
const btnStart = document.getElementById('btn-start');
const btnRestart = document.getElementById('btn-restart');

// Initialize pure track & Three.js scene
const track = createTrack(SUNNY_VALLEY_TRACK);
const { renderer, scene, camera, updateWorld } = createGameScene(canvas, track);

const trackMesh = buildTrackMesh(track);
scene.add(trackMesh);

const carMesh = createCarMesh({ primaryColor: '#2563eb', accentColor: '#fbbf24' });
scene.add(carMesh.root);

const carFx = createCarEffects(scene);
const cameraChase = createCameraChase(camera);

let carState = createCarState(track);
let raceActive = false;

carMesh.syncFromState(carState);
cameraChase.snap(carState);
updateWorld(0, carState.x, carState.z);

// Keyboard input state
const input = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  drift: false,
};

function setKey(code, pressed) {
  if (code === 'KeyW' || code === 'ArrowUp') input.forward = pressed;
  if (code === 'KeyS' || code === 'ArrowDown') input.backward = pressed;
  if (code === 'KeyA' || code === 'ArrowLeft') input.left = pressed;
  if (code === 'KeyD' || code === 'ArrowRight') input.right = pressed;
  if (code === 'Space') input.drift = pressed;
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  setKey(e.code, true);

  if (raceActive && e.code === 'KeyR') {
    resetCarToTrack(carState, track);
    cameraChase.snap(carState);
  }
  if (e.code === 'KeyC') {
    cameraChase.toggleMode();
  }
});

window.addEventListener('keyup', (e) => {
  setKey(e.code, false);
});

window.addEventListener('blur', () => {
  input.forward = false;
  input.backward = false;
  input.left = false;
  input.right = false;
  input.drift = false;
});

function startRace() {
  carState = createCarState(track);
  carMesh.syncFromState(carState);
  cameraChase.snap(carState);
  raceActive = true;

  startOverlay.classList.add('hidden');
  finishOverlay.classList.add('hidden');
  hudTop.classList.remove('hud-hidden');
  hudBottom.classList.remove('hud-hidden');
  wrongWayBanner.classList.add('hidden');
  driftBadgeEl.classList.add('hidden');
}

btnStart.addEventListener('click', startRace);
btnRestart.addEventListener('click', startRace);

// Fixed-timestep simulation loop
const FIXED_DT = 1 / 60;
let accumulator = 0;
let lastTimestamp = performance.now();

function renderLoop(now) {
  const frameDt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;

  if (raceActive) {
    accumulator += frameDt;
    while (accumulator >= FIXED_DT) {
      stepCarPhysics(carState, input, track, FIXED_DT, DEFAULT_CAR_CONFIG);
      accumulator -= FIXED_DT;
    }

    carMesh.syncFromState(carState);
    carFx.update(frameDt, carState);
    cameraChase.update(carState, frameDt, DEFAULT_CAR_CONFIG.maxSpeed);
    updateWorld(frameDt, carState.x, carState.z);

    // Update HUD
    speedValueEl.textContent = String(speedToKmh(carState.speed));
    speedometerEl.classList.toggle('boosting', carState.boostActive);
    lapValueEl.textContent = `${carState.lap} / ${carState.totalLaps}`;
    timeValueEl.textContent = formatTime(carState.totalTime);
    wrongWayBanner.classList.toggle('hidden', !carState.wrongWay);

    // Drift / Mini-Turbo HUD bar & badge
    if (carState.boostActive) {
      const pct = carState.boostDuration > 0
        ? Math.round((carState.boostTimer / carState.boostDuration) * 100)
        : 100;
      turboFillEl.style.width = `${pct}%`;
      turboFillEl.classList.add('level-2');
      turboLabelEl.textContent = '⚡ MINI-TURBO!';
      driftBadgeEl.textContent = '⚡ MINI-TURBO!';
      driftBadgeEl.classList.remove('hidden');
      driftBadgeEl.classList.add('turbo-active');
    } else if (carState.drifting) {
      turboFillEl.style.width = `${Math.round(carState.driftCharge)}%`;
      turboFillEl.classList.toggle('level-2', carState.driftLevel >= 2);
      turboLabelEl.textContent = carState.driftLevel >= 2 ? '⚡ SUPER DRIFT!' : '🔥 DRIFT CHARGING';
      driftBadgeEl.textContent = carState.driftLevel >= 2 ? '⚡ SOLTE SPACE: SUPER TURBO!' : '🔥 DRIFT!';
      driftBadgeEl.classList.remove('hidden');
      driftBadgeEl.classList.remove('turbo-active');
    } else {
      turboFillEl.style.width = '0%';
      turboFillEl.classList.remove('level-2');
      turboLabelEl.textContent = 'DRIFT TURBO (SPACE)';
      driftBadgeEl.classList.add('hidden');
      driftBadgeEl.classList.remove('turbo-active');
    }

    if (carState.finished) {
      raceActive = false;
      driftBadgeEl.classList.add('hidden');
      finishTotalEl.textContent = formatTime(carState.totalTime);
      finishBestEl.textContent = formatTime(carState.bestLapTime ?? carState.totalTime);
      finishOverlay.classList.remove('hidden');
    }
  } else {
    updateWorld(frameDt, carState.x, carState.z);
    cameraChase.update(carState, frameDt, DEFAULT_CAR_CONFIG.maxSpeed);
  }

  renderer.render(scene, camera);
  requestAnimationFrame(renderLoop);
}

requestAnimationFrame(renderLoop);
