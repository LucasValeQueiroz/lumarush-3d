/**
 * Pure customization, scalable graphics presets (from Potato "Tá Liso" to Ultra Forza),
 * audio preferences, and safe storage persistence.
 */

export const CAR_PRESETS = {
  titanium: {
    id: 'titanium',
    name: 'Prata Titânio GT',
    primaryColor: '#9ca3af',
    accentColor: '#facc15',
  },
  cobalt: {
    id: 'cobalt',
    name: 'Relâmpago Azul',
    primaryColor: '#2563eb',
    accentColor: '#fbbf24',
  },
  coral: {
    id: 'coral',
    name: 'Estrela Coral',
    primaryColor: '#ff5c77',
    accentColor: '#fef08a',
  },
  emerald: {
    id: 'emerald',
    name: 'Turbo Esmeralda',
    primaryColor: '#10b981',
    accentColor: '#facc15',
  },
  sunburst: {
    id: 'sunburst',
    name: 'Raio Dourado',
    primaryColor: '#f59e0b',
    accentColor: '#1d4ed8',
  },
  violet: {
    id: 'violet',
    name: 'Cometa Roxo',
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
    bloom: false,
    bloomStrength: 0,
    envMap: false,
    physicalSky: false,
    pbrRoad: false,
    grassCount: 0,
    foliageDetail: false,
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
    bloom: false,
    bloomStrength: 0,
    envMap: false,
    physicalSky: false,
    pbrRoad: false,
    grassCount: 0,
    foliageDetail: true,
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
    bloom: false,
    bloomStrength: 0,
    envMap: true,
    physicalSky: true,
    pbrRoad: true,
    grassCount: 8000,
    foliageDetail: true,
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
    bloom: false,
    bloomStrength: 0,
    envMap: true,
    physicalSky: true,
    pbrRoad: true,
    grassCount: 18000,
    foliageDetail: true,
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
    bloom: true,
    bloomStrength: 0.36,
    envMap: true,
    physicalSky: true,
    pbrRoad: true,
    grassCount: 36000,
    foliageDetail: true,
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

export const DEFAULT_SETTINGS = {
  carPreset: 'titanium',
  graphics: 'medium',
  difficulty: 'normal',
  players: 1,
  gameMode: 'story',
  playerName: 'Lucas',
  language: 'pt',
  soundEnabled: true,
};

const STORAGE_KEY = 'lumarush3d_settings_v1';

export function normalizeSettings(raw = {}) {
  const carPreset = raw && CAR_PRESETS[raw.carPreset] ? raw.carPreset : DEFAULT_SETTINGS.carPreset;
  const graphics = raw && GRAPHICS_PRESETS[raw.graphics] ? raw.graphics : DEFAULT_SETTINGS.graphics;
  const difficulty =
    raw && DIFFICULTY_PRESETS[raw.difficulty] ? raw.difficulty : DEFAULT_SETTINGS.difficulty;
  const players = raw && Number(raw.players) === 2 ? 2 : 1;
  const gameMode = raw && raw.gameMode === 'arcade' ? 'arcade' : 'story';
  const rawName = raw && typeof raw.playerName === 'string' ? raw.playerName.trim().slice(0, 20) : '';
  const playerName = rawName.length > 0 ? rawName : DEFAULT_SETTINGS.playerName;
  const language = raw && raw.language === 'en' ? 'en' : 'pt';
  const soundEnabled =
    raw && typeof raw.soundEnabled === 'boolean' ? raw.soundEnabled : DEFAULT_SETTINGS.soundEnabled;

  return { carPreset, graphics, difficulty, players, gameMode, playerName, language, soundEnabled };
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
