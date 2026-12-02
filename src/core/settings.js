/**
 * Pure customization & graphics settings model with safe storage persistence.
 */

export const CAR_PRESETS = {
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
  low: {
    id: 'low',
    label: 'Baixo (Leve)',
    pixelRatioCap: 1.0,
    shadows: false,
    shadowMapSize: 512,
    fxDensity: 0.45,
  },
  medium: {
    id: 'medium',
    label: 'Médio',
    pixelRatioCap: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    fxDensity: 0.75,
  },
  high: {
    id: 'high',
    label: 'Alto (Pixar)',
    pixelRatioCap: 2.0,
    shadows: true,
    shadowMapSize: 2048,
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
  carPreset: 'cobalt',
  graphics: 'high',
  difficulty: 'normal',
};

const STORAGE_KEY = 'lumarush3d_settings_v1';

export function normalizeSettings(raw = {}) {
  const carPreset = raw && CAR_PRESETS[raw.carPreset] ? raw.carPreset : DEFAULT_SETTINGS.carPreset;
  const graphics = raw && GRAPHICS_PRESETS[raw.graphics] ? raw.graphics : DEFAULT_SETTINGS.graphics;
  const difficulty =
    raw && DIFFICULTY_PRESETS[raw.difficulty] ? raw.difficulty : DEFAULT_SETTINGS.difficulty;

  return { carPreset, graphics, difficulty };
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
