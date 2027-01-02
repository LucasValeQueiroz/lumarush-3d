import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('scene.js uses mobile-friendly WebGLRenderer flags, 60Hz shadow cadence and disposes fallbackEnvRT', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/render/scene.js'), 'utf8');
  assert.match(src, /stencil:\s*false/);
  assert.match(src, /preserveDrawingBuffer:\s*false/);
  assert.match(src, /renderer\.shadowMap\.autoUpdate\s*=\s*false/);
  assert.match(src, /shadowUpdateAccum\s*>=\s*.*0\.0165/);
  assert.match(src, /fallbackEnvRT\.dispose\(\)/);
  assert.match(src, /ground\.matrixAutoUpdate\s*=\s*false/);
});

test('carMesh.js shares contact shadow texture, disposes procedural fallback after GLB load and lightens rival shaders', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/render/carMesh.js'), 'utf8');
  assert.match(src, /let sharedContactShadowTex = null/);
  assert.match(src, /disposeGroupGeometries\(proceduralBodyGroup\)/);
  assert.match(src, /disposeGroupGeometries\(proceduralWheelsGroup\)/);
  assert.match(src, /const paintMat = !usePhysicalClearcoat\s*\?\s*new THREE\.MeshStandardMaterial/);
});

test('styles.css eliminates backdrop-filter WebGL readback stalls on touch/mobile GPUs', () => {
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  assert.match(css, /@media \(pointer: coarse\)[\s\S]*backdrop-filter:\s*none\s*!important/);
});

test('Android native config enables Android 13-16 GameState bridge, Android 11+ low-latency mode and Gradle CI cache', () => {
  const androidCfg = fs.readFileSync(path.join(ROOT, 'scripts/configure-android.mjs'), 'utf8');
  assert.match(androidCfg, /setPreferMinimalPostProcessing\(true\)/);
  assert.match(androidCfg, /import android\.app\.GameState;/);
  assert.match(androidCfg, /MODE_GAMEPLAY_UNINTERRUPTIBLE/);
  assert.match(androidCfg, /addJavascriptInterface\(new AndroidGameBridge\(\), "AndroidGameBridge"\)/);

  const mainJs = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  assert.match(mainJs, /AndroidGameBridge\?\.setGameState\?/);

  const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/release-builds.yml'), 'utf8');
  assert.match(wf, /Cache Gradle dependencies/);
  assert.match(wf, /~\/\.gradle\/caches/);
});
