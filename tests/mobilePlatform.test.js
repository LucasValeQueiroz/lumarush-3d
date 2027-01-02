import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  detectPlatformProfile,
  getGraphicsPresetDisplayLabel,
  computeSteerFromTouchZone,
  resolveEffectiveGraphicsPreset,
  shouldUseHighPolyRivalGlb,
} from '../src/core/platform.js';
import { GRAPHICS_PRESETS, SETTINGS_STORAGE_KEY, normalizeSettings } from '../src/core/settings.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('detectPlatformProfile cleanly separates Android/Capacitor mobile from Desktop PC', () => {
  const androidNative = detectPlatformProfile({
    userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36',
    isCapacitorNative: true,
    hasAndroidGameBridge: true,
    coarsePointer: true,
    maxTouchPoints: 5,
    screenWidth: 915,
    screenHeight: 412,
  });
  assert.equal(androidNative.platform, 'mobile');
  assert.equal(androidNative.isMobile, true);
  assert.equal(androidNative.isDesktop, false);
  assert.equal(androidNative.isCapacitorNative, true);

  const desktopPc = detectPlatformProfile({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0',
    isCapacitorNative: false,
    coarsePointer: false,
    maxTouchPoints: 0,
    screenWidth: 1920,
    screenHeight: 1080,
  });
  assert.equal(desktopPc.platform, 'desktop');
  assert.equal(desktopPc.isMobile, false);
  assert.equal(desktopPc.isDesktop, true);
});

test('getGraphicsPresetDisplayLabel hides PC GPU jargon (GTX/RTX) on mobile devices', () => {
  const mobileMedium = getGraphicsPresetDisplayLabel(GRAPHICS_PRESETS.medium, true);
  const mobileUltra = getGraphicsPresetDisplayLabel(GRAPHICS_PRESETS.ultra, true);
  assert.doesNotMatch(mobileMedium, /GTX|RTX|PC/i);
  assert.doesNotMatch(mobileUltra, /GTX|RTX|PC/i);

  const desktopMedium = getGraphicsPresetDisplayLabel(GRAPHICS_PRESETS.medium, false);
  assert.match(desktopMedium, /GTX 1050 Ti/);
});

test('computeSteerFromTouchZone supports continuous thumb sliding with neutral center deadzone', () => {
  assert.deepEqual(computeSteerFromTouchZone(120, 100, 200), { left: true, right: false });
  assert.deepEqual(computeSteerFromTouchZone(200, 100, 200), { left: false, right: false });
  assert.deepEqual(computeSteerFromTouchZone(275, 100, 200), { left: false, right: true });
});

test('normalizeSettings supports autoAccelerate for mobile controls with true default', () => {
  assert.equal(normalizeSettings({}).autoAccelerate, true);
  assert.equal(normalizeSettings({ autoAccelerate: false }).autoAccelerate, false);
  assert.equal(normalizeSettings({ autoAccelerate: true }).autoAccelerate, true);
});

test('styles.css hides PC-only UI and disables backdrop-filter on real HUD selectors under body.platform-mobile', () => {
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  assert.match(css, /body\.platform-mobile \.desktop-only-row/);
  assert.match(css, /body\.platform-mobile \.hud-controls-hint/);
  assert.match(css, /body\.platform-mobile \.hud-pill/);
  assert.match(css, /body\.platform-mobile \.hud-icon-btn/);
  assert.match(css, /body\.platform-mobile \.hud-turbo-box/);
});

test('resolveEffectiveGraphicsPreset leaves desktop untouched and calibrates mobile without dropping visual features', () => {
  const desktopUltra = resolveEffectiveGraphicsPreset(GRAPHICS_PRESETS.ultra, false);
  assert.strictEqual(desktopUltra, GRAPHICS_PRESETS.ultra);
  assert.equal(desktopUltra.shadowMapSize, 4096);
  assert.equal(desktopUltra.grassCount, 36000);

  const mobileHigh = resolveEffectiveGraphicsPreset(GRAPHICS_PRESETS.high, true);
  assert.equal(mobileHigh.envMap, true);
  assert.equal(mobileHigh.pbrRoad, true);
  assert.equal(mobileHigh.shadows, true);
  assert.equal(mobileHigh.shadowMapSize, 2048);
  assert.ok(mobileHigh.anisotropy >= 8);
  assert.ok(mobileHigh.pixelRatioCap < GRAPHICS_PRESETS.high.pixelRatioCap);
  assert.ok(mobileHigh.grassCount < GRAPHICS_PRESETS.high.grassCount && mobileHigh.grassCount > 0);

  const mobileUltra = resolveEffectiveGraphicsPreset(GRAPHICS_PRESETS.ultra, true);
  assert.equal(mobileUltra.bloom, true);
  assert.equal(mobileUltra.shadowMapSize, 2048);
  assert.equal(mobileUltra.anisotropy, 16);
  assert.ok(mobileUltra.pixelRatioCap <= 1.85);
});

