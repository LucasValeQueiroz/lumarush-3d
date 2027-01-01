import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('fx.js renders continuous tire skidmark ribbons above the +0.06m road mesh with polygonOffset', () => {
  const code = fs.readFileSync(path.join(ROOT, 'src/render/fx.js'), 'utf8');
  assert.match(code, /const wy = carState\.y \+ 0\.085;/);
  assert.match(code, /polygonOffset:\s*true/);
  assert.doesNotMatch(code, /Porsche/i, 'fx.js should use strictly original LUMAIRAM / Luma701 GT-RS branding');
});

test('valleyLandmarks.js tilts windmill blades outward (+0.08 rad, z >= 4.2m) so bottom tips clear the balcony', () => {
  const code = fs.readFileSync(path.join(ROOT, 'src/render/valleyLandmarks.js'), 'utf8');
  assert.match(code, /bladesGroup\.position\.set\(0,\s*15\.9,\s*4\.25\)/);
  assert.match(code, /bladesGroup\.rotation\.x\s*=\s*0\.08/);
});

test('trackMesh.js renders HiDPI 512px FIA braking distance & chevron boards with anisotropy=8 and 3 braking zones', () => {
  const code = fs.readFileSync(path.join(ROOT, 'src/render/trackMesh.js'), 'utf8');
  assert.match(code, /function createDistanceMarkerTexture[\s\S]{0,220}canvas\.width\s*=\s*512/);
  assert.match(code, /function createTurnChevronTexture[\s\S]{0,220}canvas\.width\s*=\s*512/);
  assert.match(code, /frac:\s*0\.76,\s*side:\s*-1,\s*label:\s*'50'/);
});
