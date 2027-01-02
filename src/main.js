import { SUNNY_VALLEY_TRACK, createTrack } from './core/track.js';
import {
  DEFAULT_CAR_CONFIG,
  createCarState,
  resetCarToTrack,
  speedToKmh,
  formatDisplaySpeed,
  createDriftComboState,
  stepDriftScoreCombo,
  computeSteeringAssistAxis,
  stepCarPhysics,
  triggerLaunchControl,
  computeLaunchGaugeState,
  computeTelemetryDisplay,
  computeActiveAeroState,
  computeTireThermalGrip,
} from './core/physics.js';
import {
  computeAutopilotInput,
  buildLiveScoreboardRows,
  computeRaceTelemetrySummary,
} from './core/autopilot.js';
import {
  applySlipstreamDrafting,
  computeSlipstreamVisualState,
  computeRivalProximityArrows,
  computeRaceStandings,
  createBotRacers,
  resolveCarCollisions,
  resolvePlayerVsPlayerCollision,
  stepBotRacer,
} from './core/ai.js';
import {
  CAR_PRESETS,
  GRAPHICS_PRESETS,
  RESOLUTION_PRESETS,
  RENDER_DISTANCE_PRESETS,
  MOBILE_STEER_MODES,
  FPS_CAP_PRESETS,
  WHEEL_FINISH_PRESETS,
  TOUCH_OPACITY_PRESETS,
  TOUCH_SCALE_PRESETS,
  AUDIO_VOLUME_PRESETS,
  computeMinFrameIntervalMs,
  WEATHER_PRESETS,
  SETTINGS_STORAGE_KEY,
  loadSettings,
  saveSettings,
} from './core/settings.js';
import { getStrings, getVoiceTracks } from './core/i18n.js';
import {
  createAmiltonRadio,
  getStoryBriefing,
  sanitizePilotName,
} from './core/storyManager.js';
import {
  createVehicleLightsState,
  toggleLeftTurn,
  toggleRightTurn,
  toggleHazard,
  cycleHeadlights,
  stepVehicleLights,
  computeEnvironmentLightRig,
} from './core/vehicleLights.js';
import { sampleDynamicWeather } from './core/dynamicWeather.js';
import { createSectorDeltaTracker, detectFinalLapTransition } from './core/checkpointFx.js';
import { createGameScene } from './render/scene.js';
import { createWindshieldRainOverlay } from './render/windshieldRain.js';
import { buildTrackMesh } from './render/trackMesh.js';
import { createCarMesh } from './render/carMesh.js';
import { createGhostCarRenderer } from './render/ghostCar.js';
import {
  createGhostRecorder,
  loadBestGhost,
  saveBestGhost,
  formatGhostTime,
  computeLiveGhostDelta,
} from './core/ghostReplay.js';
import {
  awardRaceXp,
  computeLevelFromXp,
  createCloudLeaderboardSync,
  decodeGhostShareCode,
  encodeGhostShareCode,
  getLeaderboardEntries,
  loadPilotProfile,
  savePilotProfile,
  submitVerifiedLap,
} from './core/onlineLeaderboard.js';
import {
  getDailyChallenge,
  getUnlockedLiveries,
  recordDailyChallengeResult,
} from './core/dailyChallenge.js';
import { createCameraChase } from './render/cameraChase.js';
import { createCarEffects } from './render/fx.js';
import { createCarAudioEngine, computeGearAndRpm, computeRivalDopplerWhoosh } from './audio/carAudioEngine.js';
import { createVoiceIntroPlayer } from './audio/voiceIntro.js';
import { createMinimap } from './ui/minimap.js';
import { createLanClient } from './net/lanClient.js';
import { createOnlineRoomClient } from './net/onlineRoomClient.js';
import { createGamepadManager, mergeDriveInput } from './input/gamepadInput.js';
import {
  createTiltSteerController,
  createHapticsController,
  createVirtualWheelController,
  toggleFullscreenLandscape,
  computeMobilePedalVisualState,
} from './input/mobileControls.js';
import {
  createDynamicResolutionGovernor,
  detectRecommendedGraphicsPreset,
} from './core/dynamicResolution.js';
import {
  detectPlatformProfile,
  getGraphicsPresetDisplayLabel,
  resolveEffectiveGraphicsPreset,
  computeSteerFromTouchZone,
} from './core/platform.js';

// Register PWA Service Worker for offline installability
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

