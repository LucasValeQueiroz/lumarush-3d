/**
 * Pure customization, scalable graphics presets (from Potato "Tá Liso" to Ultra Forza),
 * audio preferences, and safe storage persistence.
 */

export const CAR_PRESETS = {
  titanium: {
    id: 'titanium',
    name: 'Luma701 Prata Titânio',
    primaryColor: '#9ca3af',
    accentColor: '#facc15',
  },
  cobalt: {
    id: 'cobalt',
    name: 'Luma701 Relâmpago Azul',
    primaryColor: '#2563eb',
    accentColor: '#fbbf24',
  },
  coral: {
    id: 'coral',
    name: 'Luma701 Estrela Coral',
    primaryColor: '#ff5c77',
    accentColor: '#fef08a',
  },
  emerald: {
    id: 'emerald',
    name: 'Luma701 Turbo Esmeralda',
    primaryColor: '#10b981',
    accentColor: '#facc15',
  },
  sunburst: {
    id: 'sunburst',
    name: 'Luma701 Raio Dourado',
    primaryColor: '#f59e0b',
    accentColor: '#1d4ed8',
  },
  violet: {
    id: 'violet',
    name: 'Luma701 Cometa Roxo',
    primaryColor: '#8b5cf6',
    accentColor: '#38bdf8',
  },
};

export const GRAPHICS_PRESETS = {
  potato: {
    id: 'potato',
    shortLabel: '🥔 Tá Liso',
    label: 'Achei a configuração aqui, tá liso 🥔',
    pixelRatioCap: 0.75,
    shadows: false,
    shadowMapSize: 512,
    shadowFrustum: 40,
    shadowRadius: 1.0,
    bloom: false,
    bloomStrength: 0,
    bloomThreshold: 1.4,
    bloomRadius: 0,
    cinemaGrading: false,
    envMap: false,
    envMapIntensity: 0,
    exposureBoost: 0.96,
    rimLightIntensity: 0.18,
    drawDistance: 480,
    cloudsVisible: false,
    physicalSky: false,
    pbrRoad: false,
    grassCount: 0,
    foliageDetail: false,
    dynamicCarLights: false,
    anisotropy: 1,
    fxDensity: 0.25,
  },
  low: {
    id: 'low',
    shortLabel: 'Baixo',
    label: 'Baixo (Web Leve)',
    pixelRatioCap: 1.0,
    shadows: false,
    shadowMapSize: 512,
    shadowFrustum: 44,
    shadowRadius: 1.0,
    bloom: false,
    bloomStrength: 0,
    bloomThreshold: 1.4,
    bloomRadius: 0,
    cinemaGrading: false,
    envMap: false,
    envMapIntensity: 0,
    exposureBoost: 0.98,
    rimLightIntensity: 0.26,
    drawDistance: 620,
    cloudsVisible: true,
    physicalSky: false,
    pbrRoad: false,
    grassCount: 0,
    foliageDetail: true,
    dynamicCarLights: false,
    anisotropy: 2,
    fxDensity: 0.5,
  },
  medium: {
    id: 'medium',
    shortLabel: 'Médio',
    label: 'Médio (GTX 1050 Ti — Forza)',
    pixelRatioCap: 1.25,
    shadows: true,
    shadowMapSize: 1024,
    shadowFrustum: 54,
    shadowRadius: 2.0,
    bloom: false,
    bloomStrength: 0,
    bloomThreshold: 1.35,
    bloomRadius: 0,
    cinemaGrading: false,
    envMap: true,
    envMapIntensity: 0.92,
    exposureBoost: 1.0,
    rimLightIntensity: 0.38,
    drawDistance: 780,
    cloudsVisible: true,
    physicalSky: true,
    pbrRoad: true,
    grassCount: 8000,
    foliageDetail: true,
    dynamicCarLights: true,
    anisotropy: 4,
    fxDensity: 0.75,
  },
  high: {
    id: 'high',
    shortLabel: 'Alto',
    label: 'Alto (Pixar / Forza)',
    pixelRatioCap: 1.5,
    shadows: true,
    shadowMapSize: 2048,
    shadowFrustum: 64,
    shadowRadius: 2.6,
    bloom: false,
    bloomStrength: 0,
    bloomThreshold: 1.25,
    bloomRadius: 0,
    cinemaGrading: false,
    envMap: true,
    envMapIntensity: 1.08,
    exposureBoost: 1.03,
    rimLightIntensity: 0.48,
    drawDistance: 920,
    cloudsVisible: true,
    physicalSky: true,
    pbrRoad: true,
    grassCount: 18000,
    foliageDetail: true,
    dynamicCarLights: true,
    anisotropy: 8,
    fxDensity: 1.0,
  },
  ultra: {
    id: 'ultra',
    shortLabel: '🔥 Ultra',
    label: 'ULTRA FORZA 🔥 (RTX / Destruir PC)',
    pixelRatioCap: 2.0,
    shadows: true,
    shadowMapSize: 4096,
    shadowFrustum: 86,
    shadowRadius: 3.5,
    bloom: true,
    bloomStrength: 0.13,
    bloomThreshold: 1.52,
    bloomRadius: 0.32,
    cinemaGrading: true,
    envMap: true,
    envMapIntensity: 1.2,
    exposureBoost: 1.03,
    rimLightIntensity: 0.54,
    drawDistance: 1280,
    cloudsVisible: true,
    physicalSky: true,
    pbrRoad: true,
    grassCount: 36000,
    foliageDetail: true,
    dynamicCarLights: true,
    anisotropy: 16,
    fxDensity: 1.0,
  },
};

