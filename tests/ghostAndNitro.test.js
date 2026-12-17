import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('ghostCar.js uses the real cached Luma701 GT-RS GLB silhouette with Fresnel holographic shader (zero wireframe boxes)', () => {
  const src = fs.readFileSync(new URL('../src/render/ghostCar.js', import.meta.url), 'utf8');
  assert.match(src, /loadGt911Template/, 'ghostCar.js must reuse loadGt911Template() for the real 3D Luma701 silhouette');
  assert.match(src, /new\s+THREE\.ShaderMaterial/, 'ghostCar.js must use a Fresnel holographic ShaderMaterial');
  assert.doesNotMatch(src, /BoxGeometry\s*\(\s*2\.85/, 'legacy boxy wireframe ghost chassis must be removed');
});

test('fx.js and carMesh.js taper Nitro exhaust cones backward (-PI/2) with volumetric shader (zero flat cyan circles)', () => {
  const fxSrc = fs.readFileSync(new URL('../src/render/fx.js', import.meta.url), 'utf8');
  const carSrc = fs.readFileSync(new URL('../src/render/carMesh.js', import.meta.url), 'utf8');
  assert.match(fxSrc, /outerJetGeo\.translate\(\s*0\s*,\s*0\.825\s*,\s*0\s*\)/, 'outerJetGeo base must sit at exhaust tip');
  assert.match(fxSrc, /outerJetGeo\.rotateX\(\s*-Math\.PI\s*\/\s*2\s*\)/, 'outerJetGeo tip must taper backward along -Z');
  assert.match(fxSrc, /nitroJetUniforms/, 'hero Nitro jets must use volumetric Fresnel + mach-diamond ShaderMaterial');
  assert.match(carSrc, /rivalJetGeo\.rotateX\(\s*-Math\.PI\s*\/\s*2\s*\)/, 'rival Nitro jets must also taper backward along -Z');
});
