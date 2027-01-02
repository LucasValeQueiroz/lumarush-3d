import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeBrakeRotorThermalGlow } from '../src/core/physics.js';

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

test('gt911ModelLoader mounts clean connected GT-RS spoiler with zero floating rear badge', () => {
  const code = fs.readFileSync(path.join(ROOT, 'src/render/gt911ModelLoader.js'), 'utf8');
  assert.match(code, /luma701-gt-rs-spoiler/);
  assert.doesNotMatch(code, /group\.add\(rearBadgeMesh\)/, 'floating rearBadgeMesh must be removed');
  assert.match(code, /pylonShape\.lineTo\(0\.26,\s*0\.255\)/, 'spoiler uprights must sweep backward cleanly into the wing blade');
});

test('carMesh gives desktop rival cars solid cabin parity, DoubleSide paint, helmeted driver, and real shadow hull', () => {
  const code = fs.readFileSync(path.join(ROOT, 'src/render/carMesh.js'), 'utf8');
  assert.match(code, /rival-gt-cabin-parity/);
  assert.match(code, /rivalShadowProxy/);
  assert.match(code, /envMapIntensity:\s*2\.35/);
  assert.match(code, /side:\s*THREE\.DoubleSide/, 'paintMat must be DoubleSide so interior walls never turn see-through');
});

test('gt911ModelLoader extracts true rear-facing exterior side-mirror glass triangles (not wheel Material.001)', () => {
  const code = fs.readFileSync(path.join(ROOT, 'src/render/gt911ModelLoader.js'), 'utf8');
  assert.match(code, /luma701-live-side-mirrors/);
  assert.match(code, /nrm\.z\s*>\s*-0\.50/, 'must filter strictly rear-facing side mirror glass normals');
  assert.doesNotMatch(code, /material\.001[\s\S]{0,160}sideMirrorMeshes\.push/, 'wheel Material.001 must not be bound as side mirror glass');
});

test('GLB carbon-ceramic brake rotors glow incandescent cherry-orange proportional to brakeHeat', () => {
  const loaderCode = fs.readFileSync(path.join(ROOT, 'src/render/gt911ModelLoader.js'), 'utf8');
  const carCode = fs.readFileSync(path.join(ROOT, 'src/render/carMesh.js'), 'utf8');
  assert.match(loaderCode, /lightZones\.brakeRotors\.push\(clonedMat\)/);
  assert.match(carCode, /computeBrakeRotorThermalGlow/);

  const cold = computeBrakeRotorThermalGlow(0.02);
  assert.equal(cold.active, false);
  assert.equal(cold.intensity, 0);

  const warm = computeBrakeRotorThermalGlow(0.45);
  const glowing = computeBrakeRotorThermalGlow(0.95);
  assert.equal(warm.active, true);
  assert.ok(glowing.intensity > warm.intensity && glowing.intensity > 2.5);
  assert.ok(glowing.r === 1.0 && glowing.g > warm.g);
});
