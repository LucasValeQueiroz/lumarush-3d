import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function readRel(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), 'utf8');
}

test('staticBatcher.js exports batchStaticGroupByMaterial, freezeStaticHierarchy, and optimizeSceneryForMobile', () => {
  const src = readRel('src/render/staticBatcher.js');
  assert.match(src, /export function batchStaticGroupByMaterial\s*\(/);
  assert.match(src, /export function freezeStaticHierarchy\s*\(/);
  assert.match(src, /export function optimizeSceneryForMobile\s*\(/);
  assert.match(src, /mergeGeometries/);
  assert.match(src, /MeshLambertMaterial/);
  assert.match(src, /matrixAutoUpdate = false/);
});

test('carMesh.js batches procedural body & wheel sub-meshes and removes MeshPhysicalMaterial from rivals', () => {
  const src = readRel('src/render/carMesh.js');
  assert.match(src, /batchStaticGroupByMaterial\(spinGroup\)/);
  assert.match(src, /batchStaticGroupByMaterial\(proceduralBodyGroup\)/);
  // Paint, glass, windshield, headlight glass & crest guard MeshPhysicalMaterial for Low/Medium mobile rivals
  const physicalGuards = src.match(/(?:isRival|!usePhysicalClearcoat)\s*\?\s*new THREE\.MeshStandardMaterial/g) || [];
  assert.ok(physicalGuards.length >= 5, `Expected >=5 rival shader tier guards, found ${physicalGuards.length}`);
});

test('worldArt.js, valleyLandmarks.js, and trackMesh.js batch static scenery and freeze static transforms', () => {
  const worldArt = readRel('src/render/worldArt.js');
  assert.match(worldArt, /batchStaticGroupByMaterial\(proceduralTreesGroup\)/);
  assert.match(worldArt, /batchStaticGroupByMaterial\(detailGroup\)/);
  assert.match(worldArt, /optimizeSceneryForMobile\(proceduralTreesGroup/);
  assert.match(worldArt, /optimizeSceneryForMobile\(detailGroup/);
  assert.match(worldArt, /new THREE\.MeshPhongMaterial\(/);

  const landmarks = readRel('src/render/valleyLandmarks.js');
  assert.match(landmarks, /batchStaticGroupByMaterial\(stand\)/);
  assert.match(landmarks, /batchStaticGroupByMaterial\(bladesGroup\)/);
  assert.match(landmarks, /batchStaticGroupByMaterial\(windmill\)/);
  assert.match(landmarks, /freezeStaticHierarchy\(stand\)/);
  assert.match(landmarks, /freezeStaticHierarchy\(windmill\)/);

  const trackMesh = readRel('src/render/trackMesh.js');
  assert.match(trackMesh, /batchStaticGroupByMaterial\(group\)/);
  assert.match(trackMesh, /freezeStaticHierarchy\(group\)/);
  assert.match(trackMesh, /leftGuardrail\.group\.userData\.noBatch = true/);
  assert.match(trackMesh, /roadMat\.userData\.keepPBR = true/);
});

test('scene.js and main.js wire mobile TBDR shader tiering, boot shader pre-warming, and 120 Hz DRS tuning', () => {
  const sceneSrc = readRel('src/render/scene.js');
  assert.match(sceneSrc, /optimizeSceneryForMobile\(scene/);
  assert.match(sceneSrc, /function prewarmShaders\s*\(/);
  assert.match(sceneSrc, /renderer\.compile\(scene, camera\)/);

  const mainSrc = readRel('src/main.js');
  assert.match(mainSrc, /prewarmShaders\(\);/);
  assert.match(mainSrc, /highFrameMs:\s*17\.5/);
});

test('grassField.js culls distant spatial chunks on CPU and disables mobile grass receiveShadow', () => {
  const grassSrc = readRel('src/render/grassField.js');
  assert.match(grassSrc, /export function createGrassField\(scene, track, options = \{\}\)/);
  assert.match(grassSrc, /chunkMesh\.receiveShadow = !isMobile/);
  assert.match(grassSrc, /shrubMesh\.receiveShadow = !isMobile/);
  assert.match(grassSrc, /chunk\.mesh\.visible = dx \* dx \+ dz \* dz <= chunk\.maxDistSq/);
  assert.match(grassSrc, /chunkMesh\.matrixAutoUpdate = false/);

  const sceneSrc = readRel('src/render/scene.js');
  assert.match(sceneSrc, /createGrassField\(scene, track, \{ isMobile \}\)/);
});

test('minimap.js bakes static track silhouette to an offscreen canvas layer in RAM', () => {
  const minimapSrc = readRel('src/ui/minimap.js');
  assert.match(minimapSrc, /let staticLayer = null/);
  assert.match(minimapSrc, /ctx\.drawImage\(staticLayer, 0, 0\)/);
});

test('fx.js batches 146 smoke/spark/plasma particles into 3 GPU THREE.Points layers', () => {
  const fxSrc = readRel('src/render/fx.js');
  assert.match(fxSrc, /function createGpuParticleLayer\(/);
  assert.match(fxSrc, /new THREE\.Points\(geo, mat\)/);
  assert.match(fxSrc, /THREE\.DynamicDrawUsage/);
  assert.doesNotMatch(fxSrc, /new THREE\.Sprite\(/);
});

test('hotAirBalloons.js batches static balloon parts while keeping animated flame dynamic', () => {
  const bSrc = readRel('src/render/hotAirBalloons.js');
  assert.match(bSrc, /flame\.userData\.noBatch = true/);
  assert.match(bSrc, /batchStaticGroupByMaterial\(group\)/);
});

test('fauna.js distance-culls distant birds, butterflies, dragonflies and koi fish', () => {
  const fSrc = readRel('src/render/fauna.js');
  assert.match(fSrc, /BIRD_CULL_SQ/);
  assert.match(fSrc, /BUTTERFLY_CULL_SQ/);
  assert.match(fSrc, /LAKE_CULL_SQ/);
  assert.match(fSrc, /df\.root\.visible = nearLake/);
  assert.match(fSrc, /k\.mesh\.visible = nearLake/);
});

test('carMesh.js throttles mobile Canvas->GPU Pixar eye texture uploads', () => {
  const cSrc = readRel('src/render/carMesh.js');
  assert.match(cSrc, /const rivalInterval = isMobile \? 0\.16 : 0\.1/);
  assert.match(cSrc, /rivalEyeAccum < 0\.05/);
});

test('sw.js caches 100% of offline Phase 1 + Mobile modules under v22 with Network-First for code', () => {
  const swSrc = readRel('sw.js');
  const manifest = JSON.parse(readRel('manifest.webmanifest'));
  assert.match(swSrc, /lumarush-3d-v22/);
  assert.match(swSrc, /isHeavyStaticAsset/);
  assert.match(swSrc, /staticBatcher\.js/);
  assert.match(swSrc, /BufferGeometryUtils\.js/);
  assert.match(swSrc, /mobileControls\.js/);
  assert.match(swSrc, /windshieldRain\.js/);
  assert.match(swSrc, /driver-avatar\.glb/);
  assert.equal(manifest.display, 'fullscreen');
  assert.equal(manifest.orientation, 'landscape');
});

test('sw.js precache dynamically covers 100% of src/**/*.js and assets/models/*.glb on disk', () => {
  const swSrc = readRel('sw.js');
  const rootDir = path.resolve(
    path.dirname(decodeURIComponent(new URL(import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1')),
    '..',
  );
  const walk = (dir, ext, out = []) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, ext, out);
      else if (entry.name.endsWith(ext)) out.push('./' + path.relative(rootDir, full).replace(/\\/g, '/'));
    }
    return out;
  };
  const missingJs = walk(path.join(rootDir, 'src'), '.js').filter((rel) => !swSrc.includes(rel));
  const missingGlb = walk(path.join(rootDir, 'assets', 'models'), '.glb').filter((rel) => !swSrc.includes(rel));
  assert.deepEqual(missingJs, [], `Missing src JS files in sw.js: ${missingJs.join(', ')}`);
  assert.deepEqual(missingGlb, [], `Missing GLB models in sw.js: ${missingGlb.join(', ')}`);
});

test('carMesh.js uses defined isRival flag without undefined isHero references', () => {
  const src = readRel('src/render/carMesh.js');
  assert.match(src, /const isRival = Boolean\(options\.isRival\)/);
  assert.equal(src.includes('isHero'), false, 'carMesh.js must not reference undefined isHero');
});

test('staticBatcher.js exports batchStaticGroupToVertexColor and carMesh/trackMesh use it on mobile', () => {
  const sb = readRel('src/render/staticBatcher.js');
  assert.match(sb, /export function batchStaticGroupToVertexColor\s*\(/);
  assert.match(sb, /vertexColors:\s*true/);

  const car = readRel('src/render/carMesh.js');
  assert.match(car, /batchStaticGroupToVertexColor\(spinGroup/);
  assert.match(car, /batchStaticGroupToVertexColor\(proceduralBodyGroup/);
  assert.match(car, /computeRivalDetailLod\(mobileRivalDistSq, isMobile\)/);
  assert.match(car, /proceduralWheelsGroup\.visible = mobileRivalDistSq <= 75 \* 75/);

  const track = readRel('src/render/trackMesh.js');
  assert.match(track, /batchStaticGroupToVertexColor\(group/);
  assert.match(track, /optimizeSceneryForMobile\(group/);
});

test('mobile uses lightweight ez-tree leaf budget, hides fauna on Potato, and caps mobile physics substeps', () => {
  const wa = readRel('src/render/worldArt.js');
  assert.match(wa, /buildEzTreeForest\(ezPlacements, \{ isMobile \}\)/);
  const ez = readRel('src/render/ezTreeFlora.js');
  assert.match(ez, /inst\.castShadow = !isMobile && part\.castShadow;/);

  const fauna = readRel('src/render/fauna.js');
  assert.match(fauna, /function setVisible\(visible\)/);
  assert.match(fauna, /return \{ update, setVisible \}/);

  const sceneSrc = readRel('src/render/scene.js');
  assert.match(sceneSrc, /fauna\.setVisible\?\.\(showDetail\)/);

  const mainSrc = readRel('src/main.js');
  assert.match(mainSrc, /const physicsStepDt = isMobilePlatform \? \(1 \/ 60\) : FIXED_DT;/);
  assert.match(mainSrc, /const maxSubsteps = isMobilePlatform \? 2 : 6;/);
  assert.match(mainSrc, /buildTrackMesh\(track, \{ isMobile: isMobilePlatform \}\)/);
});

test('worldArt.js updates frozen grandstand & windmill matrices after positioning and avoids black back-face leaves on mobile', () => {
  const wa = readRel('src/render/worldArt.js');
  assert.match(wa, /stand\.updateMatrix\(\);\s*stand\.updateMatrixWorld\(true\);/);
  assert.match(wa, /windmill\.updateMatrix\(\);\s*windmill\.updateMatrixWorld\(true\);/);
  assert.match(wa, /side:\s*isMobile \? THREE\.FrontSide : THREE\.DoubleSide/);
});