test('PR 2 engine optimizations: lazy cockpit interior, mobile P2 skip, 30Hz ambient throttle & synced storage key', () => {
  assert.equal(SETTINGS_STORAGE_KEY, 'lumarush3d_settings_v1');

  const carMeshSrc = fs.readFileSync(new URL('../src/render/carMesh.js', import.meta.url), 'utf8');
  assert.ok(carMeshSrc.includes('function ensureCockpitInterior()'), 'cockpitInterior must be lazily instantiated');
  assert.ok(!carMeshSrc.includes('const cockpitInterior = !isRival ? createCockpitInterior() : null;'));

  const mainSrc = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(mainSrc.includes('SETTINGS_STORAGE_KEY'), 'main.js must use SETTINGS_STORAGE_KEY for hasSavedSettings');
  assert.ok(mainSrc.includes('const carMeshP2 = isMobilePlatform'), 'mobile must skip allocating carMeshP2');
  assert.ok(mainSrc.includes('const carFxP2 = isMobilePlatform ? null'), 'mobile must skip allocating carFxP2');

  const sceneSrc = fs.readFileSync(new URL('../src/render/scene.js', import.meta.url), 'utf8');
  assert.ok(sceneSrc.includes('ambientAnimAccum >= 0.033'), 'scene.js must throttle distant ambient animations on mobile');
  assert.ok(sceneSrc.includes('isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap'));
});

test('main.js has no Temporal Dead Zone (TDZ) references inside syncSettingsUI()', () => {
  const mainSrc = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const lines = mainSrc.split(/\r?\n/);
  const firstCallIdx = lines.findIndex((l) => l.trim() === 'syncSettingsUI();');
  assert.ok(firstCallIdx > 0, 'syncSettingsUI() call must exist');

  const fnStart = lines.findIndex((l) => l.startsWith('function syncSettingsUI()'));
  assert.ok(fnStart > 0 && fnStart < firstCallIdx);
  const syncBody = lines.slice(fnStart, firstCallIdx).join('\n');

  const lateDecls = [];
  for (let i = firstCallIdx + 1; i < lines.length; i++) {
    const m = lines[i].match(/^(?:const|let)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=/);
    if (m) lateDecls.push({ name: m[1], line: i + 1 });
  }

  for (const decl of lateDecls) {
    const re = new RegExp(`\\b${decl.name}\\b`);
    assert.equal(
      re.test(syncBody),
      false,
      `TDZ bug: '${decl.name}' is declared at line ${decl.line} (after first syncSettingsUI() call) but referenced inside syncSettingsUI()`,
    );
  }
});

test('PR 4 mobile 60 FPS GPU breakthrough: rival vertex budget, hero shadow proxy, zero global car lights & no mobile MSAA', () => {
  const carMeshSrc = fs.readFileSync(new URL('../src/render/carMesh.js', import.meta.url), 'utf8');
  assert.ok(carMeshSrc.includes('shouldUseHighPolyRivalGlb({ isMobile, graphicsTier })'), 'mobile rivals must use shouldUseHighPolyRivalGlb for hero-grade parity with potato fallback');
  assert.ok(carMeshSrc.includes('if (!isRival && !isMobile)'), 'mobile must skip 5 dynamic SpotLights/PointLights');
  assert.ok(carMeshSrc.includes('colorWrite: false, depthWrite: false'), 'mobile hero car must use 12-triangle shadow proxy');

  const sceneSrc = fs.readFileSync(new URL('../src/render/scene.js', import.meta.url), 'utf8');
  assert.ok(sceneSrc.includes('antialias: !isMobile'), 'mobile must disable 4x MSAA on 400+ PPI displays');
  assert.ok(sceneSrc.includes('isMobile ? 0.033 : 0.0165'), 'mobile must cadence texel-snapped shadows at 30 Hz');

  const mainSrc = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(mainSrc.includes('isMobile: isMobilePlatform'), 'main.js must pass isMobile to createCarMesh');
});

