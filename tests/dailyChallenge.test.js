import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateDailyMedal,
  getDailyChallenge,
  getUnlockedLiveries,
  recordDailyChallengeResult,
} from '../src/core/dailyChallenge.js';

test('getDailyChallenge is deterministic per dateKey with ordered gold < silver < bronze targets', () => {
  const c1 = getDailyChallenge('2026-12-16');
  const c2 = getDailyChallenge('2026-12-16');
  assert.deepEqual(c1, c2);
  assert.ok(c1.goldMs < c1.silverMs);
  assert.ok(c1.silverMs < c1.bronzeMs);
  assert.ok(['sunny', 'sunset', 'rain'].includes(c1.weather));
});

test('evaluateDailyMedal and recordDailyChallengeResult award incremental XP on medal upgrades', () => {
  const challenge = getDailyChallenge('2026-12-16');
  assert.equal(evaluateDailyMedal(challenge, challenge.bronzeMs + 5000), null);
  assert.equal(evaluateDailyMedal(challenge, challenge.bronzeMs - 100), 'bronze');
  assert.equal(evaluateDailyMedal(challenge, challenge.silverMs - 100), 'silver');
  assert.equal(evaluateDailyMedal(challenge, challenge.goldMs - 100), 'gold');

  let profile = { xp: 0, wins: 0, dailyMedals: {} };
  const r1 = recordDailyChallengeResult(profile, challenge, challenge.bronzeMs - 50);
  assert.equal(r1.upgraded, true);
  assert.equal(r1.medal, 'bronze');
  assert.equal(r1.bonusXp, 60);
  profile = r1.profile;

  // Repeating bronze grants 0 duplicate XP
  const rDup = recordDailyChallengeResult(profile, challenge, challenge.bronzeMs - 100);
  assert.equal(rDup.upgraded, false);
  assert.equal(rDup.bonusXp, 0);

  // Upgrading bronze -> gold grants the exact delta (180 - 60 = 120 XP)
  const r2 = recordDailyChallengeResult(profile, challenge, challenge.goldMs - 200);
  assert.equal(r2.upgraded, true);
  assert.equal(r2.medal, 'gold');
  assert.equal(r2.bonusXp, 120);
  assert.equal(r2.profile.xp, 180);
});

test('getUnlockedLiveries unlocks exclusive GT-RS paints cleanly from wins, level, and daily medals', () => {
  const starter = getUnlockedLiveries({ xp: 0, wins: 0, dailyMedals: {} });
  assert.equal(starter.every((l) => !l.unlocked), true);

  const champ = getUnlockedLiveries({ xp: 2000, wins: 3, dailyMedals: { '2026-12-16': 'gold' } });
  assert.equal(champ.every((l) => l.unlocked), true);
});