function formatTime(seconds) {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function formatRankTitle(rank, label = '') {
  const prefix = label ? `${label}: ` : '';
  if (rank === 1) return `🥇 ${prefix}1º Lugar — Campeão!`;
  if (rank === 2) return `🥈 ${prefix}2º Lugar — Quase lá!`;
  if (rank === 3) return `🥉 ${prefix}3º Lugar — Pódio!`;
  return `🏁 ${prefix}${rank}º Lugar — Bora revanche!`;
}

// DOM Elements
const gameRoot = document.getElementById('game-root');
const bootSplashEl = document.getElementById('boot-splash');
const bootSplashFillEl = document.getElementById('boot-splash-fill');
const bootSplashStatusEl = document.getElementById('boot-splash-status');
const canvas = document.getElementById('game-canvas');
const hudTop = document.getElementById('hud-top');
const hudBottom = document.getElementById('hud-bottom');
const posValueEl = document.getElementById('hud-pos-value');
const lapValueEl = document.getElementById('hud-lap-value');
const timeValueEl = document.getElementById('hud-time-value');
const fpsValueEl = document.getElementById('hud-fps-value');
const speedValueEl = document.getElementById('hud-speed-value');
const gearBadgeEl = document.getElementById('hud-gear-badge');
const rpmFillEl = document.getElementById('hud-rpm-fill');
const speedLinesEl = document.getElementById('speed-lines-overlay');
const speedometerEl = document.getElementById('hud-speedometer');
const turboFillEl = document.getElementById('hud-turbo-fill');
const turboLabelEl = document.getElementById('hud-turbo-label');
const driftBadgeEl = document.getElementById('drift-status-badge');
const wrongWayBanner = document.getElementById('wrong-way-banner');
const countdownBanner = document.getElementById('countdown-banner');
const takedownBanner = document.getElementById('takedown-banner');
const voiceIntroOverlay = document.getElementById('voice-intro-overlay');
const voiceIntroText = document.getElementById('voice-intro-text');
const voiceIntroSkip = document.getElementById('voice-intro-skip');
const splitDivider = document.getElementById('split-divider');
const hudP2Panel = document.getElementById('hud-p2-panel');
const hudP2Pos = document.getElementById('hud-p2-pos');
const hudP2Lap = document.getElementById('hud-p2-lap');
const hudP2Speed = document.getElementById('hud-p2-speed');
const touchControlsEl = document.getElementById('touch-controls');

const startOverlay = document.getElementById('start-overlay');
const finishOverlay = document.getElementById('finish-overlay');
const finishRankEl = document.getElementById('finish-rank-title');
const finishTotalEl = document.getElementById('finish-total-time');
const finishBestEl = document.getElementById('finish-best-lap');
const finishLeaderboardEl = document.getElementById('finish-leaderboard');
const finishLiveStatusEl = document.getElementById('finish-live-status');
const btnFinishToggle = document.getElementById('btn-finish-toggle');
const btnStart = document.getElementById('btn-start');
const btnRestartRace = document.getElementById('btn-restart-race');
const btnLanStart = document.getElementById('btn-lan-start');
const btnRestart = document.getElementById('btn-restart');
const btnOpenSettings = document.getElementById('btn-open-settings');
const btnToggleCamera = document.getElementById('btn-toggle-camera');
const btnToggleSound = document.getElementById('btn-toggle-sound');
const touchSteerPadEl = document.getElementById('touch-steer-pad');
const touchBtnGasEl = document.getElementById('touch-btn-gas');
const mobileCarActionsEl = document.getElementById('mobile-car-actions');
const mobileActLeftBtn = mobileCarActionsEl?.querySelector('[data-car-action="turn-left"]') || null;
const mobileActRightBtn = mobileCarActionsEl?.querySelector('[data-car-action="turn-right"]') || null;
const mobileActHazardBtn = mobileCarActionsEl?.querySelector('[data-car-action="hazard"]') || null;
const mobileActHeadlightBtn = mobileCarActionsEl?.querySelector('[data-car-action="headlights"]') || null;
const mobileActSteerBtn = document.getElementById('mobile-act-steer-mode');
const touchTiltGaugeEl = document.getElementById('touch-tilt-gauge');
const tiltGaugeDotEl = document.getElementById('tilt-gauge-dot');
const photoModeHintEl = document.getElementById('photo-mode-hint');
const btnPhotoExit = document.getElementById('btn-photo-exit');
const btnPreviewVoice = document.getElementById('btn-preview-voice');
const btnInstallApp = document.getElementById('btn-install-app');
const lanStatusPill = document.getElementById('lan-status-pill');
const gamepadStatusPill = document.getElementById('gamepad-status-pill');
const uiBadgeEl = document.getElementById('ui-badge');
const uiSubtitleEl = document.getElementById('ui-subtitle');
const selectedCarNameEl = document.getElementById('selected-car-name');
const selectedGraphicsLabelEl = document.getElementById('selected-graphics-label');
const selectedResolutionLabelEl = document.getElementById('selected-resolution-label');
const selectedDistanceLabelEl = document.getElementById('selected-distance-label');
const hudIndLeftEl = document.getElementById('hud-ind-left');
const hudIndRightEl = document.getElementById('hud-ind-right');
const hudIndHeadlightEl = document.getElementById('hud-ind-headlight');
const vehicleLights = createVehicleLightsState();
const pilotNameRow = document.getElementById('pilot-name-row');
const pilotNameInput = document.getElementById('pilot-name-input');
const playersRow = document.getElementById('players-row');
const storyBriefingOverlay = document.getElementById('story-briefing-overlay');
const storySpeakerNameEl = document.getElementById('story-speaker-name');
const storySpeakerRoleEl = document.getElementById('story-speaker-role');
const storyDialogueTextEl = document.getElementById('story-dialogue-text');
const storyStepIndicatorEl = document.getElementById('story-step-indicator');
const storyBtnNext = document.getElementById('story-btn-next');
const storyBtnSkip = document.getElementById('story-btn-skip');
const amiltonRadioToast = document.getElementById('amilton-radio-toast');
const amiltonRadioText = document.getElementById('amilton-radio-text');

// Load persisted player customization & graphics settings
const hasSavedSettings = (() => {
  try {
    return Boolean(window.localStorage?.getItem(SETTINGS_STORAGE_KEY));
  } catch {
    return false;
  }
})();
let settings = loadSettings();

const urlSearchParams = new URLSearchParams(window.location.search || '');
const platformProfile = detectPlatformProfile({
  forceMobile: urlSearchParams.get('mobile') === '1',
  userAgent: navigator.userAgent || '',
  isCapacitorNative: Boolean(window.Capacitor?.isNativePlatform?.()),
  hasAndroidGameBridge: Boolean(window.AndroidGameBridge),
  androidGameMode: window.__ANDROID_GAME_MODE__,
  coarsePointer: Boolean(window.matchMedia?.('(pointer: coarse)')?.matches),
  maxTouchPoints: navigator.maxTouchPoints || 0,
  screenWidth: window.screen?.width || window.innerWidth,
  screenHeight: window.screen?.height || window.innerHeight,
});
const isMobilePlatform = platformProfile.isMobile;
document.body.classList.toggle('platform-mobile', isMobilePlatform);
document.body.classList.toggle('platform-desktop', !isMobilePlatform);

// Initialize pure track, Three.js scene (with mobile engine profile when on phone), and WebAudio synth
const track = createTrack(SUNNY_VALLEY_TRACK);
const {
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
} = createGameScene(canvas, track, { isMobile: isMobilePlatform });

function triggerHaptic(ms = 18) {
  if (!isMobilePlatform) return;
  try {
    navigator.vibrate?.(ms);
  } catch {
    // Ignore unsupported vibration API
  }
}

// Auto-detect an optimal starting preset on first boot (never overrides user's saved choice)
if (!hasSavedSettings) {
  let gpuRendererString = '';
  try {
    const gl = renderer?.getContext?.();
    const dbg = gl?.getExtension?.('WEBGL_debug_renderer_info');
    if (gl && dbg) {
      gpuRendererString = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    }
  } catch {
    // Ignore restricted WebGL debug extension
  }
  settings.graphics = detectRecommendedGraphicsPreset({
    isMobile: isMobilePlatform,
    hardwareConcurrency: navigator.hardwareConcurrency,
    deviceMemory: navigator.deviceMemory,
    maxTextureSize: renderer?.capabilities?.maxTextureSize,
    rendererString: gpuRendererString,
  });
}
if (isMobilePlatform) {
  settings.players = 1;
  settings.resolutionScale = '100';
}

let drsGovernor = createDynamicResolutionGovernor(
  isMobilePlatform
    ? { minScale: 0.74, highFrameMs: 17.5, lowFrameMs: 11.0, downHoldSec: 0.85, upHoldSec: 2.0 }
    : {},
);

function applyAndroidGameMode(mode) {
  if (mode === 'performance') {
    drsGovernor = createDynamicResolutionGovernor({ minScale: 0.88, highFrameMs: 21.0, lowFrameMs: 16.0 });
    setDynamicResolutionScale(1.0);
  } else if (mode === 'battery') {
    drsGovernor = createDynamicResolutionGovernor({ minScale: 0.66, highFrameMs: 17.5, lowFrameMs: 13.0 });
  } else {
    drsGovernor = createDynamicResolutionGovernor({ minScale: 0.72 });
  }
}
if (window.__ANDROID_GAME_MODE__) {
  applyAndroidGameMode(window.__ANDROID_GAME_MODE__);
}
window.addEventListener('androidgamemode', (e) => applyAndroidGameMode(e.detail));

function notifyAndroidGameState(state) {
  try {
    window.AndroidGameBridge?.setGameState?.(state);
  } catch {
    // Web / desktop environments have no Android native bridge
  }
}
notifyAndroidGameState('menu');
const audio = createCarAudioEngine({ muted: !settings.soundEnabled });
const windshieldRain = createWindshieldRainOverlay(document.getElementById('cockpit-rain-canvas'));
const sectorDeltaTracker = createSectorDeltaTracker();
const sectorDeltaToastEl = document.getElementById('sector-delta-toast');
const launchControlHudEl = document.getElementById('launch-control-hud');
const launchControlLabelEl = document.getElementById('launch-control-label');
const launchControlFillEl = document.getElementById('launch-control-fill');
const telemetryHudEl = document.getElementById('telemetry-hud');
const telemetryGDotEl = document.getElementById('telemetry-g-dot');
const telemetryGValEl = document.getElementById('telemetry-g-val');
const telemetrySlipValEl = document.getElementById('telemetry-slip-val');
const telemetryAeroValEl = document.getElementById('telemetry-aero-val');
const telemetryTireValEl = document.getElementById('telemetry-tire-val');
const telemetryBrakeFillEl = document.getElementById('telemetry-brake-fill');
const ghostDeltaEl = document.getElementById('hud-ghost-delta');
let ghostDeltaAccum = 0;
const slipstreamPillEl = document.getElementById('slipstream-pill');
const proxLeftEl = document.getElementById('prox-left');
const proxRightEl = document.getElementById('prox-right');
let prevSlipstreamLocked = false;
let sectorDeltaTimer = 0;
const tiltSteerController = createTiltSteerController({ sensitivity: settings.tiltSensitivity });
const btnCalibrateTiltEl = document.getElementById('btn-calibrate-tilt');
let minFrameIntervalMs = computeMinFrameIntervalMs(settings.fpsCap);
const hapticsController = createHapticsController({ enabled: settings.hapticsEnabled });
const virtualWheelController = createVirtualWheelController({
  wheelEl: document.getElementById('touch-wheel-pad'),
  rimEl: document.getElementById('touch-wheel-rim'),
});
const gamepadManager = createGamepadManager({
  onStatusChange: ({ count }) => {
    if (!gamepadStatusPill) return;
    if (count > 0) {
      gamepadStatusPill.classList.remove('hidden');
      gamepadStatusPill.textContent =
        count > 1
          ? `🎮 ${count} Controles Conectados (J1 & J2)`
          : '🎮 Controle Conectado (RT/A Acelerar • B/RB Drift • Y Câmera • LB Buzina)';
    } else {
      gamepadStatusPill.classList.add('hidden');
    }
  },
});
let prevBoostActive = false;
let prevWallHit = false;
const voiceIntro = createVoiceIntroPlayer();
let introPlaying = false;
let storyBriefingActive = false;
let storyLines = [];
let storyLineIndex = 0;
let amiltonRadio = null;
let amiltonRadioTimer = 0;
let pendingLaunchCallout = false;
let lastTakedownRivalName = null;
let raceTopSpeedKmh = 0;
let raceTakedownCount = 0;
let raceDriftBoostCount = 0;
let prevTrackedLap = 1;
let driftCombo = createDriftComboState();

const trackMesh = buildTrackMesh(track, { isMobile: isMobilePlatform });
scene.add(trackMesh);
const initResSpec = RESOLUTION_PRESETS[settings.resolutionScale] || RESOLUTION_PRESETS['100'];
applyGraphicsPreset(resolveEffectiveGraphicsPreset(GRAPHICS_PRESETS[settings.graphics], isMobilePlatform), trackMesh, initResSpec.scale);

const minimapCanvas = document.getElementById('hud-minimap');
const minimap = minimapCanvas ? createMinimap(minimapCanvas, track) : null;

const initialCarSpec = CAR_PRESETS[settings.carPreset];
const carMesh = createCarMesh({
  primaryColor: initialCarSpec.primaryColor,
  accentColor: initialCarSpec.accentColor,
  isMobile: isMobilePlatform,
});
scene.add(carMesh.root);

// Translucent Holographic Ghost Car for Personal Best & Online Challenge Laps (O1/O2)
const ghostCar = createGhostCarRenderer(scene);
let activeGhost = null;
let selectedChallengeGhost = null;
let ghostRecorder = null;
let prevCompletedLaps = 0;
let raceScoredRecord = false;
let pilotProfile = loadPilotProfile(undefined, settings.playerName || 'Piloto');
const cloudSync = createCloudLeaderboardSync(window.LUMARUSH_CLOUD_CONFIG || null);
let rankingWeatherFilter = settings.weather === 'dynamic' ? 'sunny' : (settings.weather || 'sunny');
let dynamicWeatherElapsed = 0;
let dynamicWeatherSyncAcc = 0;

const btnOpenRanking = document.getElementById('btn-open-ranking');
const btnCloseRanking = document.getElementById('btn-close-ranking');
const rankingOverlay = document.getElementById('ranking-overlay');
const rankingTableBody = document.getElementById('ranking-table-body');
const rankingSyncPill = document.getElementById('ranking-sync-pill');
const rankingFeedback = document.getElementById('ranking-feedback');
const pilotCardName = document.getElementById('pilot-card-name');
const pilotCardLevel = document.getElementById('pilot-card-level');
const pilotXpFill = document.getElementById('pilot-xp-fill');
const pilotCardXp = document.getElementById('pilot-card-xp');
const pilotCardRaces = document.getElementById('pilot-card-races');
const btnExportGhost = document.getElementById('btn-export-ghost');
const btnImportGhost = document.getElementById('btn-import-ghost');
const dailyChallengeTitle = document.getElementById('daily-challenge-title');
const dailyChallengeMedal = document.getElementById('daily-challenge-medal');
const dailyChallengeTargets = document.getElementById('daily-challenge-targets');
const btnRunDaily = document.getElementById('btn-run-daily');
const unlockLiveriesList = document.getElementById('unlock-liveries-list');
let activeDailyChallenge = getDailyChallenge();
let equippedSpecialLivery = null;

function showRankingFeedback(msg) {
  if (!rankingFeedback) return;
  rankingFeedback.textContent = msg;
  rankingFeedback.classList.remove('hidden');
}

function renderRankingModal() {
  if (!rankingOverlay || !rankingTableBody) return;
  const activeName = sanitizePilotName(settings.playerName || pilotProfile.pilotName);
  pilotProfile.pilotName = activeName;
  const lvl = computeLevelFromXp(pilotProfile.xp);
  if (pilotCardName) pilotCardName.textContent = activeName;
  if (pilotCardLevel) pilotCardLevel.textContent = `Nv. ${lvl.level}`;
  if (pilotXpFill) {
    const pct = Math.min(100, Math.round((lvl.currentXp / Math.max(1, lvl.nextLevelXp)) * 100));
    pilotXpFill.style.width = `${pct}%`;
  }
  if (pilotCardXp) pilotCardXp.textContent = `${lvl.currentXp} / ${lvl.nextLevelXp} XP (Total: ${lvl.totalXp})`;
  if (pilotCardRaces) {
    pilotCardRaces.textContent = `${pilotProfile.racesCompleted} corridas • ${pilotProfile.wins} vitórias`;
  }
  if (rankingSyncPill) {
    rankingSyncPill.textContent = cloudSync.isConfigured ? '🌐 Cloud Sincronizado' : '📡 Modo Offline-First';
  }

  // Render Today's Deterministic Daily Challenge card (O4)
  activeDailyChallenge = getDailyChallenge();
  if (dailyChallengeTitle) {
    dailyChallengeTitle.textContent = `⚡ ${activeDailyChallenge.title} (${activeDailyChallenge.weatherLabel})`;
  }
  if (dailyChallengeTargets) {
    dailyChallengeTargets.textContent = `🥇 ${formatGhostTime(activeDailyChallenge.goldMs)} • 🥈 ${formatGhostTime(activeDailyChallenge.silverMs)} • 🥉 ${formatGhostTime(activeDailyChallenge.bronzeMs)}`;
  }
  if (dailyChallengeMedal) {
    const earned = pilotProfile.dailyMedals?.[activeDailyChallenge.dateKey];
    const badgeMap = { gold: '🥇 Ouro Conquistado!', silver: '🥈 Prata Conquistada!', bronze: '🥉 Bronze Conquistado!' };
    dailyChallengeMedal.textContent = badgeMap[earned] || '🎯 Sem medalha hoje';
  }

  // Render Unlockable Exclusive Luma701 GT-RS Liveries (O4)
  if (unlockLiveriesList) {
    const liveries = getUnlockedLiveries(pilotProfile);
    unlockLiveriesList.innerHTML = '';
    for (const liv of liveries) {
      const card = document.createElement('div');
      card.className = 'livery-card';
      const swatch = document.createElement('div');
      swatch.className = 'livery-swatch';
      swatch.style.background = `linear-gradient(120deg, ${liv.primaryColor} 65%, ${liv.accentColor} 100%)`;
      const nameEl = document.createElement('div');
      nameEl.style.fontWeight = '800';
      nameEl.textContent = liv.name;
      card.append(swatch, nameEl);

      if (liv.unlocked) {
        const btn = document.createElement('button');
        btn.type = 'button';
        const isEquipped = equippedSpecialLivery?.id === liv.id;
        btn.className = `btn-ghost-challenge${isEquipped ? ' active-ghost' : ''}`;
        btn.style.marginTop = '5px';
        btn.textContent = isEquipped ? '✅ Equipada' : '✨ Equipar';
        btn.addEventListener('click', () => {
          equippedSpecialLivery = liv;
          carMesh.setColors(liv.primaryColor, liv.accentColor);
          showRankingFeedback(`🎨 Pintura exclusiva "${liv.name}" aplicada no seu Luma701 GT-RS!`);
          renderRankingModal();
        });
        card.appendChild(btn);
      } else {
        const hint = document.createElement('div');
        hint.className = 'livery-hint';
        hint.textContent = `🔒 ${liv.unlockHint}`;
        card.appendChild(hint);
      }
      unlockLiveriesList.appendChild(card);
    }
  }

  document.querySelectorAll('#ranking-weather-tabs .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.rankWeather === rankingWeatherFilter);
  });

  const entries = getLeaderboardEntries(track.id, rankingWeatherFilter);
  rankingTableBody.innerHTML = '';
  entries.forEach((entry, idx) => {
    const tr = document.createElement('tr');
    if (entry.pilotId === pilotProfile.pilotId) tr.className = 'ranking-row-self';
    const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}º`;
    const isSelected = Boolean(selectedChallengeGhost && entry.ghost && selectedChallengeGhost.checksum === entry.ghost.checksum);
    const tdRank = document.createElement('td');
    tdRank.textContent = medal;
    const tdName = document.createElement('td');
    tdName.textContent = entry.pilotName;
    const tdTime = document.createElement('td');
    tdTime.textContent = formatGhostTime(entry.lapTimeMs);
    const tdSpeed = document.createElement('td');
    tdSpeed.textContent = entry.peakKmh ? `${entry.peakKmh} km/h` : '—';
    const tdAct = document.createElement('td');
    if (entry.ghost) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `btn-ghost-challenge${isSelected ? ' active-ghost' : ''}`;
      b.textContent = isSelected ? '✅ Ativo' : '👻 Desafiar';
      b.addEventListener('click', () => {
        selectedChallengeGhost = entry.ghost;
        showRankingFeedback(`👻 Fantasma de ${entry.pilotName} (${formatGhostTime(entry.lapTimeMs)}) armado para a próxima corrida!`);
        renderRankingModal();
      });
      tdAct.appendChild(b);
    } else {
      tdAct.textContent = '—';
    }
    tr.append(tdRank, tdName, tdTime, tdSpeed, tdAct);
    rankingTableBody.appendChild(tr);
  });
}

btnOpenRanking?.addEventListener('click', () => {
  rankingWeatherFilter = settings.weather || 'sunny';
  rankingFeedback?.classList.add('hidden');
  renderRankingModal();
  startOverlay.classList.add('hidden');
  rankingOverlay?.classList.remove('hidden');
});

btnCloseRanking?.addEventListener('click', () => {
  rankingOverlay?.classList.add('hidden');
  if (!raceActive) startOverlay.classList.remove('hidden');
});

document.querySelectorAll('#ranking-weather-tabs .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    rankingWeatherFilter = btn.dataset.rankWeather || 'sunny';
    renderRankingModal();
  });
});

btnExportGhost?.addEventListener('click', async () => {
  const best = loadBestGhost(track.id, rankingWeatherFilter);
  if (!best) {
    showRankingFeedback('Complete 1 volta limpa neste clima para gerar seu Fantasma compartilhável!');
    return;
  }
  const code = encodeGhostShareCode(best);
  if (!code) return;
  try {
    await navigator.clipboard?.writeText(code);
    showRankingFeedback(`✅ Código do seu Fantasma (${formatGhostTime(best.lapTimeMs)}) copiado! Envie no WhatsApp/Discord.`);
  } catch {
    window.prompt('Copie o código do seu Fantasma (LUMA1):', code);
  }
});

btnImportGhost?.addEventListener('click', () => {
  const raw = window.prompt('Cole o código LUMA1:... do Fantasma de um amigo:');
  if (!raw) return;
  const res = decodeGhostShareCode(raw);
  if (!res.valid || !res.ghost) {
    showRankingFeedback(`⚠️ Código inválido ou rejeitado pelo anti-cheat (${res.reason}).`);
    return;
  }
  submitVerifiedLap(res.ghost, {
    pilotId: `friend-${(res.ghost.pilotName || 'amigo').toLowerCase().replace(/[^a-z0-9]/g, '')}`,
    source: 'friend',
  });
  selectedChallengeGhost = res.ghost;
  rankingWeatherFilter = res.ghost.weather || rankingWeatherFilter;
  renderRankingModal();
  showRankingFeedback(`👻 Fantasma de ${res.ghost.pilotName} (${formatGhostTime(res.ghost.lapTimeMs)}) importado e armado!`);
});

// Player 2 sculpted coupe (Desktop 2-Player Split-Screen only — skipped on mobile to save GPU/VRAM!)
const carMeshP2 = isMobilePlatform
  ? null
  : createCarMesh({ primaryColor: '#ff5c77', accentColor: '#fef08a' });
if (carMeshP2) {
  if (carMeshP2) carMeshP2.root.visible = false;
  scene.add(carMeshP2.root);
}

// PWA Install Prompt ("Baixar / Instalar App" on Windows/Chrome/Edge/Android)
let deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  btnInstallApp?.classList.remove('hidden');
});
btnInstallApp?.addEventListener('click', async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  btnInstallApp.classList.add('hidden');
});

// Zero-cost Local LAN Multiplayer (auto-connects when hosted via `node server/lanServer.mjs`)
const lanPeers = new Map(); // id -> { mesh, state }
const lanClient = createLanClient({
  onStatus: ({ connected, lanInfo, peerCount }) => {
    if (!lanStatusPill) return;
    if (connected && lanInfo) {
      const ipText = lanInfo.ips?.[0] ? ` • ${lanInfo.ips[0]}:${lanInfo.port}` : '';
      lanStatusPill.textContent = `🌐 LAN Ativa (${peerCount + 1} online${ipText})`;
      lanStatusPill.classList.remove('hidden');
      if (btnLanStart) {
        btnLanStart.classList.toggle('hidden', peerCount < 1);
        btnLanStart.textContent = `🚦 LARGAR TODOS NA LAN (${peerCount + 1} jogadores)`;
      }
    } else {
      lanStatusPill.classList.add('hidden');
      btnLanStart?.classList.add('hidden');
    }
  },
  onRaceStart: ({ myGrid }) => {
    // Synchronized LAN race launch: place car on assigned pre-line grid slot
    // and start 3-2-1-JÁ! countdown together across all connected devices!
    startNewRace(false, myGrid || null);
  },
  onPeerState: (msg) => {
    let peer = lanPeers.get(msg.id);
    if (!peer) {
      const spec = CAR_PRESETS[msg.carPreset] || CAR_PRESETS.emerald;
      const mesh = createCarMesh({ primaryColor: spec.primaryColor, accentColor: spec.accentColor });
      scene.add(mesh.root);
      peer = { mesh, state: { ...msg, wheelSpin: 0, driftAngle: 0, chassisPitch: 0 } };
      lanPeers.set(msg.id, peer);
    }
    const spec = CAR_PRESETS[msg.carPreset];
    if (spec) peer.mesh.setColors(spec.primaryColor, spec.accentColor);
    Object.assign(peer.state, msg);
    peer.mesh.syncFromState(peer.state, true);
  },
  onPeerLeave: (id) => {
    const peer = lanPeers.get(id);
    if (peer) {
      scene.remove(peer.mesh.root);
      lanPeers.delete(id);
    }
  },
});

// Pillar 3 (O3): Global Cross-Play WebRTC P2P Online Room Client (reuses lanPeers + synchronized grid launch!)
const btnOpenOnlineRoom = document.getElementById('btn-open-online-room');
const btnCloseOnlineRoom = document.getElementById('btn-close-online-room');
const onlineRoomOverlay = document.getElementById('online-room-overlay');
const onlineRoomCodeLabel = document.getElementById('online-room-code-label');
const onlineRoomStatusPill = document.getElementById('online-room-status-pill');
const onlineRoomFeedback = document.getElementById('online-room-feedback');
const btnRoomCreate = document.getElementById('btn-room-create');
const btnRoomJoin = document.getElementById('btn-room-join');
const btnRoomAcceptAnswer = document.getElementById('btn-room-accept-answer');
const btnRoomLeave = document.getElementById('btn-room-leave');
const btnRoomLaunch = document.getElementById('btn-room-launch');

function showOnlineRoomFeedback(msg) {
  if (!onlineRoomFeedback) return;
  onlineRoomFeedback.textContent = msg;
  onlineRoomFeedback.classList.remove('hidden');
}

const onlineRoomClient = createOnlineRoomClient({
  onStatus: ({ connected, state, roomCode, remotePilotName }) => {
    if (onlineRoomCodeLabel) {
      onlineRoomCodeLabel.textContent = roomCode ? `Sala ${roomCode}` : 'Sem sala ativa';
    }
    if (onlineRoomStatusPill) {
      if (connected) {
        onlineRoomStatusPill.textContent = `🟢 P2P Conectado (${remotePilotName || 'Amigo'})`;
      } else if (state === 'waiting_answer' || state === 'waiting_host' || state === 'connecting') {
        onlineRoomStatusPill.textContent = '🟡 Aguardando Handshake...';
      } else {
        onlineRoomStatusPill.textContent = '🔴 Desconectado';
      }
    }
    btnRoomLaunch?.classList.toggle('hidden', !connected);
  },
  onRaceStart: ({ myGrid }) => {
    onlineRoomOverlay?.classList.add('hidden');
    startNewRace(false, myGrid || null);
  },
  onPeerState: (msg) => {
    let peer = lanPeers.get(msg.id);
    if (!peer) {
      const spec = CAR_PRESETS[msg.carPreset] || CAR_PRESETS.cobalt;
      const mesh = createCarMesh({ primaryColor: spec.primaryColor, accentColor: spec.accentColor });
      scene.add(mesh.root);
      peer = { mesh, state: { ...msg, wheelSpin: 0, driftAngle: 0, chassisPitch: 0 } };
      lanPeers.set(msg.id, peer);
    }
    const spec = CAR_PRESETS[msg.carPreset];
    if (spec) peer.mesh.setColors(spec.primaryColor, spec.accentColor);
    Object.assign(peer.state, msg);
  },
  onPeerLeave: (id) => {
    const peer = lanPeers.get(id);
    if (peer) {
      scene.remove(peer.mesh.root);
      lanPeers.delete(id);
    }
  },
});

btnOpenOnlineRoom?.addEventListener('click', () => {
  onlineRoomFeedback?.classList.add('hidden');
  startOverlay.classList.add('hidden');
  onlineRoomOverlay?.classList.remove('hidden');
});

btnCloseOnlineRoom?.addEventListener('click', () => {
  onlineRoomOverlay?.classList.add('hidden');
  if (!raceActive) startOverlay.classList.remove('hidden');
});

btnRoomCreate?.addEventListener('click', async () => {
  showOnlineRoomFeedback('⏳ Gerando sala P2P e código de convite...');
  const pilot = sanitizePilotName(settings.playerName || pilotProfile.pilotName);
  const res = await onlineRoomClient.createRoom(pilot);
  if (!res.ok || !res.token) {
    showOnlineRoomFeedback(`⚠️ Não foi possível criar sala WebRTC (${res.reason || 'erro'}).`);
    return;
  }
  try {
    await navigator.clipboard?.writeText(res.token);
    showOnlineRoomFeedback(`✅ Sala ${res.roomCode} criada e convite LUMA-OFFER copiado! Envie ao amigo e depois clique em "2. Colar Resposta".`);
  } catch {
    window.prompt(`Sala ${res.roomCode} — copie e envie este convite ao seu amigo:`, res.token);
    showOnlineRoomFeedback(`✅ Sala ${res.roomCode} pronta! Aguardando código LUMA-ANSWER do amigo.`);
  }
});

btnRoomAcceptAnswer?.addEventListener('click', async () => {
  const answer = window.prompt('Cole o código LUMA-ANSWER:... enviado pelo seu amigo:');
  if (!answer) return;
  const res = await onlineRoomClient.acceptGuestAnswer(answer);
  if (!res.ok) {
    showOnlineRoomFeedback(`⚠️ Resposta inválida (${res.reason}).`);
    return;
  }
  showOnlineRoomFeedback(`🔗 Conectando P2P com ${res.remotePilotName || 'Amigo'}...`);
});

btnRoomJoin?.addEventListener('click', async () => {
  const offer = window.prompt('Cole o código LUMA-OFFER:... enviado pelo Host:');
  if (!offer) return;
  showOnlineRoomFeedback('⏳ Conectando à sala e gerando sua resposta...');
  const pilot = sanitizePilotName(settings.playerName || pilotProfile.pilotName);
  const res = await onlineRoomClient.joinRoomWithOffer(offer, pilot);
  if (!res.ok || !res.token) {
    showOnlineRoomFeedback(`⚠️ Convite inválido (${res.reason || 'erro'}).`);
    return;
  }
  try {
    await navigator.clipboard?.writeText(res.token);
    showOnlineRoomFeedback(`✅ Entrou na sala ${res.roomCode} (${res.remotePilotName})! Seu código LUMA-ANSWER foi copiado — envie de volta ao Host!`);
  } catch {
    window.prompt(`Envie este código LUMA-ANSWER de volta ao Host (${res.remotePilotName}):`, res.token);
  }
});

btnRoomLeave?.addEventListener('click', () => {
  onlineRoomClient.close();
  showOnlineRoomFeedback('🔌 Sala online encerrada.');
});

btnRoomLaunch?.addEventListener('click', () => {
  onlineRoomClient.launchOnlineRace();
});

// Spawn 11 charismatic AI friend rivals in 3D (full 12-car grid with Lucas!)
let bots = createBotRacers(track);
const botMeshes = bots.map((b) => {
  const m = createCarMesh({
    primaryColor: b.primaryColor,
    accentColor: b.accentColor,
    driverName: b.name,
    isRival: true,
    isMobile: isMobilePlatform,
    graphicsTier: settings.graphics,
  });
  m.syncFromState(b);
  scene.add(m.root);
  return m;
});

// Pre-compile all WebGL2 shaders in RAM/CPU during boot for zero mid-race shader hitches!
prewarmShaders();

const carFx = createCarEffects(scene);
const carFxP2 = isMobilePlatform ? null : createCarEffects(scene);
const cameraChase = createCameraChase(camera);
const cameraChaseP2 = !isMobilePlatform && cameraP2 ? createCameraChase(cameraP2) : null;

let carState = createCarState(track);
let carStateP2 = createCarState(track, { lateralOffset: 3.4 });
let raceActive = false;
let postFinishMode = false;
let finishBoardAccum = 0;
let lastFinishBoardHtml = '';
let lastFinishStatusText = '';
let raceStartedOnce = false;
let countdownTimer = 0;
let lastCountdownInt = 0;
let takedownBannerTimer = 0;
let carBumpCooldown = 0;

carMesh.syncFromState(carState);
cameraChase.snap(carState);
updateWorld(0, carState.x, carState.z);

function isSplitScreen() {
  return !isMobilePlatform && settings.players === 2;
}

// --- Customization & Settings UI Sync ---
function syncSettingsUI() {
  const carSpec = CAR_PRESETS[settings.carPreset];
  const gfxSpec = GRAPHICS_PRESETS[settings.graphics];
  const resSpec = RESOLUTION_PRESETS[settings.resolutionScale] || RESOLUTION_PRESETS['100'];
  const str = getStrings(settings.language);

  selectedCarNameEl.textContent = carSpec.name;
  selectedGraphicsLabelEl.textContent = getGraphicsPresetDisplayLabel(gfxSpec, isMobilePlatform);
  if (selectedResolutionLabelEl) selectedResolutionLabelEl.textContent = resSpec.label;
  if (uiBadgeEl) uiBadgeEl.textContent = str.badge;
  if (uiSubtitleEl) {
    uiSubtitleEl.innerHTML = isMobilePlatform
      ? settings.language === 'en'
        ? 'Race <strong>11 friends</strong> in <strong>Sunny Valley</strong>! Tap <strong>DRIFT</strong> in corners to powerslide and fire <strong>Mini-Turbo</strong>!'
        : 'Corra contra <strong>11 amigos</strong> no <strong>Vale Ensolarado</strong>! Toque em <strong>DRIFT</strong> nas curvas para derrapar e disparar o <strong>Mini-Turbo</strong>!'
      : str.subtitle;
  }
  if (btnPreviewVoice) btnPreviewVoice.textContent = str.btnPreviewVoice;
  if (voiceIntroSkip) {
    voiceIntroSkip.textContent = isMobilePlatform
      ? settings.language === 'en'
        ? 'Tap anywhere to skip'
        : 'Toque na tela para pular'
      : str.skipIntroHint;
  }
  if (photoModeHintEl && isMobilePlatform) {
    photoModeHintEl.textContent = '📸 MODO FOTO 360° • Arraste para girar';
  }
  if (btnPhotoExit && isMobilePlatform) {
    btnPhotoExit.textContent = '▶ VOLTAR';
  }
  document.querySelectorAll('#auto-accel-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', (btn.dataset.autoaccel === 'true') === Boolean(settings.autoAccelerate));
  });
  if (touchBtnGasEl) {
    touchBtnGasEl.classList.toggle('hidden', isMobilePlatform && Boolean(settings.autoAccelerate));
  }
  if (!raceStartedOnce) btnStart.textContent = str.btnStart;
  btnRestart.textContent = str.btnRestart;
  wrongWayBanner.textContent = str.wrongWay;
  const trackNameEl = document.querySelector('.hud-track-name');
  const trackSubEl = document.querySelector('.hud-track-sub');
  if (trackNameEl) trackNameEl.textContent = str.trackName;
  if (trackSubEl) trackSubEl.textContent = str.trackSub;

  carMesh.setColors(carSpec.primaryColor, carSpec.accentColor);
  const wheelSpec = WHEEL_FINISH_PRESETS[settings.wheelFinish] || WHEEL_FINISH_PRESETS.silver;
  carMesh.setWheelFinish?.(wheelSpec);
  const selectedWheelNameEl = document.getElementById('selected-wheel-name');
  if (selectedWheelNameEl) selectedWheelNameEl.textContent = wheelSpec.label;
  document.querySelectorAll('#wheel-finish-picker .swatch').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.wheel === settings.wheelFinish);
  });

  // Give P2 a contrasting color automatically if P1 picked coral & keep hidden in 1P mode!
  if (carMeshP2) {
    const p2Spec = settings.carPreset === 'coral' ? CAR_PRESETS.cobalt : CAR_PRESETS.coral;
    carMeshP2.setColors(p2Spec.primaryColor, p2Spec.accentColor);
    carMeshP2.root.visible = isSplitScreen();
  }

  const distSpec = RENDER_DISTANCE_PRESETS[settings.renderDistance] || RENDER_DISTANCE_PRESETS.far;
  if (selectedDistanceLabelEl) selectedDistanceLabelEl.textContent = distSpec.label;
  applyGraphicsPreset(resolveEffectiveGraphicsPreset(gfxSpec, isMobilePlatform), trackMesh, resSpec.scale, distSpec);
  const weatherSpec =
    settings.weather === 'dynamic'
      ? sampleDynamicWeather(dynamicWeatherElapsed, WEATHER_PRESETS)
      : (WEATHER_PRESETS[settings.weather] || WEATHER_PRESETS.sunny);
  applyWeatherPreset(weatherSpec, trackMesh);
  const hlOpacity = weatherSpec.id === 'rain' ? 0.38 : weatherSpec.id === 'sunset' ? 0.22 : 0;
  const hlColor = weatherSpec.id === 'sunset' ? '#fef3c7' : '#e0f2fe';
  carMesh.setHeadlights?.(hlOpacity, hlColor);
  carMeshP2?.setHeadlights?.(hlOpacity, hlColor);
  for (const bm of botMeshes) {
    bm.setHeadlights?.(hlOpacity * 0.85, hlColor);
  }
  audio.setEnabled(settings.soundEnabled);
  const volSpec = AUDIO_VOLUME_PRESETS[settings.audioVolume] || AUDIO_VOLUME_PRESETS.normal;
  audio.setMasterVolume?.(volSpec.gain);
  const audioVolLabel = document.getElementById('selected-audio-vol-label');
  if (audioVolLabel) audioVolLabel.textContent = volSpec.label;
  document.querySelectorAll('#audio-volume-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.audioVol === settings.audioVolume);
  });
  const unitLabel = settings.speedUnit === 'mph' ? 'MPH' : 'KM/H';
  const speedUnitLabelEl = document.getElementById('selected-speed-unit-label');
  if (speedUnitLabelEl) speedUnitLabelEl.textContent = unitLabel;
  const hudSpeedUnitEl = document.getElementById('hud-speed-unit');
  if (hudSpeedUnitEl) hudSpeedUnitEl.textContent = unitLabel;
  document.querySelectorAll('#speed-unit-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.speedUnit === settings.speedUnit);
  });
  btnToggleSound.textContent = settings.soundEnabled ? '🔊' : '🔇';

  document.querySelectorAll('#lang-picker .lang-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lang === settings.language);
  });
  document.querySelectorAll('#car-color-picker .swatch').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.car === settings.carPreset);
  });
  document.querySelectorAll('#gamemode-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.gamemode === settings.gameMode);
  });
  const isStory = settings.gameMode === 'story';
  if (pilotNameRow) pilotNameRow.style.display = isStory ? '' : 'none';
  if (playersRow) playersRow.style.display = isStory ? 'none' : '';
  if (pilotNameInput && document.activeElement !== pilotNameInput) {
    pilotNameInput.value = settings.playerName || 'Lucas';
  }
  document.querySelectorAll('#players-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.players) === settings.players);
  });
  document.querySelectorAll('#difficulty-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.difficulty === settings.difficulty);
  });
  document.querySelectorAll('#weather-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.weather === settings.weather);
  });
  document.querySelectorAll('#graphics-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.graphics === settings.graphics);
  });
  document.querySelectorAll('#resolution-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.resolution === settings.resolutionScale);
  });
  document.querySelectorAll('#distance-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.distance === settings.renderDistance);
  });
  const mobileSteerLabel = document.getElementById('selected-mobile-steer-label');
  if (mobileSteerLabel) {
    mobileSteerLabel.textContent =
      MOBILE_STEER_MODES[settings.mobileSteerMode]?.label || MOBILE_STEER_MODES.buttons.label;
  }
  document.querySelectorAll('#mobile-steer-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mobileSteer === settings.mobileSteerMode);
  });
  tiltSteerController?.setEnabled(settings.mobileSteerMode === 'tilt');
  tiltSteerController?.setSensitivity(settings.tiltSensitivity);
  const isTiltMode = settings.mobileSteerMode === 'tilt';
  document.getElementById('mobile-tilt-sens-row')?.classList.toggle('hidden', !isTiltMode);
  if (btnCalibrateTiltEl) {
    btnCalibrateTiltEl.classList.toggle('hidden', !isTiltMode);
  }
  if (touchTiltGaugeEl) {
    touchTiltGaugeEl.classList.toggle('hidden', !isTiltMode);
    touchTiltGaugeEl.style.display = isTiltMode ? 'flex' : 'none';
  }
  if (mobileActSteerBtn) {
    const icon = settings.mobileSteerMode === 'tilt' ? '📱' : settings.mobileSteerMode === 'wheel' ? '🎡' : '👆';
    mobileActSteerBtn.textContent = icon;
    mobileActSteerBtn.classList.toggle('active-blink', isTiltMode);
  }
  const tiltSensLabel = document.getElementById('selected-tilt-sens-label');
  if (tiltSensLabel) {
    const map = { low: 'Suave', medium: 'Normal', high: 'Pro (GT3)' };
    tiltSensLabel.textContent = map[settings.tiltSensitivity] || 'Normal';
  }
  document.querySelectorAll('#tilt-sensitivity-picker .seg-btn[data-tilt-sens]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tiltSens === settings.tiltSensitivity);
  });
  const steerPadEl = document.getElementById('touch-steer-pad');
  const wheelPadEl = document.getElementById('touch-wheel-pad');
  if (steerPadEl) {
    steerPadEl.style.display = settings.mobileSteerMode === 'buttons' ? '' : 'none';
  }
  if (wheelPadEl) {
    const showWheel = settings.mobileSteerMode === 'wheel';
    wheelPadEl.classList.toggle('hidden', !showWheel);
    wheelPadEl.style.display = showWheel ? 'flex' : 'none';
    if (!showWheel) virtualWheelController?.reset();
  }
  const hapticsLabel = document.getElementById('selected-haptics-label');
  if (hapticsLabel) {
    hapticsLabel.textContent = settings.hapticsEnabled ? 'Ligada' : 'Desligada';
  }
  document.querySelectorAll('#haptics-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', (btn.dataset.haptics === 'on') === settings.hapticsEnabled);
  });
  hapticsController?.setEnabled(settings.hapticsEnabled);
  const telemetryLabel = document.getElementById('selected-telemetry-label');
  if (telemetryLabel) {
    telemetryLabel.textContent = settings.telemetryEnabled ? 'Ativa' : 'Oculta';
  }
  document.querySelectorAll('#telemetry-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', (btn.dataset.telemetry === 'on') === settings.telemetryEnabled);
  });
  if (telemetryHudEl && !settings.telemetryEnabled) {
    telemetryHudEl.classList.add('hidden');
  }
  minFrameIntervalMs = computeMinFrameIntervalMs(settings.fpsCap);
  const fpsCapLabel = document.getElementById('selected-fps-cap-label');
  if (fpsCapLabel) {
    fpsCapLabel.textContent = FPS_CAP_PRESETS[settings.fpsCap]?.label || FPS_CAP_PRESETS['120'].label;
  }
  document.querySelectorAll('#fps-cap-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.fpsCap === settings.fpsCap);
  });
  const touchOpSpec = TOUCH_OPACITY_PRESETS[settings.touchOpacity] || TOUCH_OPACITY_PRESETS.medium;
  const touchOpLabel = document.getElementById('selected-touch-opacity-label');
  if (touchOpLabel) touchOpLabel.textContent = touchOpSpec.label;
  document.querySelectorAll('#touch-opacity-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.touchOpacity === settings.touchOpacity);
  });
  if (touchControlsEl) {
    touchControlsEl.style.opacity = String(touchOpSpec.opacity);
  }
  const touchScaleSpec = TOUCH_SCALE_PRESETS[settings.touchScale] || TOUCH_SCALE_PRESETS.medium;
  const touchScaleLabel = document.getElementById('selected-touch-scale-label');
  if (touchScaleLabel) touchScaleLabel.textContent = touchScaleSpec.label;
  document.querySelectorAll('#touch-scale-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.touchScale === settings.touchScale);
  });
  if (touchControlsEl) {
    touchControlsEl.style.setProperty('--touch-scale', String(touchScaleSpec.scale));
  }
  const compactHudLabel = document.getElementById('selected-compact-hud-label');
  if (compactHudLabel) {
    compactHudLabel.textContent = settings.compactHud ? 'HUD Limpo' : 'Completo';
  }
  document.querySelectorAll('#compact-hud-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', (btn.dataset.compactHud === 'on') === settings.compactHud);
  });
  document.body.classList.toggle('hud-compact', Boolean(settings.compactHud));
  const steerAssistLabel = document.getElementById('selected-steering-assist-label');
  if (steerAssistLabel) {
    steerAssistLabel.textContent = settings.steeringAssist ? 'Ativa (Suave)' : 'Desligada';
  }
  document.querySelectorAll('#steering-assist-picker .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', (btn.dataset.steeringAssist === 'on') === settings.steeringAssist);
  });
}

document.getElementById('lang-picker')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.lang-btn');
  if (!btn || !btn.dataset.lang) return;
  settings = saveSettings({ ...settings, language: btn.dataset.lang });
  syncSettingsUI();
});

btnPreviewVoice?.addEventListener('click', () => {
  runVoiceIntro(true, false);
});

voiceIntroOverlay?.addEventListener('click', () => {
  if (introPlaying) {
    voiceIntro.stop();
  }
});

document.getElementById('gamemode-picker')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.gamemode) return;
  const nextMode = btn.dataset.gamemode === 'arcade' ? 'arcade' : 'story';
  const nextPlayers = nextMode === 'story' ? 1 : settings.players;
  settings = saveSettings({ ...settings, gameMode: nextMode, players: nextPlayers });
  syncSettingsUI();
});

pilotNameInput?.addEventListener('input', () => {
  settings = saveSettings({ ...settings, playerName: sanitizePilotName(pilotNameInput.value) });
});

document.getElementById('car-color-picker').addEventListener('click', (e) => {
  const btn = e.target.closest('.swatch');
  if (!btn || !CAR_PRESETS[btn.dataset.car]) return;
  settings = saveSettings({ ...settings, carPreset: btn.dataset.car });
  syncSettingsUI();
});

document.getElementById('players-picker').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.players) return;
  settings = saveSettings({ ...settings, players: Number(btn.dataset.players) });
  syncSettingsUI();
});

document.getElementById('difficulty-picker').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.difficulty) return;
  settings = saveSettings({ ...settings, difficulty: btn.dataset.difficulty });
  syncSettingsUI();
});

document.getElementById('weather-picker')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.weather) return;
  settings = saveSettings({ ...settings, weather: btn.dataset.weather });
  syncSettingsUI();
});

document.getElementById('graphics-picker').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.graphics) return;
  settings = saveSettings({ ...settings, graphics: btn.dataset.graphics });
  syncSettingsUI();
});

document.getElementById('resolution-picker')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.resolution) return;
  settings = saveSettings({ ...settings, resolutionScale: btn.dataset.resolution });
  syncSettingsUI();
});

document.getElementById('distance-picker')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.distance) return;
  settings = saveSettings({ ...settings, renderDistance: btn.dataset.distance });
  syncSettingsUI();
});

document.getElementById('mobile-steer-picker')?.addEventListener('click', async (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.mobileSteer) return;
  const mode = btn.dataset.mobileSteer;
  if (mode === 'tilt') {
    await tiltSteerController.setEnabled(true);
  }
  settings = saveSettings({ ...settings, mobileSteerMode: mode });
  syncSettingsUI();
});

document.getElementById('tilt-sensitivity-picker')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  if (btn.dataset.tiltCalibrate) {
    tiltSteerController.calibrateCenter();
    hapticsController.trigger('shift');
    return;
  }
  if (!btn.dataset.tiltSens) return;
  settings = saveSettings({ ...settings, tiltSensitivity: btn.dataset.tiltSens });
  syncSettingsUI();
});

btnCalibrateTiltEl?.addEventListener('click', () => {
  tiltSteerController.calibrateCenter();
  hapticsController.trigger('shift');
});

document.getElementById('btn-finish-photo')?.addEventListener('click', () => {
  finishOverlay?.classList.add('hidden');
  document.getElementById('btn-photo-mode')?.click();
});

document.getElementById('haptics-picker')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.haptics) return;
  const enabled = btn.dataset.haptics === 'on';
  settings = saveSettings({ ...settings, hapticsEnabled: enabled });
  syncSettingsUI();
  if (enabled) hapticsController.trigger('shift');
});

document.getElementById('telemetry-picker')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.telemetry) return;
  settings = saveSettings({ ...settings, telemetryEnabled: btn.dataset.telemetry === 'on' });
  syncSettingsUI();
});

document.getElementById('fps-cap-picker')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.fpsCap) return;
  settings = saveSettings({ ...settings, fpsCap: btn.dataset.fpsCap });
  syncSettingsUI();
});

document.getElementById('wheel-finish-picker')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.swatch');
  if (!btn || !btn.dataset.wheel) return;
  settings = saveSettings({ ...settings, wheelFinish: btn.dataset.wheel });
  syncSettingsUI();
});

document.getElementById('touch-opacity-picker')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.touchOpacity) return;
  settings = saveSettings({ ...settings, touchOpacity: btn.dataset.touchOpacity });
  syncSettingsUI();
});

document.getElementById('touch-scale-picker')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.touchScale) return;
  settings = saveSettings({ ...settings, touchScale: btn.dataset.touchScale });
  syncSettingsUI();
});

document.getElementById('compact-hud-picker')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.compactHud) return;
  settings = saveSettings({ ...settings, compactHud: btn.dataset.compactHud === 'on' });
  syncSettingsUI();
});

document.getElementById('steering-assist-picker')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.steeringAssist) return;
  settings = saveSettings({ ...settings, steeringAssist: btn.dataset.steeringAssist === 'on' });
  syncSettingsUI();
});

document.getElementById('audio-volume-picker')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.audioVol) return;
  audio.unlock();
  settings = saveSettings({ ...settings, audioVolume: btn.dataset.audioVol, soundEnabled: true });
  syncSettingsUI();
});

document.getElementById('speed-unit-picker')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn || !btn.dataset.speedUnit) return;
  settings = saveSettings({ ...settings, speedUnit: btn.dataset.speedUnit });
  syncSettingsUI();
});

document.getElementById('settings-tabs-bar')?.addEventListener('click', (e) => {
  const tabBtn = e.target.closest('.settings-tab-btn');
  if (!tabBtn || !tabBtn.dataset.tab) return;
  const activeTab = tabBtn.dataset.tab;
  document.querySelectorAll('#settings-tabs-bar .settings-tab-btn').forEach((b) => {
    const isSel = b.dataset.tab === activeTab;
    b.classList.toggle('active', isSel);
    b.setAttribute('aria-selected', isSel ? 'true' : 'false');
  });
  document.querySelectorAll('.custom-panel .custom-row[data-settings-tab]').forEach((row) => {
    row.classList.toggle('tab-hidden', row.dataset.settingsTab !== activeTab);
  });
});

btnToggleSound.addEventListener('click', () => {
  audio.unlock();
  settings = saveSettings({ ...settings, soundEnabled: !settings.soundEnabled });
  syncSettingsUI();
});

document.getElementById('btn-toggle-fullscreen')?.addEventListener('click', () => {
  toggleFullscreenLandscape();
});

// Gentle non-blocking portrait-mode landscape hint on phones
let rotateBannerDismissed = false;
const mobileRotateBanner = document.getElementById('mobile-rotate-banner');
function updateMobileRotateHint() {
  if (!mobileRotateBanner) return;
  const shouldShow =
    isMobilePlatform && !rotateBannerDismissed && window.innerHeight > window.innerWidth * 1.08;
  mobileRotateBanner.classList.toggle('hidden', !shouldShow);
}
document.getElementById('btn-rotate-fullscreen')?.addEventListener('click', () => {
  toggleFullscreenLandscape();
});
document.getElementById('btn-rotate-dismiss')?.addEventListener('click', () => {
  rotateBannerDismissed = true;
  updateMobileRotateHint();
});
window.addEventListener('resize', updateMobileRotateHint, { passive: true });
updateMobileRotateHint();

syncSettingsUI();

// Keyboard & Touch input state (P1 + P2)
const input = { forward: false, backward: false, left: false, right: false, drift: false };
const inputP2 = { forward: false, backward: false, left: false, right: false, drift: false };

function clearInputs() {
  for (const pad of [input, inputP2]) {
    pad.forward = false;
    pad.backward = false;
    pad.left = false;
    pad.right = false;
    pad.drift = false;
  }
}

function setKey(code, pressed) {
  if (isSplitScreen()) {
    // 2P Split-Screen: P1 = WASD + Space | P2 = Arrow Keys + Enter/ShiftRight
    if (code === 'KeyW') input.forward = pressed;
    if (code === 'KeyS') input.backward = pressed;
    if (code === 'KeyA') input.left = pressed;
    if (code === 'KeyD') input.right = pressed;
    if (code === 'Space') input.drift = pressed;

    if (code === 'ArrowUp') inputP2.forward = pressed;
    if (code === 'ArrowDown') inputP2.backward = pressed;
    if (code === 'ArrowLeft') inputP2.left = pressed;
    if (code === 'ArrowRight') inputP2.right = pressed;
    if (code === 'Enter' || code === 'ShiftRight') inputP2.drift = pressed;
  } else {
    // 1P Mode: WASD or Arrow Keys both drive P1!
    if (code === 'KeyW' || code === 'ArrowUp') input.forward = pressed;
    if (code === 'KeyS' || code === 'ArrowDown') input.backward = pressed;
    if (code === 'KeyA' || code === 'ArrowLeft') input.left = pressed;
    if (code === 'KeyD' || code === 'ArrowRight') input.right = pressed;
    if (code === 'Space') input.drift = pressed;
  }
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  setKey(e.code, true);

  if (raceActive && countdownTimer <= 0 && e.code === 'KeyR') {
    if (e.shiftKey) {
      startNewRace(false);
    } else {
      resetCarToTrack(carState, track);
      cameraChase.snap(carState);
    }
  }
  if (e.code === 'KeyC') {
    cameraChase.toggleMode();
    cameraChaseP2?.toggleMode();
    carMesh.setCockpitView?.(cameraChase.getMode() === 'COCKPIT');
  }
  if (e.code === 'KeyH') {
    audio.setHorn(true);
  }
  if (e.code === 'KeyB' && raceActive && !photoModeActive && document.activeElement !== pilotNameInput) {
    cameraChase.setRearLook(true);
  }
  if (!e.repeat && document.activeElement !== pilotNameInput) {
    if (e.code === 'KeyQ') {
      audio.unlock();
      toggleLeftTurn(vehicleLights);
    } else if (e.code === 'KeyE') {
      audio.unlock();
      toggleRightTurn(vehicleLights);
    } else if (e.code === 'KeyX') {
      audio.unlock();
      toggleHazard(vehicleLights);
    } else if (e.code === 'KeyL') {
      audio.unlock();
      cycleHeadlights(vehicleLights);
    }
  }
  if (introPlaying && (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape')) {
    voiceIntro.stop();
    return;
  }
  if (e.code === 'KeyP' && raceStartedOnce && !carState.finished && !introPlaying && !storyBriefingActive) {
    if (raceActive || photoModeActive) {
      togglePhotoMode();
    }
    return;
  }
  if (e.code === 'Escape' && photoModeActive) {
    exitPhotoMode();
    return;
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
  if (e.code === 'KeyH') {
    audio.setHorn(false);
  }
  if (e.code === 'KeyB') {
    cameraChase.setRearLook(false);
  }
});

window.addEventListener('blur', () => {
  clearInputs();
  audio.setHorn(false);
  cameraChase.setRearLook(false);
});

// Mobile Auto-Accelerate setting picker & Top HUD Camera button
document.querySelectorAll('#auto-accel-picker .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    settings = saveSettings({ ...settings, autoAccelerate: btn.dataset.autoaccel === 'true' });
    syncSettingsUI();
  });
});

btnToggleCamera?.addEventListener('click', () => {
  if (!raceActive || photoModeActive) return;
  cameraChase.toggleMode();
  cameraChaseP2?.toggleMode();
  const nextMode = cameraChase.getMode();
  carMesh.setCockpitView?.(nextMode === 'COCKPIT');
  takedownBanner.textContent = `🎥 CÂMERA: ${nextMode}`;
  takedownBanner.classList.remove('hidden');
  takedownBannerTimer = 1.1;
  triggerHaptic(12);
});

// Ergonomic Mobile Touch Controls: continuous thumb-slide steering + tactile pedals
if (touchSteerPadEl) {
  let steerPointerId = null;
  const btnLeft = touchSteerPadEl.querySelector('[data-touch="left"]');
  const btnRight = touchSteerPadEl.querySelector('[data-touch="right"]');

  const updateSteerFromEvent = (e) => {
    const rect = touchSteerPadEl.getBoundingClientRect();
    const { left, right } = computeSteerFromTouchZone(e.clientX, rect.left, rect.width);
    input.left = left;
    input.right = right;
    btnLeft?.classList.toggle('pressed', left);
    btnRight?.classList.toggle('pressed', right);
  };

  const releaseSteer = () => {
    steerPointerId = null;
    input.left = false;
    input.right = false;
    btnLeft?.classList.remove('pressed');
    btnRight?.classList.remove('pressed');
  };

  touchSteerPadEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    steerPointerId = e.pointerId;
    touchSteerPadEl.setPointerCapture?.(e.pointerId);
    updateSteerFromEvent(e);
  });
  touchSteerPadEl.addEventListener('pointermove', (e) => {
    if (steerPointerId !== e.pointerId) return;
    e.preventDefault();
    updateSteerFromEvent(e);
  });
  touchSteerPadEl.addEventListener('pointerup', (e) => {
    if (steerPointerId !== e.pointerId) return;
    e.preventDefault();
    releaseSteer();
  });
  touchSteerPadEl.addEventListener('pointercancel', (e) => {
    if (steerPointerId !== e.pointerId) return;
    releaseSteer();
  });
}

if (touchControlsEl) {
  touchControlsEl.querySelectorAll('.touch-pedals .touch-btn').forEach((btn) => {
    const key = btn.dataset.touch;
    const onDown = (e) => {
      e.preventDefault();
      btn.setPointerCapture?.(e.pointerId);
      input[key] = true;
      btn.classList.add('pressed');
      if (key === 'drift') triggerHaptic(18);
    };
    const onUp = (e) => {
      e.preventDefault();
      input[key] = false;
      btn.classList.remove('pressed');
    };
    btn.addEventListener('pointerdown', onDown);
    btn.addEventListener('pointerup', onUp);
    btn.addEventListener('pointercancel', onUp);
  });
}

// Mobile Quick-Action Car Bar: restores turn signals, hazards, headlights, horn & realign on phones
if (mobileCarActionsEl) {
  mobileCarActionsEl.querySelectorAll('.mobile-action-btn').forEach((btn) => {
    const action = btn.dataset.carAction;
    if (action === 'horn') {
      const hornDown = (e) => {
        e.preventDefault();
        btn.setPointerCapture?.(e.pointerId);
        audio.unlock();
        audio.setHorn(true);
        btn.classList.add('pressed');
        triggerHaptic(12);
      };
      const hornUp = (e) => {
        e.preventDefault();
        audio.setHorn(false);
        btn.classList.remove('pressed');
      };
      btn.addEventListener('pointerdown', hornDown);
      btn.addEventListener('pointerup', hornUp);
      btn.addEventListener('pointercancel', hornUp);
      return;
    }

    if (action === 'rear-look') {
      const lookDown = (e) => {
        e.preventDefault();
        if (!raceActive || photoModeActive) return;
        cameraChase.setRearLook(true);
        btn.classList.add('pressed');
      };
      const lookUp = (e) => {
        e.preventDefault();
        cameraChase.setRearLook(false);
        btn.classList.remove('pressed');
      };
      btn.addEventListener('pointerdown', lookDown);
      btn.addEventListener('pointerup', lookUp);
      btn.addEventListener('pointercancel', lookUp);
      return;
    }

    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.classList.add('pressed');
      setTimeout(() => btn.classList.remove('pressed'), 130);
      audio.unlock();
      if (action === 'turn-left') {
        toggleLeftTurn(vehicleLights);
        triggerHaptic(10);
      } else if (action === 'turn-right') {
        toggleRightTurn(vehicleLights);
        triggerHaptic(10);
      } else if (action === 'hazard') {
        toggleHazard(vehicleLights);
        triggerHaptic(12);
      } else if (action === 'headlights') {
        cycleHeadlights(vehicleLights);
        triggerHaptic(10);
      } else if (action === 'realign' && raceActive && countdownTimer <= 0) {
        resetCarToTrack(carState, track);
        cameraChase.snap(carState);
        triggerHaptic(16);
      } else if (action === 'steer-mode') {
        const showSteerToast = (msg) => {
          if (!takedownBanner) return;
          takedownBanner.textContent = msg;
          takedownBanner.classList.remove('hidden');
          takedownBannerTimer = 1.6;
        };
        const order = ['buttons', 'wheel', 'tilt'];
        const nextMode = order[(order.indexOf(settings.mobileSteerMode) + 1) % order.length];
        if (nextMode === 'tilt') {
          tiltSteerController.setEnabled(true).then((ok) => {
            if (ok) {
              tiltSteerController.calibrateCenter();
              settings = saveSettings({ ...settings, mobileSteerMode: 'tilt' });
              syncSettingsUI();
              showSteerToast('📱 DIREÇÃO: INCLINAR CELULAR (GIROSCÓPIO)');
            } else {
              showSteerToast('⚠️ Ative o sensor de movimento nas permissões do navegador');
            }
          });
        } else {
          settings = saveSettings({ ...settings, mobileSteerMode: nextMode });
          syncSettingsUI();
          showSteerToast(nextMode === 'wheel' ? '🎡 DIREÇÃO: VOLANTE VIRTUAL' : '👆 DIREÇÃO: BOTÕES');
        }
        triggerHaptic(14);
      }
    });
  });
}

touchTiltGaugeEl?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  tiltSteerController.calibrateCenter();
  triggerHaptic(12);
  if (takedownBanner) {
    takedownBanner.textContent = '⚖️ CENTRO DO GIROSCÓPIO CALIBRADO!';
    takedownBanner.classList.remove('hidden');
    takedownBannerTimer = 1.4;
  }
});

async function runVoiceIntro(fullIntro = true, startCountdownAfter = true) {
  if (introPlaying) return;
  introPlaying = true;
  voiceIntroOverlay.classList.remove('hidden');

  await voiceIntro.playIntroSequence(settings.language, {
    fullIntro,
    soundEnabled: settings.soundEnabled,
    onPhase: (phase, text) => {
      if (phase === 'brand') {
        voiceIntroText.textContent = text;
        voiceIntroText.classList.remove('ready-phase');
      } else if (phase === 'ready') {
        voiceIntroText.textContent = text;
        voiceIntroText.classList.add('ready-phase');
      }
    },
  });

  voiceIntroOverlay.classList.add('hidden');
  introPlaying = false;

  if (startCountdownAfter) {
    raceActive = true;
    notifyAndroidGameState('gameplay');
    countdownTimer = 2.4;
    lastCountdownInt = 4;
  }
}

function showAmiltonRadio(callout) {
  if (!callout || !amiltonRadioToast || !amiltonRadioText) return;
  amiltonRadioText.textContent = callout.text;
  amiltonRadioToast.classList.remove('hidden');
  amiltonRadioTimer = callout.durationSec ?? 3.2;
}

function renderStoryBriefingStep() {
  const line = storyLines[storyLineIndex];
  if (!line) return;
  if (storySpeakerNameEl) storySpeakerNameEl.textContent = line.speaker.toUpperCase();
  if (storySpeakerRoleEl) storySpeakerRoleEl.textContent = line.role;
  if (storyDialogueTextEl) storyDialogueTextEl.textContent = line.text;
  if (storyStepIndicatorEl) storyStepIndicatorEl.textContent = `${storyLineIndex + 1} / ${storyLines.length}`;
  if (storyBtnNext) {
    const isLast = storyLineIndex >= storyLines.length - 1;
    storyBtnNext.textContent = isLast
      ? settings.language === 'en'
        ? '🏁 Start Race!'
        : '🏁 Largar Agora!'
      : settings.language === 'en'
        ? 'Next ▸'
        : 'Próximo ▸';
  }
}

function finishStoryBriefing() {
  storyBriefingActive = false;
  storyBriefingOverlay?.classList.add('hidden');
  cameraChase.setMode('CHASE');
  cameraChase.snap(carState);
  runVoiceIntro(false, true);
}

function openStoryBriefing() {
  const pilot = sanitizePilotName(pilotNameInput?.value || settings.playerName);
  settings = saveSettings({ ...settings, playerName: pilot });
  storyLines = getStoryBriefing('phase1', pilot, settings.language);
  storyLineIndex = 0;
  storyBriefingActive = true;
  // Frame the car's expressive animated Pixar eyes in Front 3/4 view while Comandante Amilton speaks!
  cameraChase.setMode('FRONT');
  cameraChase.snap(carState);
  renderStoryBriefingStep();
  storyBriefingOverlay?.classList.remove('hidden');
}

storyBtnNext?.addEventListener('click', () => {
  if (!storyBriefingActive) return;
  if (storyLineIndex + 1 < storyLines.length) {
    storyLineIndex += 1;
    renderStoryBriefingStep();
  } else {
    finishStoryBriefing();
  }
});

storyBtnSkip?.addEventListener('click', () => {
  if (storyBriefingActive) finishStoryBriefing();
});

function startNewRace(fullIntro = true, gridOverride = null) {
  audio.unlock();
  const pilot = sanitizePilotName(pilotNameInput?.value || settings.playerName);
  if (pilot !== settings.playerName) {
    settings = saveSettings({ ...settings, playerName: pilot });
  }
  const split = settings.gameMode === 'arcade' && isSplitScreen();
  carState = createCarState(track, {
    startT: gridOverride?.startT,
    lateralOffset: gridOverride?.lateralOffset ?? (split ? -4.2 : 0),
  });
  carStateP2 = createCarState(track, { lateralOffset: 4.2 });
  bots = createBotRacers(track);

  amiltonRadio = settings.gameMode === 'story' ? createAmiltonRadio(pilot, settings.language) : null;
  amiltonRadioTimer = 0;
  amiltonRadioToast?.classList.add('hidden');
  pendingLaunchCallout = settings.gameMode === 'story';
  lastTakedownRivalName = null;
  raceTopSpeedKmh = 0;
  raceTakedownCount = 0;
  raceDriftBoostCount = 0;
  prevTrackedLap = 1;
  driftCombo = createDriftComboState();
  document.querySelector('.hud-pill.hud-lap')?.classList.remove('is-final-lap');

  carMesh.syncFromState(carState, true);
  carMeshP2?.syncFromState(carStateP2, split);
  bots.forEach((b, i) => botMeshes[i].syncFromState(b, true));

  // Load selected Challenge Ghost (friend/ranking) or Personal Best Ghost + arm 10 Hz recorder
  const personalBest = loadBestGhost(track.id, settings.weather);
  activeGhost =
    selectedChallengeGhost && selectedChallengeGhost.weather === settings.weather
      ? selectedChallengeGhost
      : personalBest;
  ghostRecorder = createGhostRecorder({
    trackId: track.id,
    weather: settings.weather,
    pilotName: pilot,
    carPreset: settings.carPreset,
  });
  prevCompletedLaps = 0;
  raceScoredRecord = false;
  ghostCar.update(null, null, false);

  cameraChase.setMode('CHASE');
  cameraChase.snap(carState);
  cameraChaseP2?.snap(carStateP2);
  trackMesh.userData.setStartLights?.('idle');
  trackMesh.userData.resetGuardrails?.();
  carFx.resetSkids?.();
  carFxP2?.resetSkids?.();
  track.brokenGuardrails = [];
  smashSlowMoTimer = 0;

  raceActive = false;
  postFinishMode = false;
  finishBoardAccum = 0;
  lastFinishBoardHtml = '';
  lastFinishStatusText = '';
  finishOverlay.classList.remove('collapsed');
  if (btnFinishToggle) btnFinishToggle.textContent = '👁️';
  raceStartedOnce = true;
  btnStart.textContent = getStrings(settings.language).btnStart;

  startOverlay.classList.add('hidden');
  finishOverlay.classList.add('hidden');
  hudTop.classList.remove('hud-hidden');
  hudBottom.classList.remove('hud-hidden');
  touchControlsEl?.classList.remove('hud-hidden');
  splitDivider.classList.toggle('hidden', !split);
  hudP2Panel.classList.toggle('hidden', !split);
  gameRoot.classList.toggle('split-mode', split);
  wrongWayBanner.classList.add('hidden');
  driftBadgeEl.classList.add('hidden');
  slipstreamPillEl?.classList.add('hidden');
  proxLeftEl?.classList.add('hidden');
  proxRightEl?.classList.add('hidden');
  sectorDeltaToastEl?.classList.add('hidden');
  launchControlHudEl?.classList.add('hidden');
  ghostDeltaEl?.classList.add('hidden');

  // Immediately reset live HUD readouts & cache so prior race stats never flash during 3-2-1!
  const gridTotal = bots.length + (split ? 2 : 1);
  if (posValueEl) posValueEl.textContent = `${gridTotal}º / ${gridTotal}`;
  if (lapValueEl) lapValueEl.textContent = `1 / ${carState.totalLaps}`;
  if (timeValueEl) timeValueEl.textContent = '00:00.0';
  if (speedValueEl) speedValueEl.textContent = '0';
  if (gearBadgeEl) {
    gearBadgeEl.textContent = '1';
    gearBadgeEl.classList.remove('redline');
  }
  if (rpmFillEl) rpmFillEl.style.transform = 'scaleX(0)';
  if (turboFillEl) turboFillEl.style.transform = 'scaleX(0)';
  if (turboLabelEl) {
    turboLabelEl.textContent = isMobilePlatform ? '⚡ DRIFT TURBO' : 'DRIFT TURBO (SPACE)';
  }
  hudCache.pos = '';
  hudCache.lap = '';
  hudCache.time = '';
  hudCache.kmh = -1;
  hudCache.gear = '';
  hudCache.turboPct = -1;
  hudCache.lastCountedTakedown = '';

  if (settings.gameMode === 'story' && fullIntro && !gridOverride) {
    openStoryBriefing();
  } else {
    runVoiceIntro(fullIntro, true);
  }
}

function openSettingsPause() {
  raceActive = false;
  notifyAndroidGameState('menu');
  carMesh.setCockpitView?.(false);
  clearInputs();
  countdownBanner.classList.add('hidden');
  finishOverlay.classList.add('hidden');
  launchControlHudEl?.classList.add('hidden');
  btnStart.textContent = getStrings(settings.language).btnResume;
  if (btnRestartRace) {
    btnRestartRace.textContent = settings.language === 'en' ? '🔄 RESTART RACE (SHIFT+R)' : '🔄 REINICIAR CORRIDA (SHIFT+R)';
    btnRestartRace.classList.remove('hidden');
  }
  startOverlay.classList.remove('hidden');
}

function resumeRace() {
  audio.unlock();
  notifyAndroidGameState('gameplay');
  const split = isSplitScreen();
  if (carMeshP2) carMeshP2.root.visible = split;
  splitDivider.classList.toggle('hidden', !split);
  hudP2Panel.classList.toggle('hidden', !split);
  gameRoot.classList.toggle('split-mode', split);
  carMesh.setCockpitView?.(cameraChase.getMode() === 'COCKPIT');
  raceActive = true;
  btnRestartRace?.classList.add('hidden');
  startOverlay.classList.add('hidden');
  if (postFinishMode) finishOverlay.classList.remove('hidden');
  hudTop.classList.remove('hud-hidden');
  hudBottom.classList.remove('hud-hidden');
}

btnRestartRace?.addEventListener('click', () => {
  btnRestartRace.classList.add('hidden');
  startNewRace(false);
});

btnStart.addEventListener('click', () => {
  if (raceStartedOnce && !carState.finished && !carStateP2.finished) {
    resumeRace();
  } else {
    startNewRace(true);
  }
});
btnLanStart?.addEventListener('click', () => {
  lanClient.requestLanRaceStart();
});
btnRunDaily?.addEventListener('click', () => {
  activeDailyChallenge = getDailyChallenge();
  settings = saveSettings({ ...settings, weather: activeDailyChallenge.weather, players: 1 });
  syncSettingsUI();
  rankingOverlay?.classList.add('hidden');
  startNewRace(false);
});
btnRestart.addEventListener('click', () => startNewRace(false));
btnFinishToggle?.addEventListener('click', () => {
  const collapsed = finishOverlay.classList.toggle('collapsed');
  btnFinishToggle.textContent = collapsed ? '📊' : '👁️';
});

function renderLiveFinishScoreboard(raceEntries) {
  if (!finishLeaderboardEl || !Array.isArray(raceEntries)) return;
  const { rows, finishedCount, totalCount, allFinished } = buildLiveScoreboardRows(raceEntries, formatTime);
  if (finishLiveStatusEl) {
    const statusText = allFinished
      ? `✅ Todos os ${totalCount} pilotos cruzaram a linha de chegada!`
      : `🤖 Piloto Automático Ativo • ${finishedCount}/${totalCount} concluíram (ao vivo)`;
    if (lastFinishStatusText !== statusText) {
      lastFinishStatusText = statusText;
      finishLiveStatusEl.classList.toggle('all-done', allFinished);
      finishLiveStatusEl.innerHTML = `<span class="live-dot"></span><span>${statusText}</span>`;
    }
  }
  const html = rows
    .map((row) => {
      const rowClasses = ['finish-row'];
      if (row.isPlayer || row.isPlayer2) rowClasses.push('is-player');
      if (row.finished) rowClasses.push('is-finished');
      const youBadge = row.isPlayer
        ? '<span class="finish-you-tag">Você</span>'
        : row.isPlayer2
          ? '<span class="finish-you-tag">J2</span>'
          : '';
      const rightHtml = row.finished
        ? `<span class="finish-time">${row.timeLabel}</span>${
            row.gapLabel
              ? `<span class="finish-gap${row.gapLabel.startsWith('+') ? ' is-delta' : ''}">${row.gapLabel}</span>`
              : ''
          }`
        : `<span class="finish-racing-pill">${row.statusLabel}</span>`;
      return `<div class="${rowClasses.join(' ')}"><span class="finish-driver"><span>${row.medal}</span><span>${row.name}</span>${youBadge}</span><span class="finish-result">${rightHtml}</span></div>`;
    })
    .join('');
  if (lastFinishBoardHtml !== html) {
    lastFinishBoardHtml = html;
    finishLeaderboardEl.innerHTML = html;
  }
}
btnOpenSettings.addEventListener('click', openSettingsPause);

// --- Forza-Style 360° Cinematic Photo Mode (Freeze-Frame + Free Orbit + PNG Watermark Export!) ---
const btnPhotoMode = document.getElementById('btn-photo-mode');
const photoModeBar = document.getElementById('photo-mode-bar');
const btnPhotoCapture = document.getElementById('btn-photo-capture');
const photoShutterFlash = document.getElementById('photo-shutter-flash');

let photoModeActive = false;
let photoWeatherOverride = null;
const photoOrbit = { yaw: 0.65, pitch: 0.28, distance: 9.6, fov: 56, rollDeg: 0, dragging: false, lastX: 0, lastY: 0 };

function enterPhotoMode() {
  if (!raceActive || photoModeActive || introPlaying || storyBriefingActive) return;
  photoModeActive = true;
  raceActive = false;
  // Always restore spotless exterior Luma701 (Pixar eyes + hide cockpit interior) in 360° Photo Mode!
  carMesh.setCockpitView?.(false);
  clearInputs();
  audio.update({ active: false });
  photoOrbit.yaw = 0.65;
  photoOrbit.pitch = 0.28;
  photoOrbit.distance = 9.6;

  hudTop.classList.add('hud-hidden');
  hudBottom.classList.add('hud-hidden');
  touchControlsEl?.classList.add('hud-hidden');
  driftBadgeEl.classList.add('hidden');
  takedownBanner.classList.add('hidden');
  wrongWayBanner.classList.add('hidden');
  photoModeBar?.classList.remove('hidden');
  photoModeBar?.style.setProperty('display', 'flex');
}

function exitPhotoMode() {
  if (!photoModeActive) return;
  photoModeActive = false;
  photoOrbit.dragging = false;
  if (photoWeatherOverride) {
    photoWeatherOverride = null;
    applyWeatherPreset(WEATHER_PRESETS[settings.weather] || WEATHER_PRESETS.sunny, trackMesh);
  }
  photoModeBar?.classList.add('hidden');
  photoModeBar?.style.setProperty('display', 'none');
  hudTop.classList.remove('hud-hidden');
  hudBottom.classList.remove('hud-hidden');
  touchControlsEl?.classList.remove('hud-hidden');
  carMesh.setCockpitView?.(cameraChase.getMode() === 'COCKPIT');
  raceActive = true;
}

document.getElementById('photo-weather-bar')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-photo-weather]');
  if (!btn || !photoModeActive) return;
  const wId = btn.dataset.photoWeather;
  const preset = WEATHER_PRESETS[wId];
  if (!preset) return;
  photoWeatherOverride = wId;
  applyWeatherPreset(preset, trackMesh);
});

function togglePhotoMode() {
  if (photoModeActive) exitPhotoMode();
  else enterPhotoMode();
}

function capturePhotoPng() {
  if (!photoModeActive) return;
  // Render crisp fresh frame immediately before copying WebGL canvas into 2D watermarked PNG
  cameraChase.updatePhotoOrbit(carState, photoOrbit);
  renderFrame(false);

  const srcCanvas = canvas;
  const out = document.createElement('canvas');
  out.width = srcCanvas.width;
  out.height = srcCanvas.height;
  const ctx = out.getContext('2d');
  ctx.drawImage(srcCanvas, 0, 0);

  // Subtle motorsport LUMAIRAM GP watermark in bottom-right corner
  const pad = Math.round(out.width * 0.022);
  ctx.save();
  ctx.font = `900 ${Math.max(18, Math.round(out.width * 0.022))}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.fillText('LUMAIRAM GP • LUMARUSH 3D', out.width - pad + 2, out.height - pad - 14);
  ctx.fillStyle = '#fde047';
  ctx.fillText('LUMAIRAM GP • LUMARUSH 3D', out.width - pad, out.height - pad - 16);
  ctx.font = `700 ${Math.max(12, Math.round(out.width * 0.012))}px system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
  const photoSpd = formatDisplaySpeed(carState.speed, settings.speedUnit);
  ctx.fillText(`Vale Ensolarado • ${photoSpd.value} ${photoSpd.unitLabel}`, out.width - pad, out.height - pad);
  ctx.restore();

  // Camera shutter flash feedback
  if (photoShutterFlash) {
    photoShutterFlash.style.opacity = '0.82';
    setTimeout(() => {
      photoShutterFlash.style.opacity = '0';
    }, 90);
  }

  const link = document.createElement('a');
  link.download = `lumarush-lumairam-gp-${Date.now()}.png`;
  link.href = out.toDataURL('image/png');
  link.click();
}

btnPhotoMode?.addEventListener('click', togglePhotoMode);
btnPhotoExit?.addEventListener('click', exitPhotoMode);
btnPhotoCapture?.addEventListener('click', capturePhotoPng);

const PHOTO_CAMERA_PRESETS = {
  hero: { yaw: 0.65, pitch: 0.24, distance: 8.6 },
  side: { yaw: Math.PI / 2, pitch: 0.14, distance: 7.4 },
  rear: { yaw: Math.PI - 0.35, pitch: 0.22, distance: 7.8 },
  drone: { yaw: 0.55, pitch: 1.08, distance: 10.5 },
};
photoModeBar?.querySelectorAll('[data-photo-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const preset = PHOTO_CAMERA_PRESETS[btn.dataset.photoPreset];
    if (!preset) return;
    photoOrbit.yaw = preset.yaw;
    photoOrbit.pitch = preset.pitch;
    photoOrbit.distance = preset.distance;
    photoOrbit.fov = 56;
    photoOrbit.rollDeg = 0;
    const fovEl = document.getElementById('photo-fov-slider');
    const rollEl = document.getElementById('photo-roll-slider');
    if (fovEl) fovEl.value = '56';
    if (rollEl) rollEl.value = '0';
  });
});

document.getElementById('photo-fov-slider')?.addEventListener('input', (e) => {
  photoOrbit.fov = Number(e.target.value) || 56;
});
document.getElementById('photo-roll-slider')?.addEventListener('input', (e) => {
  photoOrbit.rollDeg = Number(e.target.value) || 0;
});

// Mobile 2-finger pinch-to-zoom inside 360° Photo Mode
let lastPhotoPinchDist = 0;
canvas.addEventListener('touchmove', (e) => {
  if (!photoModeActive || e.touches.length !== 2) {
    lastPhotoPinchDist = 0;
    return;
  }
  const dx = e.touches[0].clientX - e.touches[1].clientX;
  const dy = e.touches[0].clientY - e.touches[1].clientY;
  const dist = Math.hypot(dx, dy);
  if (lastPhotoPinchDist > 0) {
    const delta = (lastPhotoPinchDist - dist) * 0.032;
    photoOrbit.distance = Math.max(3.8, Math.min(19.0, photoOrbit.distance + delta));
  }
  lastPhotoPinchDist = dist;
}, { passive: true });
canvas.addEventListener('touchend', () => {
  lastPhotoPinchDist = 0;
}, { passive: true });

canvas.addEventListener('pointerdown', (e) => {
  if (!photoModeActive) return;
  photoOrbit.dragging = true;
  photoOrbit.lastX = e.clientX;
  photoOrbit.lastY = e.clientY;
});
window.addEventListener('pointermove', (e) => {
  if (!photoModeActive || !photoOrbit.dragging) return;
  const dx = e.clientX - photoOrbit.lastX;
  const dy = e.clientY - photoOrbit.lastY;
  photoOrbit.lastX = e.clientX;
  photoOrbit.lastY = e.clientY;
  photoOrbit.yaw -= dx * 0.008;
  photoOrbit.pitch = Math.max(0.06, Math.min(1.18, photoOrbit.pitch + dy * 0.006));
});
window.addEventListener('pointerup', () => {
  photoOrbit.dragging = false;
});
canvas.addEventListener(
  'wheel',
  (e) => {
    if (!photoModeActive) return;
    e.preventDefault();
    photoOrbit.distance = Math.max(3.8, Math.min(19.0, photoOrbit.distance + e.deltaY * 0.01));
  },
  { passive: false },
);

function handleCollisionFeedback(collision, fxEngine) {
  if (collision.takedowns.length > 0) {
    for (const td of collision.takedowns) {
      fxEngine.triggerExplosion(td.x, td.y, td.z);
      audio.playTakedown();
      takedownBanner.textContent = `💥 TAKEDOWN! ${td.bot.name.toUpperCase()} DESTRUÍDO!`;
      takedownBanner.classList.remove('hidden');
      takedownBannerTimer = 1.8;
    }
  } else if (collision.bumped && carBumpCooldown === 0) {
    audio.playWallBump(0.55);
    carBumpCooldown = 0.22;
  }
}

// High-refresh 120Hz simulation loop (capped cleanly at 120 FPS) + live FPS meter
const MAX_FPS = 120;
const MIN_FRAME_INTERVAL_MS = 1000 / MAX_FPS;
const FIXED_DT = 1 / 120;
let accumulator = 0;
let smashSlowMoTimer = 0;
let lastTimestamp = performance.now();
let fpsFrames = 0;
let fpsAccum = 0;
let minimapAccum = 0;
const minimapBotsBuf = [];
const lanRivalsBuf = [];
const activePhysicsConfig = { ...DEFAULT_CAR_CONFIG, weatherGripFactor: 1.0 };

// Dirty-check cache to avoid redundant DOM writes & layout thrashing every frame
const hudCache = {
  pos: '',
  kmh: -1,
  gear: '',
  redline: false,
  leftBlink: null,
  rightBlink: null,
  hlLabel: '',
  hlActive: null,
  hlHigh: null,
  rpmPct: -1,
  rushOpacity: '',
  boosting: null,
  lap: '',
  time: '',
  wrongWayText: '',
  wrongWayHidden: null,
  p2Pos: '',
  p2Lap: '',
  p2Kmh: -1,
  turboPct: -1,
  turboLevel2: null,
  turboLabel: '',
  driftText: '',
  driftHidden: null,
  driftTurbo: null,
};

function renderLoop(now) {
  const rawFrameMs = now - lastTimestamp;
  if (rawFrameMs < minFrameIntervalMs - 0.35) {
    requestAnimationFrame(renderLoop);
    return;
  }
  const frameDt = Math.min(0.05, Math.max(0, rawFrameMs / 1000));
  lastTimestamp = now;

  // Dynamic Resolution Scaling (active during live racing; full native 1.0 in Photo Mode & menus)
  if (raceActive && !photoModeActive && countdownTimer <= 0) {
    const drs = drsGovernor.step(rawFrameMs);
    if (drs.changed) {
      setDynamicResolutionScale(drs.scale);
    }
  } else if (drsGovernor.getScale() !== 1.0) {
    const r = drsGovernor.reset();
    if (r.changed) setDynamicResolutionScale(1.0);
  }

  fpsFrames += 1;
  fpsAccum += frameDt;
  if (fpsAccum >= 0.4) {
    fpsValueEl.textContent = String(Math.round(fpsFrames / fpsAccum));
    fpsFrames = 0;
    fpsAccum = 0;
  }

  const split = isSplitScreen();
  const pad1 = gamepadManager.poll(0);
  const pad2 = split ? gamepadManager.poll(1) : null;
  const activeInput = mergeDriveInput(input, pad1);
  if (settings.mobileSteerMode === 'tilt') {
    const tiltAxis = tiltSteerController.getSteerAxis();
    if (tiltGaugeDotEl) {
      const shiftPx = (-tiltAxis * 42).toFixed(1);
      tiltGaugeDotEl.style.transform = `translate(calc(-50% + ${shiftPx}px), -50%)`;
      tiltGaugeDotEl.style.background = Math.abs(tiltAxis) > 0.72 ? '#facc15' : '#38bdf8';
    }
    if (!activeInput.left && !activeInput.right && !activeInput.steerAxis && tiltAxis !== 0) {
      activeInput.steerAxis = tiltAxis;
    }
  } else if (settings.mobileSteerMode === 'wheel' && !activeInput.left && !activeInput.right && !activeInput.steerAxis) {
    const wheelAxis = virtualWheelController.getSteerAxis();
    if (wheelAxis !== 0) {
      activeInput.steerAxis = wheelAxis;
    }
  }
  if (settings.steeringAssist && !activeInput.left && !activeInput.right) {
    const assistAxis = computeSteeringAssistAxis(carState, track);
    if (assistAxis !== 0) {
      activeInput.steerAxis = Math.max(-1, Math.min(1, (activeInput.steerAxis || 0) + assistAxis));
    }
  }
  if (
    isMobilePlatform &&
    settings.autoAccelerate &&
    raceActive &&
    countdownTimer <= 0 &&
    !carState.finished &&
    !activeInput.backward &&
    !(activeInput.brake > 0)
  ) {
    activeInput.forward = true;
    activeInput.throttle = Math.max(activeInput.throttle || 0, 1);
  }
  const activeInputP2 = split ? mergeDriveInput(inputP2, pad2) : inputP2;

  // Gamepad edge-triggered actions (Start from menu, Camera, Horn, Realign)
  if (!raceActive && pad1.startPressed && !introPlaying) {
    startNewRace(true);
  }
  if (raceActive && countdownTimer <= 0) {
    if (pad1.cameraPressed) cameraChase.toggleMode();
    if (pad1.hornPressed) audio.playHorn();
    if (pad1.realignPressed) {
      resetCarToTrack(carState, track);
      cameraChase.snap(carState);
    }
    if (split && pad2) {
      if (pad2.cameraPressed) cameraChaseP2?.toggleMode();
      if (pad2.realignPressed) {
        resetCarToTrack(carStateP2, track);
        cameraChaseP2?.snap(carStateP2);
      }
    }
  }

  if (raceActive) {
    if (countdownTimer > 0) {
      const revThrottle = activeInput.throttle ?? (activeInput.forward ? 1 : 0);
      if (revThrottle > 0.2) {
        carState.launchRevCharge = Math.min(1, (carState.launchRevCharge || 0) + frameDt * 0.58 * revThrottle);
        carState.chassisPitch += (-0.032 * revThrottle - carState.chassisPitch) * Math.min(1, 10 * frameDt);
      } else {
        carState.launchRevCharge = Math.max(0, (carState.launchRevCharge || 0) - frameDt * 0.65);
        carState.chassisPitch += (0 - carState.chassisPitch) * Math.min(1, 10 * frameDt);
      }

      countdownTimer = Math.max(0, countdownTimer - frameDt);
      if (launchControlHudEl) {
        const lg = computeLaunchGaugeState(carState.launchRevCharge || 0);
        launchControlHudEl.classList.toggle('hidden', countdownTimer <= 0);
        launchControlHudEl.classList.toggle('zone-sweet', lg.zone === 'sweet');
        launchControlHudEl.classList.toggle('zone-over', lg.zone === 'over');
        if (launchControlFillEl) launchControlFillEl.style.width = `${lg.pct}%`;
        if (launchControlLabelEl && launchControlLabelEl.textContent !== lg.label) {
          launchControlLabelEl.textContent = lg.label;
        }
      }
      const stepNum = Math.ceil(countdownTimer / 0.8);
      if (stepNum !== lastCountdownInt && stepNum > 0) {
        lastCountdownInt = stepNum;
        countdownBanner.textContent = String(stepNum);
        countdownBanner.classList.remove('hidden', 'go');
        audio.playCountdownBeep(false);
        const phase = stepNum >= 3 ? 'red3' : stepNum === 2 ? 'red2' : 'red1';
        trackMesh.userData.setStartLights?.(phase);
      } else if (countdownTimer === 0) {
        countdownBanner.textContent = getVoiceTracks(settings.language).goText;
        countdownBanner.classList.remove('hidden');
        countdownBanner.classList.add('go');
        audio.playCountdownBeep(true);
        trackMesh.userData.setStartLights?.('green');
        const gotPerfectLaunch = triggerLaunchControl(carState, carState.launchRevCharge);
        if (gotPerfectLaunch) {
          audio.playMiniTurbo();
          gamepadManager.rumble(0, 0.75, 0.9, 260);
          hapticsController.trigger('boost');
          takedownBanner.textContent = '🚀 LARGADA TURBO! PNEUS CANTANDO!';
          takedownBanner.classList.remove('hidden');
          takedownBannerTimer = 1.65;
        }
        setTimeout(() => countdownBanner.classList.add('hidden'), 550);
        setTimeout(() => trackMesh.userData.setStartLights?.('idle'), 2400);
      }
      carMesh.syncFromState(carState, true);
      if (split && carMeshP2) carMeshP2?.syncFromState(carStateP2, true);
      bots.forEach((b, i) => botMeshes[i].syncFromState(b, true, carState.x, carState.z));
      updateWorld(frameDt, carState.x, carState.z);
      cameraChase.update(carState, frameDt, DEFAULT_CAR_CONFIG.maxSpeed);
      if (split && cameraChaseP2) cameraChaseP2?.update(carStateP2, frameDt, DEFAULT_CAR_CONFIG.maxSpeed);
      const isCockpitCountdown = cameraChase.getMode() === 'COCKPIT' && !photoModeActive;
      carMesh.setCockpitView?.(isCockpitCountdown);
      carMesh.updateCockpit?.({
        steerAngle: carState.steerAngle || 0,
        kmh: 0,
        rpm: 0.14 + (carState.launchRevCharge || 0) * 0.64,
        gear: '1',
        boostPct: 0,
        lightSnap: null,
        isRaining: settings.weather === 'rain',
        renderer,
        scene,
        carState,
        speedUnit: settings.speedUnit,
        lapTimeSec: 0,
        dt: frameDt,
      });
      audio.update({
        speed: 0,
        maxSpeed: DEFAULT_CAR_CONFIG.maxSpeed,
        rpm: 0.14 + (carState.launchRevCharge || 0) * 0.64,
        throttle: revThrottle > 0.1 ? revThrottle : 0,
        isBraking: false,
        isDrifting: false,
        isWheelspinning: false,
        gear: 1,
        boostActive: false,
        active: true,
      });
    } else {
      if (takedownBannerTimer > 0) {
        takedownBannerTimer = Math.max(0, takedownBannerTimer - frameDt);
        if (takedownBannerTimer === 0) takedownBanner.classList.add('hidden');
      }
      if (carBumpCooldown > 0) {
        carBumpCooldown = Math.max(0, carBumpCooldown - frameDt);
      }

      // Burnout-style brief cinematic slow-motion hit-stop when shattering a guardrail!
      let simScale = 1.0;
      if (smashSlowMoTimer > 0) {
        smashSlowMoTimer = Math.max(0, smashSlowMoTimer - frameDt);
        simScale = 0.28;
      }
      const simFrameDt = frameDt * simScale;

      let activeWeather = WEATHER_PRESETS[settings.weather] || WEATHER_PRESETS.sunny;
      if (settings.weather === 'dynamic') {
        dynamicWeatherElapsed += frameDt;
        activeWeather = sampleDynamicWeather(dynamicWeatherElapsed, WEATHER_PRESETS);
        dynamicWeatherSyncAcc += frameDt;
        if (dynamicWeatherSyncAcc >= 0.066) {
          dynamicWeatherSyncAcc = 0;
          applyWeatherPreset(activeWeather, trackMesh);
        }
      }
      const effectiveWeatherId = activeWeather.dominantPhase || activeWeather.id || 'sunny';
      activePhysicsConfig.weatherGripFactor = activeWeather.gripFactor ?? 1.0;
      // Mobile uses 60 Hz physics step (max 2 substeps) to prevent the 6-substep CPU spiral-of-death on slow frames
      const physicsStepDt = isMobilePlatform ? (1 / 60) : FIXED_DT;
      const maxSubsteps = isMobilePlatform ? 2 : 6;
      accumulator += simFrameDt;
      let substeps = 0;
      while (accumulator >= physicsStepDt && substeps < maxSubsteps) {
        substeps += 1;
        const driveInputP1 = carState.finished
          ? computeAutopilotInput(carState, track, {
              targetLane: split ? -3.0 : 0,
              maxSpeed: DEFAULT_CAR_CONFIG.maxSpeed,
            })
          : activeInput;
        stepCarPhysics(carState, driveInputP1, track, physicsStepDt, activePhysicsConfig);
        if (split) {
          const driveInputP2 = carStateP2.finished
            ? computeAutopilotInput(carStateP2, track, {
                targetLane: 3.0,
                maxSpeed: DEFAULT_CAR_CONFIG.maxSpeed,
              })
            : activeInputP2;
          stepCarPhysics(carStateP2, driveInputP2, track, physicsStepDt, activePhysicsConfig);
        }
        for (const bot of bots) {
          stepBotRacer(bot, carState, track, physicsStepDt, settings.difficulty, bots);
        }
        applySlipstreamDrafting(carState, bots, physicsStepDt, DEFAULT_CAR_CONFIG);
        if (split) {
          applySlipstreamDrafting(carStateP2, bots, physicsStepDt, DEFAULT_CAR_CONFIG);
        }

        handleCollisionFeedback(resolveCarCollisions(carState, bots, track), carFx);
        if (split) {
          handleCollisionFeedback(resolveCarCollisions(carStateP2, bots, track), carFxP2);
          if (resolvePlayerVsPlayerCollision(carState, carStateP2) && carBumpCooldown === 0) {
            audio.playWallBump(0.6);
            carBumpCooldown = 0.22;
          }
        }
        accumulator -= physicsStepDt;
      }
      if (accumulator > physicsStepDt * maxSubsteps) {
        accumulator = 0;
      }

      carState.isRaining = Boolean(activeWeather.rain);
      carState.roadWetness = activeWeather.wetness ?? (activeWeather.rain ? 1 : 0);
      carMesh.syncFromState(carState, true);
      carFx.update(simFrameDt, carState);

      // O1 Ghost Lap 10 Hz telemetry recording, Personal Best validation & live holographic ghost replay
      if (ghostRecorder && !carState.finished) {
        ghostRecorder.record(carState, carState.currentLapTime);
      }
      if (carState.lapTimes.length > prevCompletedLaps) {
        const latestLapSec = carState.lapTimes[carState.lapTimes.length - 1];
        prevCompletedLaps = carState.lapTimes.length;
        if (ghostRecorder) {
          const lapGhost = ghostRecorder.finalize(latestLapSec);
          const saveRes = saveBestGhost(lapGhost);
          const boardRes = submitVerifiedLap(lapGhost, { pilotId: pilotProfile.pilotId, source: 'local' });
          // Check Today's Daily Challenge medal upgrade when weather matches (O4)
          if (settings.weather === activeDailyChallenge.weather) {
            const dailyRes = recordDailyChallengeResult(pilotProfile, activeDailyChallenge, lapGhost.lapTimeMs);
            if (dailyRes.upgraded) {
              pilotProfile = savePilotProfile(dailyRes.profile);
              const medalIcon = dailyRes.medal === 'gold' ? '🥇 OURO' : dailyRes.medal === 'silver' ? '🥈 PRATA' : '🥉 BRONZE';
              takedownBanner.textContent = `⚡ DESAFIO DIÁRIO: ${medalIcon}! (+${dailyRes.bonusXp} XP)`;
              takedownBanner.classList.remove('hidden');
              takedownBannerTimer = 2.6;
            }
          }
          if (saveRes.saved && saveRes.isNewRecord) {
            raceScoredRecord = true;
            if (!selectedChallengeGhost) activeGhost = lapGhost;
            pilotProfile.bestLaps[`${track.id}:${settings.weather}`] = lapGhost.lapTimeMs;
            pilotProfile = savePilotProfile(pilotProfile);
            cloudSync.uploadLap(lapGhost, pilotProfile.pilotId).catch(() => {});
            const rankTag = boardRes.rank ? ` • #${boardRes.rank} no Ranking!` : '';
            takedownBanner.textContent = `👻 NOVO RECORDE! ${formatGhostTime(lapGhost.lapTimeMs)}${rankTag}`;
            takedownBanner.classList.remove('hidden');
            takedownBannerTimer = 2.4;
          }
          ghostRecorder.reset();
        }
      }
      ghostCar.update(activeGhost, carState, !split && !carState.finished);

      cameraChase.update(carState, frameDt, DEFAULT_CAR_CONFIG.maxSpeed);
      lanClient.sendState(carState, settings.carPreset);
      onlineRoomClient.sendState(carState, settings.carPreset, settings.playerName || pilotProfile.pilotName);

      if (split) {
        carStateP2.isRaining = Boolean(activeWeather.rain);
        carStateP2.roadWetness = activeWeather.wetness ?? (activeWeather.rain ? 1 : 0);
        carMeshP2?.syncFromState(carStateP2, true);
        carFxP2?.update(simFrameDt, carStateP2);
        cameraChaseP2?.update(carStateP2, frameDt, DEFAULT_CAR_CONFIG.maxSpeed);
      } else {
        if (carMeshP2) carMeshP2.root.visible = false;
      }

      bots.forEach((b, i) => botMeshes[i].syncFromState(b, true, carState.x, carState.z));
      updateWorld(frameDt, carState.x, carState.z);
      const { gear, rpm } = computeGearAndRpm(carState.speed, DEFAULT_CAR_CONFIG.maxSpeed);
      windshieldRain.update({
        dt: frameDt,
        speedRatio: Math.abs(carState.speed) / DEFAULT_CAR_CONFIG.maxSpeed,
        isCockpit: cameraChase.getMode?.() === 'COCKPIT',
        rainIntensity: activeWeather.rainIntensity ?? (activeWeather.rain ? 1 : 0),
      });

      const audioEvents = audio.update({
        speed: carState.speed,
        maxSpeed: DEFAULT_CAR_CONFIG.maxSpeed,
        rpm,
        throttle: carState.finished ? 0.32 : (activeInput.throttle ?? (activeInput.forward ? 1 : 0)),
        isBraking: Boolean(carState.braking),
        isDrifting: Boolean(carState.drifting),
        isWheelspinning: (carState.wheelspin || 0) > 0.25,
        slipAngle: carState.slipAngle || 0,
        roadWetness: carState.roadWetness || 0,
        surfaceType: carState.surfaceType || 'asphalt',
        onBridge: carState.y > 5.0 && !carState.airborne,
        nearGrandstand: carState.progress < 0.06 || carState.progress > 0.94,
        isRaining: Boolean(activeWeather.rain),
        isCockpit: cameraChase.getMode?.() === 'COCKPIT',
        gear,
        boostActive: Boolean(carState.boostActive),
        active: true,
      });

      // Visual exhaust backfire pop flashes + Cockpit torque shift-kick & mobile haptic tap synced with Flat-6 shifts!
      if (audioEvents && (audioEvents.didBackfire || audioEvents.didShift)) {
        carFx.triggerBackfire(carState);
        if (audioEvents.didShift) {
          cameraChase.triggerShiftKick?.(0.95);
          hapticsController.trigger('shift');
        }
      }
      if (!carState.finished) {
        const doppler = computeRivalDopplerWhoosh(carState, bots);
        if (doppler.trigger) {
          audio.playRivalPassBy?.(doppler.pan, doppler.intensity);
        }
      }

      if (carState.justLandedJump) {
        hapticsController.trigger('landing');
      }
      if (carState.onCurb && !carState.airborne && Math.abs(carState.speed) > 12) {
        hapticsController.trigger('curb');
      }
      if (carState.justCrossedCheckpoint >= 0) {
        hapticsController.trigger('checkpoint');
        const splitInfo = sectorDeltaTracker.recordSector(
          carState.justCrossedCheckpoint,
          carState.lastSectorSplitTime || carState.currentLapTime,
        );
        if (splitInfo && sectorDeltaToastEl) {
          sectorDeltaToastEl.textContent = splitInfo.text;
          sectorDeltaToastEl.classList.remove('hidden', 'is-faster', 'is-slower');
          if (splitInfo.status === 'faster') sectorDeltaToastEl.classList.add('is-faster');
          else if (splitInfo.status === 'slower') sectorDeltaToastEl.classList.add('is-slower');
          sectorDeltaTimer = 2.1;
        }
      }
      if (sectorDeltaTimer > 0) {
        sectorDeltaTimer = Math.max(0, sectorDeltaTimer - frameDt);
        if (sectorDeltaTimer === 0) sectorDeltaToastEl?.classList.add('hidden');
      }
      if (carState.wallHit && carState.wallHitImpact >= 0.45) {
        hapticsController.trigger('collision');
      }

      if (carState.justBrokeGuardrail) {
        trackMesh.userData.shatterGuardrailAt?.(carState.justBrokeGuardrail);
        carFx.triggerGuardrailSmash(carState.justBrokeGuardrail);
        cameraChase.triggerImpactPunch(1.15);
        smashSlowMoTimer = 0.14;
        audio.playGuardrailSmash();
        gamepadManager.rumble(0, 1.0, 0.92, 320);
        hapticsController.trigger('takedown');
        takedownBanner.textContent = '💥 GRADE QUEBRADA! SAÍDA DE PISTA!';
        takedownBanner.classList.remove('hidden');
        takedownBannerTimer = 1.7;
      }
      if (split && carStateP2.justBrokeGuardrail) {
        trackMesh.userData.shatterGuardrailAt?.(carStateP2.justBrokeGuardrail);
        carFxP2?.triggerGuardrailSmash(carStateP2.justBrokeGuardrail);
        cameraChaseP2?.triggerImpactPunch(1.1);
        audio.playGuardrailSmash();
        gamepadManager.rumble(1, 0.95, 0.85, 280);
      }
      if (carState.justAutoRestored) {
        cameraChase.snap(carState);
        takedownBanner.textContent = '✅ RESTAURADO NO ÚLTIMO CHECKPOINT!';
        takedownBanner.classList.remove('hidden');
        takedownBannerTimer = 1.6;
      }
      if (carState.justCrossedCheckpoint >= 0) {
        const cpIdx = carState.justCrossedCheckpoint;
        const sectorNum = cpIdx + 1;
        const totalSectors = track.checkpoints?.length || 4;
        trackMesh.userData.triggerCheckpointFlash?.(cpIdx);
        audio.playCheckpointChime?.(sectorNum);
        gamepadManager.rumble(0, 0.18, 0.26, 95);
        triggerHaptic(18);
        if (takedownBannerTimer <= 0.15) {
          const splitSec = (carState.lastSectorSplitTime || carState.currentLapTime || 0).toFixed(2);
          takedownBanner.textContent = `🏁 SETOR ${sectorNum}/${totalSectors} • ${splitSec}s`;
          takedownBanner.classList.remove('hidden');
          takedownBannerTimer = 1.25;
        }
      }
      if (split && carStateP2.justCrossedCheckpoint >= 0) {
        trackMesh.userData.triggerCheckpointFlash?.(carStateP2.justCrossedCheckpoint);
        gamepadManager.rumble(1, 0.18, 0.24, 90);
      }
      if (carState.justLandedJump) {
        audio.playImpact(0.58);
        audio.playMiniTurbo();
        cameraChase.triggerImpactPunch(0.52);
        gamepadManager.rumble(0, 0.8, 0.7, 230);
        takedownBanner.textContent = `🚀 SALTO RADICAL! ${carState.lastJumpAirTime.toFixed(1)}s NO AR • +NITRO!`;
        takedownBanner.classList.remove('hidden');
        takedownBannerTimer = 1.8;
      }
      if (carState.boostActive && !prevBoostActive) {
        audio.playMiniTurbo();
        gamepadManager.rumble(0, 0.55, 0.85, 220);
        triggerHaptic(32);
      }
      if (carState.wallHit && !prevWallHit) {
        audio.playImpact(Math.max(0.35, carState.wallHitImpact || 0.6));
        gamepadManager.rumble(0, 0.9, 0.5, 170);
        triggerHaptic(45);
      }
      if (carState.offTrack && Math.abs(carState.speed) > 5) {
        gamepadManager.rumble(0, 0.34, 0.56, 95);
      } else if (carState.drifting || carState.onCurb) {
        gamepadManager.rumble(0, 0.16, 0.28, 95);
      }
      prevBoostActive = Boolean(carState.boostActive);
      prevWallHit = Boolean(carState.wallHit);

      // Standings & HUD update (zero-alloc fast path when no LAN peers are connected)
      let allRivals = bots;
      if (lanPeers.size > 0) {
        lanRivalsBuf.length = 0;
        for (let i = 0; i < bots.length; i++) lanRivalsBuf.push(bots[i]);
        for (const [id, peer] of lanPeers.entries()) {
          lanRivalsBuf.push({
            id: `lan-${id}`,
            name: `LAN ${id}`,
            lap: peer.state.lap ?? 1,
            progress: peer.state.progress ?? 0,
            crossedStart: Boolean(peer.state.crossedStart),
            totalLaps: track.laps,
            finished: Boolean(peer.state.finished),
            finishTime: peer.state.finishTime ?? null,
            totalTime: carState.totalTime,
          });
        }
        allRivals = lanRivalsBuf;
      }
      const totalRacers = allRivals.length + (split ? 2 : 1);
      const { entries: raceEntries, playerRank, player2Rank } = computeRaceStandings(
        carState,
        allRivals,
        split ? carStateP2 : null,
        settings.playerName,
      );

      // Comandante Amilton Live Co-Pilot Radio (Story Mode)
      if (amiltonRadioTimer > 0) {
        amiltonRadioTimer = Math.max(0, amiltonRadioTimer - frameDt);
        if (amiltonRadioTimer === 0) amiltonRadioToast?.classList.add('hidden');
      }
      if (amiltonRadio && !carState.finished) {
        const justBoosted = Boolean(carState.boostActive) && !prevBoostActive;
        const callout = amiltonRadio.evaluate(carState.totalTime, {
          rank: playerRank,
          lap: carState.lap,
          totalLaps: carState.totalLaps,
          justLaunched: pendingLaunchCallout,
          justBoosted,
          justLandedJump: Boolean(carState.justLandedJump),
          justBrokeGuardrail: Boolean(carState.justBrokeGuardrail),
          takedownName: lastTakedownRivalName,
        });
        pendingLaunchCallout = false;
        lastTakedownRivalName = null;
        if (callout) showAmiltonRadio(callout);
      }
      const kmh = speedToKmh(carState.speed);
      const posText = `${playerRank}º / ${totalRacers}`;
      if (hudCache.pos !== posText) {
        hudCache.pos = posText;
        posValueEl.textContent = posText;
      }
      const displaySpd = formatDisplaySpeed(carState.speed, settings.speedUnit);
      if (hudCache.kmh !== displaySpd.value) {
        hudCache.kmh = displaySpd.value;
        speedValueEl.textContent = String(displaySpd.value);
      }
      if (gearBadgeEl) {
        const gearText = carState.reversing ? 'R' : String(gear);
        const isRedline = !carState.reversing && rpm > 0.88;
        if (hudCache.gear !== gearText) {
          hudCache.gear = gearText;
          gearBadgeEl.textContent = gearText;
        }
        if (hudCache.redline !== isRedline) {
          hudCache.redline = isRedline;
          gearBadgeEl.classList.toggle('redline', isRedline);
        }
      }

      // Step Luma701 full interactive automotive lighting (Headlights L, Turn Signals Q/E, Hazards X, Brake & Reverse!)
      const lightSnap = stepVehicleLights(vehicleLights, {
        dt: frameDt,
        steerInput: carState.steerInput || 0,
        weatherId: effectiveWeatherId,
        braking: Boolean(carState.braking),
        hardBraking: Boolean(carState.hardBraking),
        reversing: Boolean(carState.reversing),
      });
      const hlTint = effectiveWeatherId === 'sunset' ? '#fef3c7' : '#e0f2fe';
      const activeGfx = resolveEffectiveGraphicsPreset(GRAPHICS_PRESETS[settings.graphics] || GRAPHICS_PRESETS.medium, isMobilePlatform);
      const envRig = computeEnvironmentLightRig(lightSnap, {
        weatherId: effectiveWeatherId,
        enabled: Boolean(activeGfx.dynamicCarLights),
      });
      carMesh.applyLightState?.(lightSnap, hlTint, envRig);
      const isCockpitCam = cameraChase.getMode() === 'COCKPIT' && !photoModeActive;
      carMesh.setCockpitView?.(isCockpitCam);
      carMesh.updateCockpit?.({
        steerAngle: carState.steerAngle || 0,
        kmh,
        rpm,
        gear: carState.reversing ? 'R' : String(gear),
        boostPct: carState.boostActive ? 1 : (carState.driftCharge || 0) / 100,
        lightSnap,
        isRaining: Boolean(activeWeather.rain),
        renderer,
        scene,
        carState,
        speedUnit: settings.speedUnit,
        lapTimeSec: carState.currentLapTime || 0,
        dt: frameDt,
      });
      if (lightSnap.relayTick) {
        audio.playBlinkerRelay?.(lightSnap.relayTick === 'tick');
      }
      if (hudIndLeftEl && hudCache.leftBlink !== Boolean(lightSnap.leftBlink)) {
        hudCache.leftBlink = Boolean(lightSnap.leftBlink);
        hudIndLeftEl.style.opacity = hudCache.leftBlink ? '1' : '0.2';
        hudIndLeftEl.style.textShadow = hudCache.leftBlink ? '0 0 10px #22c55e' : 'none';
        mobileActLeftBtn?.classList.toggle('active-blink', hudCache.leftBlink);
      }
      if (hudIndRightEl && hudCache.rightBlink !== Boolean(lightSnap.rightBlink)) {
        hudCache.rightBlink = Boolean(lightSnap.rightBlink);
        hudIndRightEl.style.opacity = hudCache.rightBlink ? '1' : '0.2';
        hudIndRightEl.style.textShadow = hudCache.rightBlink ? '0 0 10px #22c55e' : 'none';
        mobileActRightBtn?.classList.toggle('active-blink', hudCache.rightBlink);
      }
      const hazardActive = Boolean(lightSnap.leftBlink && lightSnap.rightBlink);
      if (mobileActHazardBtn && hudCache.hazardActive !== hazardActive) {
        hudCache.hazardActive = hazardActive;
        mobileActHazardBtn.classList.toggle('active-hazard', hazardActive);
      }
      if (hudIndHeadlightEl) {
        const hlLabel =
          lightSnap.headlightLevel >= 2
            ? '🔦 ALTO'
            : lightSnap.headlightLevel === 1
              ? '💡 BAIXO'
              : lightSnap.headlightMode === 'off'
                ? '💡 OFF'
                : '💡 AUTO';
        const hlActive = lightSnap.headlightLevel > 0;
        const hlHigh = lightSnap.headlightLevel >= 2;
        if (hudCache.hlLabel !== hlLabel) {
          hudCache.hlLabel = hlLabel;
          hudIndHeadlightEl.textContent = hlLabel;
        }
        if (hudCache.hlActive !== hlActive) {
          hudCache.hlActive = hlActive;
          hudIndHeadlightEl.style.opacity = hlActive ? '1' : '0.36';
          mobileActHeadlightBtn?.classList.toggle('active-light', hlActive);
        }
        if (hudCache.hlHigh !== hlHigh) {
          hudCache.hlHigh = hlHigh;
          hudIndHeadlightEl.style.color = hlHigh ? '#60a5fa' : '#38bdf8';
          if (mobileActHeadlightBtn) {
            mobileActHeadlightBtn.textContent = hlHigh ? '🔦' : '💡';
          }
        }
      }
      if (rpmFillEl) {
        const rpmPct = Math.round(rpm * 100);
        if (hudCache.rpmPct !== rpmPct) {
          hudCache.rpmPct = rpmPct;
          rpmFillEl.style.transform = `scaleX(${(rpmPct / 100).toFixed(2)})`;
        }
      }
      if (speedLinesEl) {
        const slipVis = computeSlipstreamVisualState(carState.slipstream, carState.slipstreamTarget);
        const rushOpacity = carState.boostActive
          ? 0.92
          : Math.max(slipVis.vignetteOpacity, Math.min(0.65, (kmh - 175) / 75));
        const opStr = Math.max(0, rushOpacity).toFixed(2);
        if (hudCache.rushOpacity !== opStr) {
          hudCache.rushOpacity = opStr;
          speedLinesEl.style.opacity = opStr;
        }
        if (slipstreamPillEl) {
          const showSlip = slipVis.active && !carState.boostActive && !photoModeActive;
          if (hudCache.slipHidden !== !showSlip) {
            hudCache.slipHidden = !showSlip;
            slipstreamPillEl.classList.toggle('hidden', !showSlip);
          }
          if (showSlip && hudCache.slipLabel !== slipVis.label) {
            hudCache.slipLabel = slipVis.label;
            slipstreamPillEl.textContent = slipVis.label;
          }
          if (hudCache.slipLocked !== slipVis.locked) {
            hudCache.slipLocked = slipVis.locked;
            slipstreamPillEl.classList.toggle('is-locked', slipVis.locked);
          }
        }
        if (slipVis.locked && !prevSlipstreamLocked) {
          hapticsController.trigger('drift');
        }
        prevSlipstreamLocked = slipVis.locked;
      }
      const isBoosting = Boolean(carState.boostActive);
      if (hudCache.boosting !== isBoosting) {
        hudCache.boosting = isBoosting;
        speedometerEl.classList.toggle('boosting', isBoosting);
      }
      const lapText = `${carState.lap} / ${carState.totalLaps}`;
      if (hudCache.lap !== lapText) {
        hudCache.lap = lapText;
        lapValueEl.textContent = lapText;
        const fl = detectFinalLapTransition({
          lap: carState.lap,
          totalLaps: carState.totalLaps,
          prevLap: prevTrackedLap,
          finished: carState.finished,
          language: settings.language,
        });
        document.querySelector('.hud-pill.hud-lap')?.classList.toggle('is-final-lap', fl.isFinalLap);
        if (fl.trigger) {
          takedownBanner.textContent = fl.bannerText;
          takedownBanner.classList.remove('hidden');
          takedownBannerTimer = 2.4;
          audio.playCheckpointChime?.(4);
          hapticsController.trigger('boost');
        }
        prevTrackedLap = carState.lap;
      }
      const timeText = formatTime(carState.totalTime);
      if (hudCache.time !== timeText) {
        hudCache.time = timeText;
        timeValueEl.textContent = timeText;
      }
      if (ghostDeltaEl) {
        ghostDeltaAccum += frameDt;
        if (ghostDeltaAccum >= 0.16) {
          ghostDeltaAccum = 0;
          const gd = activeGhost && !split && !carState.finished
            ? computeLiveGhostDelta(activeGhost, carState)
            : { active: false };
          ghostDeltaEl.classList.toggle('hidden', !gd.active);
          if (gd.active) {
            if (ghostDeltaEl.textContent !== gd.text) ghostDeltaEl.textContent = gd.text;
            ghostDeltaEl.classList.toggle('is-slower', !gd.faster);
          }
        }
      }
      let wwText = '';
      let wwHidden = true;
      if (carState.offTrack) {
        const rem = Math.max(0.1, 2.8 - (carState.offTrackTimer || 0)).toFixed(1);
        wwText = `⚠️ FORA DA PISTA! Restaurando no Checkpoint em ${rem}s...`;
        wwHidden = false;
      } else if (carState.wrongWay) {
        wwText = getStrings(settings.language).wrongWay;
        wwHidden = false;
      }
      if (hudCache.wrongWayHidden !== wwHidden) {
        hudCache.wrongWayHidden = wwHidden;
        wrongWayBanner.classList.toggle('hidden', wwHidden);
      }
      if (!wwHidden && hudCache.wrongWayText !== wwText) {
        hudCache.wrongWayText = wwText;
        wrongWayBanner.textContent = wwText;
      }

      if (split) {
        const p2PosText = `${player2Rank}º / ${totalRacers}`;
        const p2LapText = `V ${carStateP2.lap}/${carStateP2.totalLaps}`;
        const p2Kmh = speedToKmh(carStateP2.speed);
        if (hudCache.p2Pos !== p2PosText) {
          hudCache.p2Pos = p2PosText;
          hudP2Pos.textContent = p2PosText;
        }
        if (hudCache.p2Lap !== p2LapText) {
          hudCache.p2Lap = p2LapText;
          hudP2Lap.textContent = p2LapText;
        }
        if (hudCache.p2Kmh !== p2Kmh) {
          hudCache.p2Kmh = p2Kmh;
          hudP2Speed.textContent = String(p2Kmh);
        }
      }

      // Drift / Mini-Turbo HUD bar & badge (GPU scaleX + dirty-checking)
      let tPct = 0;
      let tLvl2 = false;
      let tLabel = isMobilePlatform ? '⚡ DRIFT TURBO' : 'DRIFT TURBO (SPACE)';
      let dText = '';
      let dHidden = true;
      let dTurbo = false;

      stepDriftScoreCombo(driftCombo, carState, frameDt);
      const driftPtsLabel =
        driftCombo.active && driftCombo.currentPoints >= 30
          ? ` +${Math.round(driftCombo.currentPoints * driftCombo.multiplier).toLocaleString('pt-BR')} ×${driftCombo.multiplier}`
          : '';
      if (carState.boostActive) {
        tPct = carState.boostDuration > 0
          ? Math.round((carState.boostTimer / carState.boostDuration) * 100)
          : 100;
        tLvl2 = true;
        tLabel = '⚡ MINI-TURBO!';
        dText = `⚡ MINI-TURBO!${driftPtsLabel}`;
        dHidden = false;
        dTurbo = true;
      } else if (carState.drifting) {
        tPct = Math.round(carState.driftCharge);
        tLvl2 = carState.driftLevel >= 2;
        tLabel = carState.counterSteering
          ? '🔥 CONTRA-ESTERÇO!'
          : carState.driftLevel >= 2
            ? '⚡ SUPER DRIFT!'
            : '🔥 DRIFT CHARGING';
        dText = (carState.counterSteering
          ? '🔥 DRIFT PERFEITO!'
          : carState.driftLevel >= 2
            ? '⚡ SUPER DRIFT!'
            : '🔥 DRIFT!') + driftPtsLabel;
        dHidden = false;
      } else if ((carState.slipstream || 0) > 0.25 && carState.slipstreamTarget) {
        tPct = Math.round(carState.slipstream * 100);
        tLabel = `🌬️ VÁCUO (${carState.slipstreamTarget.toUpperCase()})`;
        dText = `🌬️ VÁCUO EM ${carState.slipstreamTarget.toUpperCase()}! +VELOCIDADE`;
        dHidden = false;
      }

      if (hudCache.turboPct !== tPct) {
        hudCache.turboPct = tPct;
        turboFillEl.style.transform = `scaleX(${(Math.max(0, Math.min(100, tPct)) / 100).toFixed(2)})`;
      }
      if (hudCache.turboLevel2 !== tLvl2) {
        hudCache.turboLevel2 = tLvl2;
        turboFillEl.classList.toggle('level-2', tLvl2);
      }
      if (hudCache.turboLabel !== tLabel) {
        hudCache.turboLabel = tLabel;
        turboLabelEl.textContent = tLabel;
      }
      if (hudCache.driftHidden !== dHidden) {
        hudCache.driftHidden = dHidden;
        driftBadgeEl.classList.toggle('hidden', dHidden);
      }
      if (!dHidden && hudCache.driftText !== dText) {
        hudCache.driftText = dText;
        driftBadgeEl.textContent = dText;
      }
      if (hudCache.driftTurbo !== dTurbo) {
        hudCache.driftTurbo = dTurbo;
        driftBadgeEl.classList.toggle('turbo-active', dTurbo);
      }
      if (isMobilePlatform) {
        const pedalVis = computeMobilePedalVisualState({
          drifting: carState.drifting,
          driftLevel: carState.driftLevel,
          boostActive: carState.boostActive,
          braking: carState.braking,
        });
        if (hudCache.mobileDriftTier !== pedalVis.driftTier) {
          hudCache.mobileDriftTier = pedalVis.driftTier;
          const driftBtn = document.querySelector('#touch-controls .touch-drift');
          if (driftBtn) {
            driftBtn.classList.toggle('drift-gold', pedalVis.driftTier === 'gold');
            driftBtn.classList.toggle('drift-super', pedalVis.driftTier === 'super');
            driftBtn.classList.toggle('drift-boost', pedalVis.driftTier === 'boost');
          }
        }
        if (hudCache.mobileBrakeActive !== pedalVis.brakeActive) {
          hudCache.mobileBrakeActive = pedalVis.brakeActive;
          const brakeBtn = document.querySelector('#touch-controls .touch-brake');
          if (brakeBtn) brakeBtn.classList.toggle('brake-active', pedalVis.brakeActive);
        }
      }

      if (telemetryHudEl) {
        const showTelemetry = Boolean(settings.telemetryEnabled && raceActive && !photoModeActive);
        telemetryHudEl.classList.toggle('hidden', !showTelemetry);
        if (showTelemetry) {
          const td = computeTelemetryDisplay(carState);
          if (telemetryGDotEl) {
            telemetryGDotEl.style.transform = `translate3d(${td.dotX}px, ${td.dotY}px, 0)`;
          }
          if (telemetryGValEl && telemetryGValEl.textContent !== td.totalGLabel) {
            telemetryGValEl.textContent = td.totalGLabel;
          }
          const slipTxt = `${td.slipDeg}°`;
          if (telemetrySlipValEl && telemetrySlipValEl.textContent !== slipTxt) {
            telemetrySlipValEl.textContent = slipTxt;
          }
          if (telemetryAeroValEl) {
            const aeroLabel = computeActiveAeroState(carState).label;
            if (telemetryAeroValEl.textContent !== aeroLabel) {
              telemetryAeroValEl.textContent = aeroLabel;
            }
          }
          if (telemetryTireValEl) {
            const tireInfo = computeTireThermalGrip(carState.tireTempC);
            const tireTxt = `${tireInfo.tempC}°C`;
            if (telemetryTireValEl.textContent !== tireTxt) {
              telemetryTireValEl.textContent = tireTxt;
              telemetryTireValEl.style.color = tireInfo.color;
            }
          }
          if (telemetryBrakeFillEl) {
            telemetryBrakeFillEl.style.width = `${td.brakePct}%`;
            telemetryBrakeFillEl.classList.toggle('is-hot', td.brakeHot);
          }
        }
      }

      if (proxLeftEl && proxRightEl) {
        const prox = !carState.finished && !photoModeActive
          ? computeRivalProximityArrows(carState, bots)
          : { left: 0, right: 0 };
        if (hudCache.proxL !== prox.left) {
          hudCache.proxL = prox.left;
          proxLeftEl.classList.toggle('hidden', prox.left === 0);
          proxLeftEl.classList.toggle('is-danger', prox.left === 2);
        }
        if (hudCache.proxR !== prox.right) {
          hudCache.proxR = prox.right;
          proxRightEl.classList.toggle('hidden', prox.right === 0);
          proxRightEl.classList.toggle('is-danger', prox.right === 2);
        }
      }

      if (kmh > raceTopSpeedKmh) raceTopSpeedKmh = kmh;
      if (carState.boostActive && !prevBoostActive) raceDriftBoostCount += 1;
      if (lastTakedownRivalName && hudCache.lastCountedTakedown !== lastTakedownRivalName) {
        hudCache.lastCountedTakedown = lastTakedownRivalName;
        raceTakedownCount += 1;
      }

      if (!postFinishMode && (carState.finished || (split && carStateP2.finished))) {
        postFinishMode = true;
        // Award Pilot Profile XP & progression cleanly on race finish (O2)
        const xpAward = awardRaceXp(pilotProfile, {
          rank: playerRank,
          totalRacers,
          isNewRecord: raceScoredRecord,
        });
        pilotProfile = savePilotProfile(xpAward.profile);
        notifyAndroidGameState('menu');
        finishBoardAccum = 0;
        audio.playVictoryFanfare();
        driftBadgeEl.classList.add('hidden');
        touchControlsEl?.classList.add('hud-hidden');
        const winnerIsP2 = split && carStateP2.finished && !carState.finished;
        finishRankEl.textContent = winnerIsP2
          ? formatRankTitle(player2Rank, 'J2')
          : formatRankTitle(playerRank, split ? 'J1' : '');
        const winState = winnerIsP2 ? carStateP2 : carState;
        finishTotalEl.textContent = formatTime(winState.finishTime ?? winState.totalTime);
        finishBestEl.textContent = formatTime(winState.bestLapTime ?? winState.totalTime);
        const summary = computeRaceTelemetrySummary({
          topSpeedKmh: raceTopSpeedKmh,
          takedownCount: raceTakedownCount,
          driftBoostCount: raceDriftBoostCount,
          rank: winnerIsP2 ? player2Rank : playerRank,
        });
        const topSpdEl = document.getElementById('finish-top-speed');
        const driftCntEl = document.getElementById('finish-drift-count');
        const tdCntEl = document.getElementById('finish-takedown-count');
        const awardsEl = document.getElementById('finish-awards-row');
        if (topSpdEl) topSpdEl.textContent = summary.topSpeedLabel;
        if (driftCntEl) driftCntEl.textContent = String(summary.driftBoostCount);
        if (tdCntEl) tdCntEl.textContent = String(summary.takedownCount);
        if (awardsEl) {
          awardsEl.innerHTML = summary.awards
            .map((a) => `<span class="finish-award-chip">${a}</span>`)
            .join('');
        }
        renderLiveFinishScoreboard(raceEntries);
        finishOverlay.classList.remove('hidden');
      } else if (postFinishMode) {
        finishBoardAccum += frameDt;
        if (finishBoardAccum >= 0.18) {
          finishBoardAccum = 0;
          renderLiveFinishScoreboard(raceEntries);
        }
      }
    }
  } else if (photoModeActive) {
    // Freeze-frame 360° Photo Mode: keyboard arrows also orbit smoothly!
    if (input.left) photoOrbit.yaw -= frameDt * 1.4;
    if (input.right) photoOrbit.yaw += frameDt * 1.4;
    if (input.forward) photoOrbit.distance = Math.max(3.8, photoOrbit.distance - frameDt * 6.5);
    if (input.backward) photoOrbit.distance = Math.min(19.0, photoOrbit.distance + frameDt * 6.5);
    cameraChase.updatePhotoOrbit(carState, photoOrbit);
    if (speedLinesEl) speedLinesEl.style.opacity = '0';
    audio.update({ active: false });
  } else {
    carMesh.syncFromState(carState, true);
    carMesh.setCockpitView?.(false);
    carMesh.updateCockpit?.({ steerAngle: 0, kmh: 0, rpm: 0.14, gear: '1', isCockpit: false, dt: frameDt });
    updateWorld(frameDt, carState.x, carState.z);
    if (storyBriefingActive) {
      cameraChase.update(carState, frameDt, DEFAULT_CAR_CONFIG.maxSpeed);
    } else if (!carState.finished) {
      cameraChase.updateShowroomOrbit(carState, frameDt);
    } else {
      cameraChase.update(carState, frameDt, DEFAULT_CAR_CONFIG.maxSpeed);
    }
    if (split && cameraChaseP2) cameraChaseP2?.update(carStateP2, frameDt, DEFAULT_CAR_CONFIG.maxSpeed);
    if (speedLinesEl) speedLinesEl.style.opacity = '0';
    audio.update({ active: false });
  }

  if (trackMesh.userData.updateAnimations) {
    trackMesh.userData.updateAnimations(frameDt);
  }
  if (minimap && raceActive) {
    minimapAccum += frameDt;
    if (minimapAccum >= 0.033) {
      minimapAccum = 0;
      const carColor = CAR_PRESETS[settings.carPreset]?.primaryColor || '#38bdf8';
      const ghostMapPose = ghostCar?.root?.visible ? ghostCar.root.position : null;
      if (split) {
        minimapBotsBuf.length = 0;
        for (let i = 0; i < bots.length; i++) minimapBotsBuf.push(bots[i]);
        minimapBotsBuf.push({ x: carStateP2.x, z: carStateP2.z, primaryColor: '#ff5c77' });
        minimap.draw(carState, minimapBotsBuf, carColor, null);
      } else {
        minimap.draw(carState, bots, carColor, ghostMapPose);
      }
    }
  }

  renderFrame(split && raceActive);
  requestAnimationFrame(renderLoop);
}