test('PR 5 unlocks native 120 FPS cap, 120 Hz physics stepping, and Android 14-16 120 Hz LTPO boost', () => {
  const mainSrc = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(mainSrc.includes('const MAX_FPS = 120;'), 'main.js must cap frame pacing at 120 FPS');
  assert.ok(mainSrc.includes('const FIXED_DT = 1 / 120;'), 'physics must step at 120 Hz for silky 120 FPS motion');

  const androidCfg = fs.readFileSync(new URL('../scripts/configure-android.mjs', import.meta.url), 'utf8');
  assert.ok(androidCfg.includes('lp.preferredRefreshRate = Math.min(120f'), 'MainActivity must set preferredRefreshRate up to 120Hz');
  assert.ok(androidCfg.includes('setFrameRateBoostOnTouchEnabled'), 'MainActivity must enable Android 15-16 LTPO touch boost via reflection');
});

test('PR 95 mobile flagship quality: additive ground light pools, full alpine horizon & quick-action pill bar', () => {
  const carMeshSrc = fs.readFileSync(new URL('../src/render/carMesh.js', import.meta.url), 'utf8');
  assert.ok(carMeshSrc.includes('groundHeadlightPool'), 'hero car must include zero-shader-cost ground headlight pool');
  assert.ok(carMeshSrc.includes('groundRearPool'), 'hero car must include zero-shader-cost ground brake/reverse pool');
  assert.ok(carMeshSrc.includes('groundBlinkerPool'), 'hero car must include zero-shader-cost ground amber blinker pool');

  const sceneSrc = fs.readFileSync(new URL('../src/render/scene.js', import.meta.url), 'utf8');
  assert.ok(sceneSrc.includes('isMobile ? 780 : 820'), 'mobile camera.far must preserve distant snowy alpine peaks');

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('id="mobile-car-actions"'), 'index.html must include mobile car quick-action pill bar');
  assert.ok(html.includes('data-car-action="turn-left"'));
  assert.ok(html.includes('data-car-action="hazard"'));
  assert.ok(html.includes('data-car-action="headlights"'));
  assert.ok(html.includes('data-car-action="horn"'));
  assert.ok(html.includes('data-car-action="realign"'));

  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  assert.match(css, /body\.platform-mobile \.mobile-car-actions/);
});

test('PR 102 LUMA ESPORTES drift boot splash preloads cockpit & driver seamlessly', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('id="boot-splash"'), 'index.html must include LUMA ESPORTES boot splash');
  assert.ok(html.includes('LUMA <span>ESPORTES</span>'), 'boot splash must feature LUMA ESPORTES branding');
  assert.ok(html.includes('class="boot-drift-car"'), 'boot splash must include lightweight drifting car animation');

  const carMeshSrc = fs.readFileSync(new URL('../src/render/carMesh.js', import.meta.url), 'utf8');
  assert.ok(carMeshSrc.includes('function preloadCockpit()'), 'carMesh must expose preloadCockpit()');
  assert.ok(carMeshSrc.includes('heroReadyPromise'), 'carMesh must expose heroReadyPromise');

  const mainSrc = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(mainSrc.includes('runBootPreloadSequence'), 'main.js must run boot preload sequence during splash');
});

test('PR 104 strips residual rear trunk lettering and mounts original LUMA701 GT-RS badge', () => {
  const loaderSrc = fs.readFileSync(new URL('../src/render/gt911ModelLoader.js', import.meta.url), 'utf8');
  assert.ok(loaderSrc.includes('function stripRearCenterLettering('), 'gt911ModelLoader must strip residual rear lettering');
  assert.ok(loaderSrc.includes('L U M A 7 0 1'), 'gt911ModelLoader must render original LUMA701 rear badge');
});

test('PR 106 unifies exterior & interior: smoked transparent cabin glass and 3rd-person visible driver head toggle', () => {
  const loaderSrc = fs.readFileSync(new URL('../src/render/gt911ModelLoader.js', import.meta.url), 'utf8');
  assert.ok(loaderSrc.includes('clonedMat.transparent = true;'), 'side/rear cabin glass must be semi-transparent');

  const avatarSrc = fs.readFileSync(new URL('../src/render/driverAvatar.js', import.meta.url), 'utf8');
  assert.ok(avatarSrc.includes('function setHeadVisible('), 'driverAvatar must support toggling head visibility between 3P and 1P');

  const cockpitSrc = fs.readFileSync(new URL('../src/render/cockpitInterior.js', import.meta.url), 'utf8');
  assert.ok(cockpitSrc.includes('driver.setHeadVisible?.(!active)'), 'cockpitInterior must show driver head in 3rd-person and hide in 1st-person');
});

