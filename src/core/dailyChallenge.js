/**
 * Pillar 4 (O4) of the LumaRush 3D Online Ecosystem:
 * - Deterministic Daily Challenge generator (`YYYY-MM-DD`) with Gold/Silver/Bronze lap targets
 * - Unlockable exclusive showroom liveries for the `Luma701 GT-RS` tied to real gameplay milestones
 */

import { computeLevelFromXp } from './onlineLeaderboard.js';

export const UNLOCKABLE_LIVERIES = [
  {
    id: 'obsidian-gold',
    name: 'Obsidiana & Ouro GT-RS',
    primaryColor: '#111827',
    accentColor: '#f59e0b',
    unlockHint: 'Alcance Nv. 2 ou vença 1 corrida',
    checkUnlocked: (profile, level) => level >= 2 || (profile.wins || 0) >= 1,
  },
  {
    id: 'alpine-ice',
    name: 'Branco Alpino & Ciano RS',
    primaryColor: '#f1f5f9',
    accentColor: '#0ea5e9',
    unlockHint: 'Conquiste 1 medalha no Desafio Diário ou Nv. 4',
    checkUnlocked: (profile, level) =>
      level >= 4 || Object.keys(profile.dailyMedals || {}).length >= 1,
  },
  {
    id: 'crimson-carbon',
    name: 'Rubi Campeão & Ouro',
    primaryColor: '#be123c',
    accentColor: '#facc15',
    unlockHint: 'Alcance Nv. 6 ou vença 3 corridas',
    checkUnlocked: (profile, level) => level >= 6 || (profile.wins || 0) >= 3,
  },
];

const CHALLENGE_TEMPLATES = [
  {
    weather: 'sunny',
    weatherLabel: '☀️ Sol Alpino',
    title: 'Sprint do Vale Ensolarado',
    goldMs: 50500,
    silverMs: 55000,
    bronzeMs: 61000,
  },
  {
    weather: 'sunset',
    weatherLabel: '🌅 Pôr do Sol Dourado',
    title: 'Contra-Relógio Crepúsculo',
    goldMs: 51200,
    silverMs: 55800,
    bronzeMs: 62000,
  },
  {
    weather: 'rain',
    weatherLabel: '🌧️ Chuva Reflexiva',
    title: 'Mestre da Pista Molhada',
    goldMs: 54000,
    silverMs: 59000,
    bronzeMs: 65500,
  },
];

const MEDAL_RANK = { none: 0, bronze: 1, silver: 2, gold: 3 };
const MEDAL_XP = { bronze: 60, silver: 110, gold: 180 };

export function getTodayDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashDateKey(dateKey) {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/**
 * Returns today's deterministic Daily Challenge (identical for all players worldwide on the same date!).
 */
export function getDailyChallenge(dateKey = getTodayDateKey()) {
  const key = String(dateKey || getTodayDateKey());
  const h = hashDateKey(key);
  const tpl = CHALLENGE_TEMPLATES[h % CHALLENGE_TEMPLATES.length];
  // Slight daily variance (-600ms .. +600ms) keeps each day fresh
  const deltaMs = ((h >>> 8) % 5 - 2) * 300;
  return {
    dateKey: key,
    trackId: 'sunny-valley',
    weather: tpl.weather,
    weatherLabel: tpl.weatherLabel,
    title: tpl.title,
    goldMs: tpl.goldMs + deltaMs,
    silverMs: tpl.silverMs + deltaMs,
    bronzeMs: tpl.bronzeMs + deltaMs,
  };
}

/**
 * Evaluates a verified lap time against the Daily Challenge targets.
 */
export function evaluateDailyMedal(challenge, lapTimeMs) {
  if (!challenge || !Number.isFinite(lapTimeMs) || lapTimeMs <= 0) return null;
  if (lapTimeMs <= challenge.goldMs) return 'gold';
  if (lapTimeMs <= challenge.silverMs) return 'silver';
  if (lapTimeMs <= challenge.bronzeMs) return 'bronze';
  return null;
}

/**
 * Records a Daily Challenge medal on `profile`, granting delta XP when upgrading
 * from none -> bronze -> silver -> gold!
 */
export function recordDailyChallengeResult(profile, challenge, lapTimeMs) {
  const medal = evaluateDailyMedal(challenge, lapTimeMs);
  if (!medal) {
    return { profile, medal: null, upgraded: false, bonusXp: 0 };
  }
  const existingMap = profile.dailyMedals && typeof profile.dailyMedals === 'object' ? profile.dailyMedals : {};
  const prevMedal = existingMap[challenge.dateKey] || 'none';
  if (MEDAL_RANK[medal] <= MEDAL_RANK[prevMedal]) {
    return { profile, medal, upgraded: false, bonusXp: 0 };
  }
  const prevXp = prevMedal === 'none' ? 0 : MEDAL_XP[prevMedal];
  const bonusXp = Math.max(0, MEDAL_XP[medal] - prevXp);
  const updated = {
    ...profile,
    xp: (Number(profile.xp) || 0) + bonusXp,
    dailyMedals: {
      ...existingMap,
      [challenge.dateKey]: medal,
    },
    updatedAt: Date.now(),
  };
  return { profile: updated, medal, upgraded: true, bonusXp };
}

/**
 * Evaluates which exclusive Luma701 GT-RS showroom liveries are unlocked for this pilot.
 */
export function getUnlockedLiveries(profile) {
  const safeProfile = profile || {};
  const { level } = computeLevelFromXp(safeProfile.xp || 0);
  return UNLOCKABLE_LIVERIES.map((liv) => ({
    id: liv.id,
    name: liv.name,
    primaryColor: liv.primaryColor,
    accentColor: liv.accentColor,
    unlockHint: liv.unlockHint,
    unlocked: Boolean(liv.checkUnlocked(safeProfile, level)),
  }));
}
