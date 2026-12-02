import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getStrings, getVoiceTracks, normalizeLanguage } from '../src/core/i18n.js';

test('normalizeLanguage defaults safely to pt and accepts en', () => {
  assert.equal(normalizeLanguage('en'), 'en');
  assert.equal(normalizeLanguage('pt'), 'pt');
  assert.equal(normalizeLanguage('fr'), 'pt');
  assert.equal(normalizeLanguage(null), 'pt');
});

test('all PT and EN LUMA SPORTS voice MP3 files exist on disk', () => {
  for (const lang of ['pt', 'en']) {
    const tracks = getVoiceTracks(lang);
    assert.ok(tracks.brandText.length > 0);
    assert.ok(tracks.readyText.length > 0);

    const brandAbs = path.resolve(process.cwd(), tracks.brand);
    const readyAbs = path.resolve(process.cwd(), tracks.ready);
    assert.equal(fs.existsSync(brandAbs), true, `Missing voice file: ${tracks.brand}`);
    assert.equal(fs.existsSync(readyAbs), true, `Missing voice file: ${tracks.ready}`);
    assert.ok(fs.statSync(brandAbs).size > 5000);
    assert.ok(fs.statSync(readyAbs).size > 5000);
  }
});

test('getStrings returns complete PT and EN UI translations', () => {
  const pt = getStrings('pt');
  const en = getStrings('en');
  assert.equal(pt.trackName, 'Vale Ensolarado');
  assert.equal(en.trackName, 'Sunny Valley');
  assert.notEqual(pt.btnStart, en.btnStart);
});