export const DIFFICULTY_PRESETS = {
  kids: {
    id: 'kids',
    label: 'Kids (Fácil)',
    speedFactor: 0.74,
    rubberBand: 0.14,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    speedFactor: 0.89,
    rubberBand: 0.12,
  },
  pro: {
    id: 'pro',
    label: 'Asphalt Pro',
    speedFactor: 1.01,
    rubberBand: 0.08,
  },
};

export const WEATHER_PRESETS = {
  sunny: {
    id: 'sunny',
    label: '☀️ Sol Alpino',
    gripFactor: 1.0,
    wetness: 0.0,
    sunColor: '#ffe4b0',
    sunIntensity: 2.65,
    hemiSky: '#b8ddff',
    hemiGround: '#2b5e2e',
    hemiIntensity: 0.68,
    fogColor: '#bfe3ff',
    fogNear: 240,
    fogFar: 980,
    rain: false,
  },
  sunset: {
    id: 'sunset',
    label: '🌅 Pôr do Sol Dourado',
    gripFactor: 0.98,
    wetness: 0.12,
    sunColor: '#ff964f',
    sunIntensity: 2.85,
    hemiSky: '#fda4af',
    hemiGround: '#3b2640',
    hemiIntensity: 0.72,
    fogColor: '#f5b48a',
    fogNear: 180,
    fogFar: 820,
    rain: false,
  },
  rain: {
    id: 'rain',
    label: '🌧️ Chuva Reflexiva',
    gripFactor: 0.72,
    wetness: 1.0,
    sunColor: '#94a3b8',
    sunIntensity: 1.35,
    hemiSky: '#64748b',
    hemiGround: '#1e293b',
    hemiIntensity: 0.85,
    fogColor: '#64748b',
    fogNear: 95,
    fogFar: 520,
    rain: true,
  },
  dynamic: {
    id: 'dynamic',
    label: '🌦️ Dinâmico (Sol → Pôr do Sol → Chuva)',
    dynamic: true,
    gripFactor: 1.0,
    wetness: 0.0,
    sunColor: '#ffe4b0',
    sunIntensity: 2.65,
    hemiSky: '#b8ddff',
    hemiGround: '#2b5e2e',
    hemiIntensity: 0.68,
    fogColor: '#bfe3ff',
    fogNear: 240,
    fogFar: 980,
    rain: false,
  },
};

export const RESOLUTION_PRESETS = {
  75: {
    id: '75',
    label: '75% (Leve)',
    scale: 0.75,
  },
  100: {
    id: '100',
    label: '100% (Nativo + MSAA 4x)',
    scale: 1.0,
  },
  150: {
    id: '150',
    label: '150% (Super HD + MSAA 4x)',
    scale: 1.5,
  },
  200: {
    id: '200',
    label: '200% (4K Crisp + MSAA 4x)',
    scale: 2.0,
  },
};

export const RENDER_DISTANCE_PRESETS = {
  near: {
    id: 'near',
    label: 'Curta (Leve)',
    cameraFar: 620,
    fogFar: 560,
    grassFadeStart: 120,
    grassFadeEnd: 185,
  },
  medium: {
    id: 'medium',
    label: 'Média (Equilibrada)',
    cameraFar: 920,
    fogFar: 860,
    grassFadeStart: 180,
    grassFadeEnd: 270,
  },
  far: {
    id: 'far',
    label: 'Longa (Vale Completo)',
    cameraFar: 1380,
    fogFar: 1280,
    grassFadeStart: 240,
    grassFadeEnd: 380,
  },
  cinema: {
    id: 'cinema',
    label: 'Máxima (Cinema — até Montanhas)',
    cameraFar: 2200,
    fogFar: 2100,
    grassFadeStart: 420,
    grassFadeEnd: 780,
  },
};

