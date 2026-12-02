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
import { createSynthAudio } from './audio/synthAudio.js';
import { createMinimap } from './ui/minimap.js';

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
const fpsValueEl = document.getElementById('hud-fps-value');
const speedValueEl = document.getElementById('hud-speed-value');
const speedometerEl = document.getElementById('hud-speedometer');
const turboFillEl = document.getElementById('hud-turbo-fill');
const turboLabelEl = document.getElementById('hud-turbo-label');
const driftBadgeEl = document.getElementById('drift-status-badge');
const wrongWayBanner = document.getElementById('wrong-way-banner');
const countdownBanner = document.getElementById('countdown-banner');
const takedownBanner = document.getElementById('takedown-banner');

const startOverlay = document.getElementById('start-overlay');
const finishOverlay = document.getElementById('finish-overlay');
const finishRankEl = document.getElementById('finish-rank-title');
const finishTotalEl = document.getElementById('finish-total-time');
const finishBestEl = document.getElementById('finish-best-lap');
const btnStart = document.getElementById('btn-start');
const btnRestart = document.getElementById('btn-restart');
const btnOpenSettings = document.getElementById('btn-open-settings');
const btnToggleSound = document.getElementById('btn-toggle-sound');
const selectedCarNameEl = document.getElementById('selected-car-name');
const selectedGraphicsLabelEl = document.getElementById('selected-graphics-label');

// Load persisted player customization & graphics settings
let settings = loadSettings();

// Initialize pure track, Three.js scene, and WebAudio synth
const track = createTrack(SUNNY_VALLEY_TRACK);
const { scene, camera, updateWorld, applyGraphicsPreset, renderFrame } = createGameScene(canvas, track);
const audio = createSynthAudio();
audio.setEnabled(settings.soundEnabled);

const trackMesh = buildTrackMesh(track);
scene.add(trackMesh);
applyGraphicsPreset(GRAPHICS_PRESETS[settings.graphics], trackMesh);

const minimapCanvas = document.getElementById('hud-minimap');
const minimap = minimapCanvas ? createMinimap(minimapCanvas, track) : null;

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
let countdownTimer = 0;
let lastCountdownInt = 0;
let takedownBannerTimer = 0;
let carBumpCooldown = 0;

carMesh.syncFromState(carState);
cameraChase.snap(carState);
updateWorld(0, carState.x, carState.z);

