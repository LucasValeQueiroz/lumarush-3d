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
  // Windshield, headlight glass & crest should guard MeshPhysicalMaterial with !isHero
  const physicalGuards = src.match(/!isHero\s*\?\s*new THREE\.MeshStandardMaterial/g) || [];
  assert.ok(physicalGuards.length >= 3, `Expected >=3 !isHero guards for rival materials, found ${physicalGuards.length}`);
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

test('sw.js caches staticBatcher.js and BufferGeometryUtils.js under v15', () => {
  const swSrc = readRel('sw.js');
  assert.match(swSrc, /lumarush-3d-v15/);
  assert.match(swSrc, /staticBatcher\.js/);
  assert.match(swSrc, /BufferGeometryUtils\.js/);
});
