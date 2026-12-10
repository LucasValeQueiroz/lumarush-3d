import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('index.html importmap uses local vendor bundles with zero external CDN dependencies', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /cdn\.jsdelivr\.net|unpkg\.com/i, 'index.html should not depend on external CDNs');
  assert.match(html, /"three":\s*"\.\/vendor\/three\/three\.module\.min\.js"/);
  assert.match(html, /"three\/addons\/":\s*"\.\/vendor\/three\/addons\/"/);
  assert.match(html, /"@dgreenheck\/ez-tree":\s*"\.\/vendor\/ez-tree\/ez-tree\.es\.js"/);

  assert.ok(fs.existsSync(path.join(ROOT, 'vendor/three/three.module.min.js')));
  assert.ok(fs.existsSync(path.join(ROOT, 'vendor/ez-tree/ez-tree.es.js')));
  assert.ok(fs.existsSync(path.join(ROOT, 'vendor/three/addons/loaders/GLTFLoader.js')));
  assert.ok(fs.existsSync(path.join(ROOT, 'vendor/three/addons/loaders/DRACOLoader.js')));
  assert.ok(fs.existsSync(path.join(ROOT, 'vendor/three/addons/postprocessing/EffectComposer.js')));
});

test('Draco loaders use local WASM decoder inside vendor/ with zero external CDN URLs', () => {
  for (const rel of ['src/render/gt911ModelLoader.js', 'src/render/cockpitInterior.js']) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.doesNotMatch(code, /cdn\.jsdelivr\.net|unpkg\.com/i, `${rel} should not depend on external CDN`);
    assert.match(code, /DRACO_DECODER_PATH\s*=\s*'\.\/vendor\/three\/addons\/libs\/draco\/gltf\/'/);
  }

  for (const f of ['draco_decoder.wasm', 'draco_wasm_wrapper.js', 'draco_decoder.js']) {
    assert.ok(
      fs.existsSync(path.join(ROOT, 'vendor/three/addons/libs/draco/gltf', f)),
      `Missing local Draco file: ${f}`,
    );
  }
});

test('Windows and Android packaging configs include vendor/ directory for 100% offline builds', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.ok(pkg.build?.files?.includes('vendor/**/*'), 'package.json build.files must include vendor/**/*');

  const prep = fs.readFileSync(path.join(ROOT, 'scripts/prepare-web.mjs'), 'utf8');
  assert.match(prep, /'vendor'/, 'scripts/prepare-web.mjs must copy vendor directory');
});
