import test from 'node:test';
import assert from 'node:assert/strict';
import { createGhostRecorder } from '../src/core/ghostReplay.js';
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
} from '../src/core/onlineLeaderboard.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

function makeGhost(lapTimeSec = 48.5, pilotName = 'Lucas', weather = 'sunny') {
  const rec = createGhostRecorder({ trackId: 'sunny-valley', weather, pilotName, carPreset: 'titanium' });
  for (let i = 0; i <= 25; i++) {
    rec.record({ x: i * 1.4, y: 0.1, z: i * 2.8, heading: 0.05 * i, speed: 36 }, i * 0.1);
  }
  return rec.finalize(lapTimeSec);
}

test('computeLevelFromXp and awardRaceXp advance pilot level, wins, and podiums cleanly', () => {
  const storage = createMemoryStorage();
  let profile = loadPilotProfile(storage, 'Lucas');
  assert.equal(computeLevelFromXp(profile.xp).level, 1);

  const { profile: afterWin, gainedXp } = awardRaceXp(profile, { rank: 1, totalRacers: 12, isNewRecord: true });
  assert.ok(gainedXp >= 300, `expected >= 300 XP for win + record, got ${gainedXp}`);
  assert.equal(afterWin.wins, 1);
  assert.equal(afterWin.podiums, 1);
  assert.equal(afterWin.racesCompleted, 1);
  assert.ok(computeLevelFromXp(afterWin.xp).level >= 2);

  savePilotProfile(afterWin, storage);
  const reloaded = loadPilotProfile(storage, 'Lucas');
  assert.equal(reloaded.xp, afterWin.xp);
  assert.equal(reloaded.wins, 1);
});

test('submitVerifiedLap gates anti-cheat, ranks faster laps at #1, and ignores slower submissions', () => {
  const storage = createMemoryStorage();
  const fastGhost = makeGhost(48.12, 'Lucas', 'sunny');
  const res = submitVerifiedLap(fastGhost, { pilotId: 'pilot-lucas', source: 'local' }, storage);
  assert.equal(res.accepted, true);
  assert.equal(res.rank, 1);

  const slowerGhost = makeGhost(55.4, 'Lucas', 'sunny');
  const resSlow = submitVerifiedLap(slowerGhost, { pilotId: 'pilot-lucas', source: 'local' }, storage);
  assert.equal(resSlow.accepted, false);
  assert.equal(resSlow.reason, 'not_faster');

  const top = getLeaderboardEntries('sunny-valley', 'sunny', storage);
  assert.equal(top[0].pilotName, 'Lucas');
  assert.equal(top[0].lapTimeMs, 48120);
  assert.ok(top.length >= 9);
});

test('encodeGhostShareCode and decodeGhostShareCode round-trip verified friend ghosts and reject tampering', () => {
  const ghost = makeGhost(50.25, 'Marcelo', 'sunset');
  const code = encodeGhostShareCode(ghost);
  assert.ok(code && code.startsWith('LUMA1:'));

  const decoded = decodeGhostShareCode(code);
  assert.equal(decoded.valid, true);
  assert.equal(decoded.ghost.pilotName, 'Marcelo');
  assert.equal(decoded.ghost.lapTimeMs, 50250);

  const invalid = decodeGhostShareCode('INVALID_CODE');
  assert.equal(invalid.valid, false);
});

test('createCloudLeaderboardSync degrades gracefully offline when unconfigured', async () => {
  const sync = createCloudLeaderboardSync(null);
  assert.equal(sync.isConfigured, false);
  const fetched = await sync.fetchTop('sunny-valley', 'sunny');
  assert.equal(fetched.offline, true);
  assert.deepEqual(fetched.entries, []);

  const uploaded = await sync.uploadLap(makeGhost(50.0), 'pilot-lucas');
  assert.equal(uploaded.offline, true);
});