// --- Customization & Settings UI Sync ---
function syncSettingsUI() {
  const carSpec = CAR_PRESETS[settings.carPreset];
  const gfxSpec = GRAPHICS_PRESETS[settings.graphics];

  selectedCarNameEl.textContent = carSpec.name;
  selectedGraphicsLabelEl.textContent = gfxSpec.label;
  carMesh.setColors(carSpec.primaryColor, carSpec.accentColor);
  applyGraphicsPreset(gfxSpec, trackMesh);
  audio.setEnabled(settings.soundEnabled);
  btnToggleSound.textContent = settings.soundEnabled ? '🔊' : '🔇';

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

btnToggleSound.addEventListener('click', () => {
  audio.unlock();
  settings = saveSettings({ ...settings, soundEnabled: !settings.soundEnabled });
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

  if (raceActive && countdownTimer <= 0 && e.code === 'KeyR') {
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
  audio.unlock();
  carState = createCarState(track);
  bots = createBotRacers(track);
  carMesh.syncFromState(carState);
  bots.forEach((b, i) => botMeshes[i].syncFromState(b));
  cameraChase.snap(carState);

  raceActive = true;
  raceStartedOnce = true;
  countdownTimer = 2.4; // Crisp 3-2-1-JÁ! countdown
  lastCountdownInt = 4;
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
  countdownBanner.classList.add('hidden');
  btnStart.textContent = '▶️ CONTINUAR CORRIDA';
  startOverlay.classList.remove('hidden');
}

function resumeRace() {
  audio.unlock();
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

// Fixed-timestep simulation loop + live FPS meter
const FIXED_DT = 1 / 60;
let accumulator = 0;
let lastTimestamp = performance.now();
let fpsFrames = 0;
let fpsAccum = 0;

function renderLoop(now) {
  const frameDt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;

  // FPS counter updated every 0.4s
  fpsFrames += 1;
  fpsAccum += frameDt;
  if (fpsAccum >= 0.4) {
    fpsValueEl.textContent = String(Math.round(fpsFrames / fpsAccum));
    fpsFrames = 0;
    fpsAccum = 0;
  }

  if (raceActive) {
    // Handle 3-2-1-JÁ! countdown before unlocking throttle
    if (countdownTimer > 0) {
      countdownTimer = Math.max(0, countdownTimer - frameDt);
      const stepNum = Math.ceil(countdownTimer / 0.8);
      if (stepNum !== lastCountdownInt && stepNum > 0) {
        lastCountdownInt = stepNum;
        countdownBanner.textContent = String(stepNum);
        countdownBanner.classList.remove('hidden', 'go');
        audio.playCountdownBeep(false);
      } else if (countdownTimer === 0) {
        countdownBanner.textContent = 'JÁ!';
        countdownBanner.classList.remove('hidden');
        countdownBanner.classList.add('go');
        audio.playCountdownBeep(true);
        setTimeout(() => countdownBanner.classList.add('hidden'), 550);
      }
      updateWorld(frameDt, carState.x, carState.z);
      cameraChase.update(carState, frameDt, DEFAULT_CAR_CONFIG.maxSpeed);
      audio.update(carState, false);
    } else {
      if (takedownBannerTimer > 0) {
        takedownBannerTimer = Math.max(0, takedownBannerTimer - frameDt);
        if (takedownBannerTimer === 0) takedownBanner.classList.add('hidden');
      }
      if (carBumpCooldown > 0) {
        carBumpCooldown = Math.max(0, carBumpCooldown - frameDt);
      }

      accumulator += frameDt;
      while (accumulator >= FIXED_DT) {
        stepCarPhysics(carState, input, track, FIXED_DT, DEFAULT_CAR_CONFIG);
        for (const bot of bots) {
          stepBotRacer(bot, carState, track, FIXED_DT, settings.difficulty);
        }
        const collision = resolveCarCollisions(carState, bots, track);
        if (collision.takedowns.length > 0) {
          for (const td of collision.takedowns) {
            carFx.triggerExplosion(td.x, td.y, td.z);
            audio.playTakedown();
            takedownBanner.textContent = `💥 TAKEDOWN! ${td.bot.name.toUpperCase()} DESTRUÍDO!`;
            takedownBanner.classList.remove('hidden');
            takedownBannerTimer = 1.8;
          }
        } else if (collision.bumped && carBumpCooldown === 0) {
          audio.playWallBump(0.55);
          carBumpCooldown = 0.22;
        }
        accumulator -= FIXED_DT;
      }

      carMesh.syncFromState(carState);
      bots.forEach((b, i) => botMeshes[i].syncFromState(b));
      carFx.update(frameDt, carState);
      cameraChase.update(carState, frameDt, DEFAULT_CAR_CONFIG.maxSpeed);
      updateWorld(frameDt, carState.x, carState.z);
      audio.update(carState, true);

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
        turboLabelEl.textContent = carState.counterSteering
          ? '🔥 CONTRA-ESTERÇO!'
          : carState.driftLevel >= 2
            ? '⚡ SUPER DRIFT!'
            : '🔥 DRIFT CHARGING';
        driftBadgeEl.textContent = carState.counterSteering
          ? '🔥 DRIFT PERFEITO! (CONTRA-ESTERÇO)'
          : carState.driftLevel >= 2
            ? '⚡ SUPER DRIFT! ALINHE PARA TURBO!'
            : '🔥 DRIFT!';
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
        audio.update(carState, false);
        audio.playVictoryFanfare();
        driftBadgeEl.classList.add('hidden');
        finishRankEl.textContent = formatRankTitle(playerRank);
        finishTotalEl.textContent = formatTime(carState.totalTime);
        finishBestEl.textContent = formatTime(carState.bestLapTime ?? carState.totalTime);
        finishOverlay.classList.remove('hidden');
      }
    }
  } else {
    updateWorld(frameDt, carState.x, carState.z);
    cameraChase.update(carState, frameDt, DEFAULT_CAR_CONFIG.maxSpeed);
    audio.update(carState, false);
  }

  if (trackMesh.userData.updateAnimations) {
    trackMesh.userData.updateAnimations(frameDt);
  }
  if (minimap && raceActive) {
    const carColor = CAR_PRESETS[settings.carPreset]?.primaryColor || '#38bdf8';
    minimap.draw(carState, bots, carColor);
  }

  renderFrame();
  requestAnimationFrame(renderLoop);
}

requestAnimationFrame(renderLoop);