export const MOBILE_STEER_MODES = {
  buttons: { id: 'buttons', label: 'Botões (◀ ▶)' },
  tilt: { id: 'tilt', label: 'Giroscópio (Inclinar)' },
  wheel: { id: 'wheel', label: 'Volante Virtual' },
};

export const FPS_CAP_PRESETS = {
  '30': { id: '30', fps: 30, label: '30 FPS (Economia de Bateria)' },
  '60': { id: '60', fps: 60, label: '60 FPS (Equilibrado)' },
  '120': { id: '120', fps: 120, label: '120 FPS (Máxima Fluidez)' },
};

export const WHEEL_FINISH_PRESETS = {
  silver: { id: 'silver', label: 'Prata Diamantada', color: '#e2e8f0', metalness: 0.9, roughness: 0.18 },
  gold: { id: 'gold', label: 'Ouro Motorsport', color: '#eab308', metalness: 0.88, roughness: 0.22 },
  graphite: { id: 'graphite', label: 'Grafite Satin', color: '#475569', metalness: 0.82, roughness: 0.30 },
  bronze: { id: 'bronze', label: 'Bronze GT3', color: '#b45309', metalness: 0.86, roughness: 0.26 },
  obsidian: { id: 'obsidian', label: 'Preto Brilhante', color: '#18181b', metalness: 0.84, roughness: 0.16 },
};

export const TOUCH_OPACITY_PRESETS = {
  low: { id: 'low', label: 'Discreto (55%)', opacity: 0.55 },
  medium: { id: 'medium', label: 'Equilibrado (80%)', opacity: 0.80 },
  high: { id: 'high', label: 'Nítido (100%)', opacity: 1.0 },
};

export const TOUCH_SCALE_PRESETS = {
  compact: { id: 'compact', label: 'Pequeno (85%)', scale: 0.85 },
  medium: { id: 'medium', label: 'Médio (100%)', scale: 1.0 },
  large: { id: 'large', label: 'Grande (115%)', scale: 1.15 },
};

export const AUDIO_VOLUME_PRESETS = {
  quiet: { id: 'quiet', label: 'Suave (25%)', gain: 0.22 },
  normal: { id: 'normal', label: 'Normal (50%)', gain: 0.48 },
  loud: { id: 'loud', label: 'Forte (80%)', gain: 0.76 },
  cinema: { id: 'cinema', label: 'Cinema GT3 (100%)', gain: 0.96 },
};

export function computeMinFrameIntervalMs(fpsCap = '120') {
  const spec = FPS_CAP_PRESETS[String(fpsCap)] || FPS_CAP_PRESETS['120'];
  return 1000 / spec.fps;
}

export const DEFAULT_SETTINGS = {
  carPreset: 'titanium',
  graphics: 'medium',
  resolutionScale: '100',
  renderDistance: 'far',
  difficulty: 'normal',
  weather: 'sunny',
  players: 1,
  gameMode: 'story',
  playerName: 'Lucas',
  language: 'pt',
  soundEnabled: true,
  autoAccelerate: true,
  mobileSteerMode: 'buttons',
  tiltSensitivity: 'medium',
  hapticsEnabled: true,
  telemetryEnabled: false,
  fpsCap: '120',
  wheelFinish: 'silver',
  touchOpacity: 'medium',
  touchScale: 'medium',
  compactHud: false,
  steeringAssist: false,
  audioVolume: 'normal',
  speedUnit: 'kmh',
};

export const SETTINGS_STORAGE_KEY = 'lumarush3d_settings_v1';
const STORAGE_KEY = SETTINGS_STORAGE_KEY;