requestAnimationFrame(renderLoop);

// LUMA ESPORTES Drift Boot Splash: preloads Hero Luma701 GLB + 1st-person Cockpit + 3D Driver Avatar
// smoothly behind the lightweight drifting car animation so pressing C has ZERO pop-in or stutter!
(async function runBootPreloadSequence() {
  if (!bootSplashEl) return;
  const setBootProgress = (pct, msg) => {
    if (bootSplashFillEl) bootSplashFillEl.style.width = `${pct}%`;
    if (bootSplashStatusEl && msg) bootSplashStatusEl.textContent = msg;
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const withTimeout = (p, ms) => Promise.race([p, sleep(ms)]);

  const startMs = performance.now();
  setBootProgress(28, 'Carregando Luma701 GT-RS & Pista Alpina...');

  const heroP = carMesh.heroReadyPromise || Promise.resolve(true);
  const cockpitP = carMesh.preloadCockpit ? carMesh.preloadCockpit() : Promise.resolve(true);

  await withTimeout(heroP, 2600);
  setBootProgress(64, 'Montando Cockpit 3D GT & Piloto...');

  await withTimeout(cockpitP, 2800);
  setBootProgress(92, 'Compilando shaders e iluminação HDR...');

  try {
    prewarmShaders();
  } catch {
    // Ignore shader prewarm failures on restricted contexts
  }

  // Ensure the LUMA ESPORTES drift splash plays cleanly for at least 1.55s
  const elapsed = performance.now() - startMs;
  if (elapsed < 1550) {
    await sleep(1550 - elapsed);
  }
  setBootProgress(100, 'Motores prontos! 🏁');
  await sleep(180);
  bootSplashEl.classList.add('boot-splash-hidden');
})();
