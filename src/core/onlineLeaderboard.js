/**
 * Pillar 2 (O2) of the LumaRush 3D Online Ecosystem:
 * - Pilot Profile, XP & Level progression (Lv.1 .. Lv.50)
 * - Verified Top 50 Leaderboard per circuit & weather (anti-cheat gated via validateGhostLap)
 * - Shareable Ghost Lap Codes (`LUMA1:...`) for instant friend challenges over WhatsApp/Discord
 * - Zero-SDK Firestore REST Cloud Sync adapter with 100% graceful offline-first fallback
 */

import { validateGhostLap } from './ghostReplay.js';

export const PILOT_PROFILE_KEY = 'lumarush-pilot-profile-v1';
export const LEADERBOARD_STORAGE_KEY = 'lumarush-leaderboard-v1';
export const MAX_LEADERBOARD_ENTRIES = 50;

/**
 * Deterministic motorsport friend/rival benchmark times so the Ranking table
 * is immediately competitive and alive even 100% offline.
 */
export const BENCHMARK_LEADERBOARD = [
  { id: 'seed-marcelo', pilotName: 'Marcelo', carPreset: 'cobalt', lapTimeMs: 49850, peakKmh: 288, source: 'benchmark' },
  { id: 'seed-igor', pilotName: 'Igor', carPreset: 'coral', lapTimeMs: 51420, peakKmh: 281, source: 'benchmark' },
  { id: 'seed-vitor', pilotName: 'Vitor', carPreset: 'emerald', lapTimeMs: 52910, peakKmh: 276, source: 'benchmark' },
  { id: 'seed-bernardo', pilotName: 'Bernardo', carPreset: 'sunburst', lapTimeMs: 54340, peakKmh: 271, source: 'benchmark' },
  { id: 'seed-isac', pilotName: 'Isac', carPreset: 'violet', lapTimeMs: 55880, peakKmh: 266, source: 'benchmark' },
  { id: 'seed-breno', pilotName: 'Breno', carPreset: 'titanium', lapTimeMs: 57210, peakKmh: 261, source: 'benchmark' },
  { id: 'seed-davi', pilotName: 'Davi', carPreset: 'cobalt', lapTimeMs: 58950, peakKmh: 256, source: 'benchmark' },
  { id: 'seed-joao', pilotName: 'João', carPreset: 'coral', lapTimeMs: 60440, peakKmh: 251, source: 'benchmark' },
];

/**
 * Computes Pilot Level (1..50) and progress inside the current level from total XP.
 */
export function computeLevelFromXp(xp = 0) {
  const safeXp = Math.max(0, Math.floor(Number(xp) || 0));
  let level = 1;
  let remaining = safeXp;
  while (level < 50) {
    const needed = 150 + (level - 1) * 75;
    if (remaining < needed) {
      return { level, currentXp: remaining, nextLevelXp: needed, totalXp: safeXp };
    }
    remaining -= needed;
    level++;
  }
  return { level: 50, currentXp: remaining, nextLevelXp: 1, totalXp: safeXp };
}

function createDefaultProfile(pilotName = 'Piloto') {
  return {
    v: 1,
    pilotId: `pilot-${Math.random().toString(36).slice(2, 10)}`,
    pilotName: String(pilotName || 'Piloto').trim().slice(0, 20) || 'Piloto',
    xp: 0,
    racesCompleted: 0,
    wins: 0,
    podiums: 0,
    bestLaps: {},
    updatedAt: Date.now(),
  };
}

export function loadPilotProfile(storage = globalThis.localStorage, fallbackName = 'Piloto') {
  try {
    if (!storage || typeof storage.getItem !== 'function') return createDefaultProfile(fallbackName);
    const raw = storage.getItem(PILOT_PROFILE_KEY);
    if (!raw) return createDefaultProfile(fallbackName);
    const parsed = JSON.parse(raw);
    return {
      ...createDefaultProfile(fallbackName),
      ...parsed,
      xp: Math.max(0, Number(parsed.xp) || 0),
      racesCompleted: Math.max(0, Number(parsed.racesCompleted) || 0),
      wins: Math.max(0, Number(parsed.wins) || 0),
      podiums: Math.max(0, Number(parsed.podiums) || 0),
      bestLaps: parsed.bestLaps && typeof parsed.bestLaps === 'object' ? parsed.bestLaps : {},
    };
  } catch {
    return createDefaultProfile(fallbackName);
  }
}

export function savePilotProfile(profile, storage = globalThis.localStorage) {
  const clean = {
    ...profile,
    updatedAt: Date.now(),
  };
  try {
    if (storage && typeof storage.setItem === 'function') {
      storage.setItem(PILOT_PROFILE_KEY, JSON.stringify(clean));
    }
  } catch {
    // Ignore storage quota errors cleanly
  }
  return clean;
}

/**
 * Awards race completion XP based on finish rank & new record bonus, updating stats cleanly.
 */
