import { SUNNY_VALLEY_TRACK, createTrack } from './core/track.js';
import {
  DEFAULT_CAR_CONFIG,
  createCarState,
  resetCarToTrack,
  speedToKmh,
  stepCarPhysics,
} from './core/physics.js';
import {
  computeRaceStandings,
  createBotRacers,
  resolveCarCollisions,
  stepBotRacer,
} from './core/ai.js';
import {
  CAR_PRESETS,
  GRAPHICS_PRESETS,
  loadSettings,
  saveSettings,
} from './core/settings.js';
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

function formatRankTitle(rank) {
  if (rank === 1) return '🥇 1º Lugar — Campeão!';
  if (rank === 2) return '🥈 2º Lugar — Quase lá!';
  if (rank === 3) return '🥉 3º Lugar — Pódio!';
  return '🏁 4º Lugar — Bora revanche!';
}

// DOM Elements
const canvas = document.getElementById('game-canvas');
const hudTop = document.getElementById('hud-top');
const hudBottom = document.getElementById('hud-bottom');
const posValueEl = document.getElementById('hud-pos-value');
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
const finishRankEl = document.getElementById('finish-rank-title');
const finishTotalEl = document.getElementById('finish-total-time');
const finishBestEl = document.getElementById('finish-best-lap');
const btnStart = document.getElementById('btn-start');
const btnRestart = document.getElementById('btn-restart');
const btnOpenSettings = document.getElementById('btn-open-settings');
const selectedCarNameEl = document.getElementById('selected-car-name');

// Load persisted player customization & graphics settings
let settings = loadSettings();

// Initialize pure track & Three.js scene
const track = createTrack(SUNNY_VALLEY_TRACK);
const { renderer, scene, camera, updateWorld, applyGraphicsPreset } = createGameScene(canvas, track);
applyGraphicsPreset(GRAPHICS_PRESETS[settings.graphics]);

const trackMesh = buildTrackMesh(track);
scene.add(trackMesh);

const initialCarSpec = CAR_PRESETS[settings.carPreset];
const carMesh = createCarMesh({
  primaryColor: initialCarSpec.primaryColor,
  accentColor: initialCarSpec.accentColor,
});
scene.add(carMesh.root);

// Spawn 3 charismatic AI rival cars in 3D
let bots = createBotRacers(track);
const botMeshes = bots.map((b) => {
  const m = createCarMesh({ primaryColor: b.primaryColor, accentColor: b.accentColor });
  m.syncFromState(b);
  scene.add(m.root);
  return m;
});

const carFx = createCarEffects(scene);
const cameraChase = createCameraChase(camera);

let carState = createCarState(track);
let raceActive = false;
let raceStartedOnce = false;

carMesh.syncFromState(carState);
cameraChase.snap(carState);
updateWorld(0, carState.x, carState.z);

// --- Customization & Settings UI Sync ---
function syncSettingsUI() {
  const carSpec = CAR_PRESETS[settings.carPreset];
  selectedCarNameEl.textContent = carSpec.name;
  carMesh.setColors(carSpec.primaryColor, carSpec.accentColor);
  applyGraphicsPreset(GRAPHICS_PRESETS[settings.graphics]);

  document.querySelectorAll('#car-color-picker .swatch').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.car === settings.carPreset);
  });
  document.querySelectorAll('#difficulty-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.difficulty === settings.difficulty);
  });
  document.querySelectorAll('#graphics-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.graphics === settings.graphics);
  });
}

document.getElementById('car-color-picker').addEventListener('click', (e) => {
  const btn = e.target.closest('.swatch');
  if (!btn || !CAR_PRESETS[btn.dataset.car]) return;
  settings = saveSettings({ ...settings, carPreset: btn.dataset.car });
  syncSettingsUI();
});

document.getElementById('difficulty-picker').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.difficulty) return;
  settings = saveSettings({ ...settings, difficulty: btn.dataset.difficulty });
  syncSettingsUI();
});

document.getElementById('graphics-picker').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.graphics) return;
  settings = saveSettings({ ...settings, graphics: btn.dataset.graphics });
  syncSettingsUI();
});

syncSettingsUI();

// Keyboard input state
const input = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  drift: false,
};

function clearInputs() {
  input.forward = false;
  input.backward = false;
  input.left = false;
  input.right = false;
  input.drift = false;
}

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
  if (e.code === 'Escape' && raceStartedOnce && !carState.finished) {
    if (raceActive) {
      openSettingsPause();
    } else {
      resumeRace();
    }
  }
});

window.addEventListener('keyup', (e) => {
  setKey(e.code, false);
});

window.addEventListener('blur', clearInputs);

function startNewRace() {
  carState = createCarState(track);
  bots = createBotRacers(track);
  carMesh.syncFromState(carState);
  bots.forEach((b, i) => botMeshes[i].syncFromState(b));
  cameraChase.snap(carState);

  raceActive = true;
  raceStartedOnce = true;
  btnStart.textContent = '🏁 LARGAR AGORA!';

  startOverlay.classList.add('hidden');
  finishOverlay.classList.add('hidden');
  hudTop.classList.remove('hud-hidden');
  hudBottom.classList.remove('hud-hidden');
  wrongWayBanner.classList.add('hidden');
  driftBadgeEl.classList.add('hidden');
}

function openSettingsPause() {
  raceActive = false;
  clearInputs();
  btnStart.textContent = '▶️ CONTINUAR CORRIDA';
  startOverlay.classList.remove('hidden');
}

function resumeRace() {
  raceActive = true;
  startOverlay.classList.add('hidden');
  hudTop.classList.remove('hud-hidden');
  hudBottom.classList.remove('hud-hidden');
}

btnStart.addEventListener('click', () => {
  if (raceStartedOnce && !carState.finished) {
    resumeRace();
  } else {
    startNewRace();
  }
});
btnRestart.addEventListener('click', startNewRace);
btnOpenSettings.addEventListener('click', openSettingsPause);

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
      for (const bot of bots) {
        stepBotRacer(bot, carState, track, FIXED_DT, settings.difficulty);
      }
      resolveCarCollisions(carState, bots);
      accumulator -= FIXED_DT;
    }

    carMesh.syncFromState(carState);
    bots.forEach((b, i) => botMeshes[i].syncFromState(b));
    carFx.update(frameDt, carState);
    cameraChase.update(carState, frameDt, DEFAULT_CAR_CONFIG.maxSpeed);
    updateWorld(frameDt, carState.x, carState.z);

    // Standings & HUD update
    const { playerRank } = computeRaceStandings(carState, bots);
    posValueEl.textContent = `${playerRank}º / ${bots.length + 1}`;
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
      finishRankEl.textContent = formatRankTitle(playerRank);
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
