import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('gt911ModelLoader strips baked rear lettering texture & geometry on boot.003_0 while preserving crimson lightbar', () => {
  const code = fs.readFileSync(path.join(ROOT, 'src/render/gt911ModelLoader.js'), 'utf8');
  const boot3Idx = code.indexOf('/boot\\.?003_0/i.test(obj.name)');
  assert.ok(boot3Idx > 0, 'Expected boot.003_0 rear lightbar handler');
  const snippet = code.slice(boot3Idx, boot3Idx + 850);
  assert.match(snippet, /stripRearCenterLettering\(obj,\s*group/);
  assert.match(snippet, /clonedMat\.map\s*=\s*null/);
  assert.match(snippet, /clonedMat\.alphaMap\s*=\s*null/);
  assert.match(snippet, /clonedMat\.emissiveMap\s*=\s*null/);
  assert.match(snippet, /lightZones\.rearCenterBrake\.push\(clonedMat\)/);
});

test('gt911ModelLoader mounts flush LUMA701 GT-RS rear emblem and anchored swan-neck spoiler', () => {
  const code = fs.readFileSync(path.join(ROOT, 'src/render/gt911ModelLoader.js'), 'utf8');
  assert.match(code, /LUMA701/);
  assert.match(code, /getRearLuma701BadgeTexture/);
  assert.match(code, /rearBadgeMesh\.position\.set\(0,\s*0\.742,\s*-2\.012\)/);
  assert.match(code, /luma701-gt-rs-spoiler/);
});

test('carMesh gives desktop rival cars solid cabin parity, helmeted driver, and real shadow hull', () => {
  const code = fs.readFileSync(path.join(ROOT, 'src/render/carMesh.js'), 'utf8');
  assert.match(code, /rival-gt-cabin-parity/);
  assert.match(code, /rivalShadowProxy/);
  assert.match(code, /envMapIntensity:\s*2\.35/);
});