export function normalizeSettings(raw = {}) {
  const carPreset = raw && CAR_PRESETS[raw.carPreset] ? raw.carPreset : DEFAULT_SETTINGS.carPreset;
  const graphics = raw && GRAPHICS_PRESETS[raw.graphics] ? raw.graphics : DEFAULT_SETTINGS.graphics;
  const rawRes = raw && raw.resolutionScale != null ? String(raw.resolutionScale) : '';
  const resolutionScale = RESOLUTION_PRESETS[rawRes] ? rawRes : DEFAULT_SETTINGS.resolutionScale;
  const renderDistance =
    raw && RENDER_DISTANCE_PRESETS[raw.renderDistance]
      ? raw.renderDistance
      : DEFAULT_SETTINGS.renderDistance;
  const difficulty =
    raw && DIFFICULTY_PRESETS[raw.difficulty] ? raw.difficulty : DEFAULT_SETTINGS.difficulty;
  const weather = raw && WEATHER_PRESETS[raw.weather] ? raw.weather : DEFAULT_SETTINGS.weather;
  const players = raw && Number(raw.players) === 2 ? 2 : 1;
  const gameMode = raw && raw.gameMode === 'arcade' ? 'arcade' : 'story';
  const rawName = raw && typeof raw.playerName === 'string' ? raw.playerName.trim().slice(0, 20) : '';
  const playerName = rawName.length > 0 ? rawName : DEFAULT_SETTINGS.playerName;
  const language = raw && raw.language === 'en' ? 'en' : 'pt';
  const soundEnabled =
    raw && typeof raw.soundEnabled === 'boolean' ? raw.soundEnabled : DEFAULT_SETTINGS.soundEnabled;
  const autoAccelerate =
    raw && typeof raw.autoAccelerate === 'boolean'
      ? raw.autoAccelerate
      : DEFAULT_SETTINGS.autoAccelerate;
  const mobileSteerMode =
    raw && MOBILE_STEER_MODES[raw.mobileSteerMode]
      ? raw.mobileSteerMode
      : DEFAULT_SETTINGS.mobileSteerMode;
  const tiltSensitivity =
    raw && (raw.tiltSensitivity === 'low' || raw.tiltSensitivity === 'medium' || raw.tiltSensitivity === 'high')
      ? raw.tiltSensitivity
      : DEFAULT_SETTINGS.tiltSensitivity;
  const hapticsEnabled =
    raw && typeof raw.hapticsEnabled === 'boolean'
      ? raw.hapticsEnabled
      : DEFAULT_SETTINGS.hapticsEnabled;
  const telemetryEnabled =
    raw && typeof raw.telemetryEnabled === 'boolean'
      ? raw.telemetryEnabled
      : DEFAULT_SETTINGS.telemetryEnabled;
  const rawFpsCap = raw && raw.fpsCap != null ? String(raw.fpsCap) : '';
  const fpsCap = FPS_CAP_PRESETS[rawFpsCap] ? rawFpsCap : DEFAULT_SETTINGS.fpsCap;
  const wheelFinish =
    raw && WHEEL_FINISH_PRESETS[raw.wheelFinish]
      ? raw.wheelFinish
      : DEFAULT_SETTINGS.wheelFinish;
  const touchOpacity =
    raw && TOUCH_OPACITY_PRESETS[raw.touchOpacity]
      ? raw.touchOpacity
      : DEFAULT_SETTINGS.touchOpacity;
  const touchScale =
    raw && TOUCH_SCALE_PRESETS[raw.touchScale]
      ? raw.touchScale
      : DEFAULT_SETTINGS.touchScale;
  const compactHud =
    raw && typeof raw.compactHud === 'boolean'
      ? raw.compactHud
      : DEFAULT_SETTINGS.compactHud;
  const steeringAssist =
    raw && typeof raw.steeringAssist === 'boolean'
      ? raw.steeringAssist
      : DEFAULT_SETTINGS.steeringAssist;
  const audioVolume =
    raw && AUDIO_VOLUME_PRESETS[raw.audioVolume]
      ? raw.audioVolume
      : DEFAULT_SETTINGS.audioVolume;
  const speedUnit = raw && raw.speedUnit === 'mph' ? 'mph' : 'kmh';

  return {
    carPreset,
    graphics,
    resolutionScale,
    renderDistance,
    difficulty,
    weather,
    players,
    gameMode,
    playerName,
    language,
    soundEnabled,
    autoAccelerate,
    mobileSteerMode,
    tiltSensitivity,
    hapticsEnabled,
    telemetryEnabled,
    fpsCap,
    wheelFinish,
    touchOpacity,
    touchScale,
    compactHud,
    steeringAssist,
    audioVolume,
    speedUnit,
  };
}

export function loadSettings(storage = globalThis.localStorage) {
  try {
    if (!storage || typeof storage.getItem !== 'function') return { ...DEFAULT_SETTINGS };
    const text = storage.getItem(STORAGE_KEY);
    if (!text) return { ...DEFAULT_SETTINGS };
    return normalizeSettings(JSON.parse(text));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings, storage = globalThis.localStorage) {
  const normalized = normalizeSettings(settings);
  try {
    if (storage && typeof storage.setItem === 'function') {
      storage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
  return normalized;
}