test('PR 107 grounds all trackside sign bases with concrete footings & enforces strict tree clearance', () => {
  const trackSrc = fs.readFileSync(new URL('../src/render/trackMesh.js', import.meta.url), 'utf8');
  assert.ok(trackSrc.includes('concreteFootMat'), 'trackMesh must anchor sign posts with concrete footings');
  assert.ok(trackSrc.includes('lampArmVertGeo'), 'billboard floodlights must be mounted on real steel brackets');
  assert.ok(trackSrc.includes('if (s.y > 1.8) continue;'), 'roadside signs must never float off elevated bridge spans');

  const worldSrc = fs.readFileSync(new URL('../src/render/worldArt.js', import.meta.url), 'utf8');
  assert.ok(worldSrc.includes('export function isInsideLandmarkExclusion('), 'worldArt must export landmark exclusion check');
  assert.ok(worldSrc.includes('BILLBOARD_EXCLUSION_SPECS'), 'tree placement must exclude sponsor billboards');
  assert.ok(worldSrc.includes('track.halfWidth + 10.5'), 'first-row trees must keep >=10.5m clearance from track edge');
});

test('startNewRace() resets valid declared HUD refs (gearBadgeEl, turboLabelEl) with zero undefined refs', () => {
  const mainSrc = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(!mainSrc.includes('gearValueEl'), 'main.js must never reference undeclared gearValueEl');
  assert.ok(mainSrc.includes('if (gearBadgeEl)'), 'startNewRace must reset declared gearBadgeEl');
  assert.ok(mainSrc.includes("isMobilePlatform ? '⚡ DRIFT TURBO' : 'DRIFT TURBO (SPACE)'"), 'startNewRace must set platform-appropriate turbo label immediately');
});

test('Pause menu offers 1-tap Restart Race button and Shift+R quick-restart shortcut', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const mainSrc = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(html.includes('id="btn-restart-race"'), 'index.html must include #btn-restart-race in pause menu');
  assert.ok(mainSrc.includes('if (e.shiftKey)'), 'main.js must support Shift+R full race quick-restart');
  assert.ok(mainSrc.includes("btnRestartRace?.addEventListener('click'"), 'main.js must wire 1-tap pause menu restart');
});

test('Photo Mode 360° exposes 1-tap Weather Switcher (sunny/sunset/rain) and restores weather on exit', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const mainSrc = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(html.includes('id="photo-weather-bar"'), 'index.html must include #photo-weather-bar');
  assert.ok(html.includes('data-photo-weather="sunset"'), 'Photo Mode must allow 1-tap Golden-Hour sunset switch');
  assert.ok(mainSrc.includes('photoWeatherOverride'), 'main.js must track and restore race weather on exitPhotoMode()');
});

test('120 FPS hot-loop audit: fx.js caches particle hex colors and windshieldRain.js avoids per-drop string allocations', () => {
  const fxSrc = fs.readFileSync(new URL('../src/render/fx.js', import.meta.url), 'utf8');
  const rainSrc = fs.readFileSync(new URL('../src/render/windshieldRain.js', import.meta.url), 'utf8');
  assert.ok(fxSrc.includes('function getCachedColor('), 'fx.js must cache parsed THREE.Color instances');
  assert.ok(!fxSrc.includes('tmpColor.set('), 'fx.js must not regex-parse hex strings on every particle spawn');
  assert.ok(!rainSrc.includes('rgba(219, 234, 254,'), 'windshieldRain.js must use globalAlpha instead of per-drop template strings');
});

test('shouldUseHighPolyRivalGlb enables hero-grade GLB rivals on Desktop & Mobile (except potato Tá Liso)', () => {
  assert.equal(shouldUseHighPolyRivalGlb({ isMobile: false, graphicsTier: 'potato' }), true);
  assert.equal(shouldUseHighPolyRivalGlb({ isMobile: true, graphicsTier: 'medium' }), true);
  assert.equal(shouldUseHighPolyRivalGlb({ isMobile: true, graphicsTier: 'high' }), true);
  assert.equal(shouldUseHighPolyRivalGlb({ isMobile: true, graphicsTier: 'ultra' }), true);
  assert.equal(shouldUseHighPolyRivalGlb({ isMobile: true, graphicsTier: 'potato' }), false);
});
