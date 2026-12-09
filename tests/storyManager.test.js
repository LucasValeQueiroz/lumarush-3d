import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSISTANT_NAME,
  sanitizePilotName,
  getStoryBriefing,
  createAmiltonRadio,
} from '../src/core/storyManager.js';

test('sanitizePilotName trims whitespace, caps length, and falls back safely', () => {
  assert.equal(sanitizePilotName('   Lucas   Vale  '), 'Lucas Vale');
  assert.equal(sanitizePilotName(''), 'Lucas');
  assert.equal(sanitizePilotName('   '), 'Lucas');
  assert.equal(sanitizePilotName('SuperLongPilotName123456789').length, 20);
});

test('getStoryBriefing personalizes Comandante Amilton dialogue with pilot name and voice slots', () => {
  const lines = getStoryBriefing('phase1', 'Rafael', 'pt');
  assert.equal(lines.length, 3);
  assert.equal(lines[0].speaker, ASSISTANT_NAME);
  assert.ok(lines[0].text.includes('Rafael'), 'first briefing line should address pilot by name');
  assert.ok(lines[1].text.includes('Marcelo'), 'briefing should reference the 11 friends on grid');
  assert.ok('voiceAudioPath' in lines[0], 'each line should include future voiceAudioPath hook');
});

test('createAmiltonRadio fires launch, overtake, final lap, and victory callouts with anti-spam cooldown', () => {
  const radio = createAmiltonRadio('Lucas', 'pt');

  const launch = radio.evaluate(0.1, { rank: 12, lap: 1, totalLaps: 3, justLaunched: true });
  assert.ok(launch && launch.text.includes('Lucas'));

  // Within cooldown (2s later) -> suppressed
  assert.equal(radio.evaluate(2.0, { rank: 9, lap: 1, totalLaps: 3 }), null);

  // After cooldown -> taking 1st place fires lead callout
  const lead = radio.evaluate(6.5, { rank: 1, lap: 2, totalLaps: 3 });
  assert.ok(lead && lead.text.includes('LIDERANÇA'));

  // Victory overrides cooldown immediately
  const win = radio.evaluate(7.2, { rank: 1, lap: 3, totalLaps: 3, finished: true });
  assert.ok(win && win.text.includes('CAMPEÃO'));
});