export function awardRaceXp(profile, { rank = 12, totalRacers = 12, isNewRecord = false } = {}) {
  const safeRank = Math.max(1, Math.min(totalRacers, Number(rank) || totalRacers));
  const rankBonus = Math.max(25, Math.round((totalRacers - safeRank + 1) * 18));
  const winBonus = safeRank === 1 ? 120 : safeRank <= 3 ? 55 : 0;
  const recordBonus = isNewRecord ? 80 : 0;
  const gainedXp = rankBonus + winBonus + recordBonus;

  const updated = {
    ...profile,
    xp: (Number(profile.xp) || 0) + gainedXp,
    racesCompleted: (Number(profile.racesCompleted) || 0) + 1,
    wins: (Number(profile.wins) || 0) + (safeRank === 1 ? 1 : 0),
    podiums: (Number(profile.podiums) || 0) + (safeRank <= 3 ? 1 : 0),
    updatedAt: Date.now(),
  };
  return { profile: updated, gainedXp };
}

function getBucketKey(trackId = 'sunny-valley', weather = 'sunny') {
  return `${trackId}:${weather}`;
}

function loadRawLeaderboard(storage = globalThis.localStorage) {
  try {
    if (!storage || typeof storage.getItem !== 'function') return {};
    const raw = storage.getItem(LEADERBOARD_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveRawLeaderboard(board, storage = globalThis.localStorage) {
  try {
    if (storage && typeof storage.setItem === 'function') {
      storage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(board));
    }
  } catch {
    // Ignore storage quota errors cleanly
  }
}

/**
 * Returns sorted Top 50 verified entries for `trackId` + `weather`,
 * merging local verified laps, imported friend ghosts, and offline benchmarks.
 */
export function getLeaderboardEntries(
  trackId = 'sunny-valley',
  weather = 'sunny',
  storage = globalThis.localStorage,
) {
  const board = loadRawLeaderboard(storage);
  const key = getBucketKey(trackId, weather);
  const userEntries = Array.isArray(board[key]) ? board[key] : [];

  // Scale benchmark times slightly for rain grip difference
  const weatherOffsetMs = weather === 'rain' ? 3200 : weather === 'sunset' ? 400 : 0;
  const seeded = BENCHMARK_LEADERBOARD.map((b) => ({
    ...b,
    lapTimeMs: b.lapTimeMs + weatherOffsetMs,
    trackId,
    weather,
  }));

  const byId = new Map();
  for (const e of [...seeded, ...userEntries]) {
    if (!e || !e.id || !Number.isFinite(e.lapTimeMs)) continue;
    const prev = byId.get(e.id);
    if (!prev || e.lapTimeMs < prev.lapTimeMs) {
      byId.set(e.id, e);
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => a.lapTimeMs - b.lapTimeMs)
    .slice(0, MAX_LEADERBOARD_ENTRIES);
}

/**
 * Submits a Ghost Lap to the local verified leaderboard after running anti-cheat validation.
 * Keeps only each pilot's fastest verified time per track + weather.
 */
export function submitVerifiedLap(
  ghost,
  { pilotId = 'local-player', source = 'local' } = {},
  storage = globalThis.localStorage,
) {
  const check = validateGhostLap(ghost);
  if (!check.valid) {
    return { accepted: false, reason: check.reason, rank: null };
  }

  const board = loadRawLeaderboard(storage);
  const key = getBucketKey(ghost.trackId, ghost.weather);
  const list = Array.isArray(board[key]) ? board[key].slice() : [];

  const entryId = `${source}:${pilotId}`;
  const existingIdx = list.findIndex((e) => e.id === entryId);
  const entry = {
    id: entryId,
    pilotId,
    pilotName: ghost.pilotName || 'Piloto',
    carPreset: ghost.carPreset || 'titanium',
    trackId: ghost.trackId,
    weather: ghost.weather,
    lapTimeMs: ghost.lapTimeMs,
    peakKmh: ghost.peakKmh || 0,
    checksum: ghost.checksum,
    recordedAt: ghost.recordedAt || Date.now(),
    source,
    ghost,
  };

  if (existingIdx >= 0) {
    if (list[existingIdx].lapTimeMs <= entry.lapTimeMs) {
      const sorted = getLeaderboardEntries(ghost.trackId, ghost.weather, storage);
      const rank = sorted.findIndex((e) => e.id === entryId) + 1;
      return { accepted: false, reason: 'not_faster', rank: rank || null };
    }
    list[existingIdx] = entry;
  } else {
    list.push(entry);
  }

  list.sort((a, b) => a.lapTimeMs - b.lapTimeMs);
  board[key] = list.slice(0, MAX_LEADERBOARD_ENTRIES);
  saveRawLeaderboard(board, storage);

  const sorted = getLeaderboardEntries(ghost.trackId, ghost.weather, storage);
  const rank = sorted.findIndex((e) => e.id === entryId) + 1;
  return { accepted: true, reason: 'ok', rank: rank || null, entry };
}

/**
 * Encodes a validated Ghost Lap into a compact copy/pasteable `LUMA1:...` challenge code
 * so friends can immediately share and race each other's ghosts over WhatsApp/Discord!
 */
export function encodeGhostShareCode(ghost) {
  const check = validateGhostLap(ghost);
  if (!check.valid) return null;
  const json = JSON.stringify(ghost);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `LUMA1:${btoa(bin)}`;
}

/**
 * Decodes and anti-cheat-validates a `LUMA1:...` friend Ghost Lap challenge code.
 */
export function decodeGhostShareCode(code) {
  if (typeof code !== 'string') return { valid: false, reason: 'invalid_code', ghost: null };
  const trimmed = code.trim();
  if (!trimmed.startsWith('LUMA1:')) {
    return { valid: false, reason: 'missing_prefix', ghost: null };
  }
  try {
    const bin = atob(trimmed.slice(6));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const ghost = JSON.parse(json);
    const check = validateGhostLap(ghost);
    if (!check.valid) {
      return { valid: false, reason: check.reason, ghost: null };
    }
    return { valid: true, reason: 'ok', ghost };
  } catch {
    return { valid: false, reason: 'corrupt_payload', ghost: null };
  }
}

/**
 * Optional Zero-SDK Firestore REST Cloud Sync client.
 * Operates gracefully offline whenever `projectId` is absent or network is unavailable.
 */
export function createCloudLeaderboardSync(config = null, fetchImpl = globalThis.fetch) {
  const projectId = config?.projectId || '';
  const apiKey = config?.apiKey || '';
  const enabled = Boolean(projectId && typeof fetchImpl === 'function');

  return {
    isConfigured: enabled,
    async fetchTop(trackId = 'sunny-valley', weather = 'sunny') {
      if (!enabled) return { ok: false, offline: true, entries: [] };
      try {
        const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/lumarush_leaderboard?pageSize=50${apiKey ? `&key=${encodeURIComponent(apiKey)}` : ''}`;
        const res = await fetchImpl(url, { method: 'GET' });
        if (!res.ok) return { ok: false, offline: false, entries: [] };
        const data = await res.json();
        const docs = Array.isArray(data.documents) ? data.documents : [];
        const entries = [];
        for (const doc of docs) {
          const f = doc.fields || {};
          if (f.trackId?.stringValue !== trackId || f.weather?.stringValue !== weather) continue;
          const lapTimeMs = Number(f.lapTimeMs?.integerValue || f.lapTimeMs?.doubleValue || 0);
          if (!Number.isFinite(lapTimeMs) || lapTimeMs < 22000) continue;
          let ghost = null;
          if (f.ghostJson?.stringValue) {
            try {
              const parsed = JSON.parse(f.ghostJson.stringValue);
              if (validateGhostLap(parsed).valid) ghost = parsed;
            } catch {
              ghost = null;
            }
          }
          entries.push({
            id: `cloud:${f.pilotId?.stringValue || doc.name}`,
            pilotId: f.pilotId?.stringValue || 'cloud',
            pilotName: f.pilotName?.stringValue || 'Piloto',
            carPreset: f.carPreset?.stringValue || 'titanium',
            trackId,
            weather,
            lapTimeMs,
            peakKmh: Number(f.peakKmh?.integerValue || 0),
            source: 'cloud',
            ghost,
          });
        }
        return { ok: true, offline: false, entries };
      } catch {
        return { ok: false, offline: true, entries: [] };
      }
    },
    async uploadLap(ghost, pilotId) {
      if (!enabled) return { ok: false, offline: true };
      const check = validateGhostLap(ghost);
      if (!check.valid) return { ok: false, reason: check.reason };
      try {
        const docId = `${ghost.trackId}_${ghost.weather}_${pilotId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
        const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/lumarush_leaderboard/${encodeURIComponent(docId)}${apiKey ? `?key=${encodeURIComponent(apiKey)}` : ''}`;
        const res = await fetchImpl(url, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              pilotId: { stringValue: String(pilotId) },
              pilotName: { stringValue: String(ghost.pilotName || 'Piloto') },
              carPreset: { stringValue: String(ghost.carPreset || 'titanium') },
              trackId: { stringValue: String(ghost.trackId) },
              weather: { stringValue: String(ghost.weather) },
              lapTimeMs: { integerValue: String(Math.round(ghost.lapTimeMs)) },
              peakKmh: { integerValue: String(Math.round(ghost.peakKmh || 0)) },
              checksum: { stringValue: String(ghost.checksum || '') },
              ghostJson: { stringValue: JSON.stringify(ghost) },
            },
          }),
        });
        return { ok: res.ok, offline: false };
      } catch {
        return { ok: false, offline: true };
      }
    },
  };
}
