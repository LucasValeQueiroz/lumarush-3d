import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CarAudioEngine,
  computeGearAndRpm,
  computeSurfaceAudioLevels,
  computeCockpitAcousticProfile,
  computeRivalDopplerWhoosh,
  computeTireAcoustics,
} from '../src/audio/carAudioEngine.js';

test('computeGearAndRpm scales through 6 gears with realistic RPM drops on upshifts', () => {
  const idle = computeGearAndRpm(0, 64);
  assert.equal(idle.gear, 1);
  assert.ok(idle.rpm >= 0.12 && idle.rpm <= 0.15);

  const g1Top = computeGearAndRpm(12, 64);
  const g2Start = computeGearAndRpm(14, 64);
  assert.equal(g1Top.gear, 1);
  assert.equal(g2Start.gear, 2);
  assert.ok(g2Start.rpm < g1Top.rpm, 'RPM drops realistically on upshift from 1st to 2nd');

  const topGear = computeGearAndRpm(64, 64);
  assert.equal(topGear.gear, 6);
  assert.ok(topGear.rpm > 0.7);
});

test('CarAudioEngine detects upshifts and high-RPM throttle lift-off backfires safely without AudioContext', () => {
  const engine = new CarAudioEngine({ masterVolume: 0.5, muted: false });

  // Accelerate in 1st gear
  const r1 = engine.update({ speed: 10, maxSpeed: 64, throttle: 1, isBraking: false, isDrifting: false, active: true });
  assert.equal(r1.gear, 1);
  assert.equal(r1.didShift, false);

  // Upshift to 2nd gear at high RPM
  const r2 = engine.update({ speed: 22, maxSpeed: 64, throttle: 1, isBraking: false, isDrifting: false, active: true });
  assert.equal(r2.gear, 2);
  assert.equal(r2.didShift, true);

  // Lift off throttle at high RPM -> triggers exhaust overrun backfire pop!
  const r3 = engine.update({ speed: 22, maxSpeed: 64, rpm: 0.78, throttle: 0, isBraking: false, isDrifting: false, active: true });
  assert.equal(r3.didBackfire, true);

  // Mute / volume / horn / impact methods remain crash-free in headless Node
  engine.setMasterVolume(0.8);
  assert.equal(engine.masterVolume, 0.8);
  engine.setMuted(true);
  assert.equal(engine.muted, true);
  engine.setHorn(true);
  engine.setHorn(false);
  engine.playImpact(0.7);
  engine.playGuardrailSmash();
});

test('computeSurfaceAudioLevels activates curb rumble, off-road gravel, bridge hum, and grandstand crowd accurately', () => {
  const curb = computeSurfaceAudioLevels({ speedRatio: 0.75, surfaceType: 'curb' });
  assert.ok(curb.curbLevel > 0.15, 'FIA curb must emit audible sawtooth rumble');
  assert.ok(curb.curbFreq > 45, 'curb rumble pitch must scale with speed');
  assert.equal(curb.offRoadLevel, 0);

  const offroad = computeSurfaceAudioLevels({ speedRatio: 0.6, surfaceType: 'offroad' });
  assert.ok(offroad.offRoadLevel > 0.18, 'off-road meadow must emit rolling gravel/grass noise');
  assert.equal(offroad.curbLevel, 0);

  const bridge = computeSurfaceAudioLevels({ speedRatio: 0.85, surfaceType: 'asphalt', onBridge: true });
  assert.ok(bridge.bridgeLevel > 0.14, 'crossing alpine suspension bridge must emit metallic deck hum');

  const crowd = computeSurfaceAudioLevels({ speedRatio: 0.9, surfaceType: 'asphalt', nearGrandstand: true });
  assert.ok(crowd.crowdLevel > 0.08, 'passing main grandstand must fade in cheering crowd ambience');

  const rain = computeSurfaceAudioLevels({ speedRatio: 0.8, surfaceType: 'asphalt', isRaining: true });
  assert.ok(rain.rainLevel > 0.14, 'rainy weather must emit ambient rainstorm & wet spray hiss');
  assert.equal(crowd.rainLevel, 0, 'dry weather must keep rain audio silent');
});

test('computeSurfaceAudioLevels silences ground layers while airborne or stopped', () => {
  const air = computeSurfaceAudioLevels({ speedRatio: 0.9, surfaceType: 'air', onBridge: true });
  assert.equal(air.curbLevel, 0);
  assert.equal(air.offRoadLevel, 0);
  assert.equal(air.bridgeLevel, 0);

  const stopped = computeSurfaceAudioLevels({ speedRatio: 0, surfaceType: 'curb', onBridge: true });
  assert.equal(stopped.curbLevel, 0);
  assert.equal(stopped.bridgeLevel, 0);
});

test('computeCockpitAcousticProfile applies warm 1P cabin damping and 16 Hz GT3 redline rev-limiter bounce', () => {
  const ext = computeCockpitAcousticProfile({ isCockpit: false, rpm: 0.7, throttle: 1 });
  const cab = computeCockpitAcousticProfile({ isCockpit: true, rpm: 0.7, throttle: 1 });
  assert.ok(cab.filterCutoffMult < ext.filterCutoffMult, 'cockpit should softly damp high exhaust fizz');
  assert.ok(cab.intakeMult > ext.intakeMult, 'cockpit should accentuate interior intake bark');
  assert.ok(cab.windMult < ext.windMult, 'cockpit glass should attenuate open-air wind noise');
  assert.equal(cab.revLimiterCut, false);

  const limiterPeak = computeCockpitAcousticProfile({ isCockpit: true, rpm: 0.995, throttle: 1, nowSec: 0.015 });
  assert.equal(limiterPeak.revLimiterCut, true, 'sustained full-throttle redline should pulse rev-limiter cut');
});

test('main.js passes exact uppercase COCKPIT camera mode to audio and wires 4 Photo Mode angle presets', async () => {
  const fs = await import('node:fs');
  const mainSrc = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(mainSrc, /isCockpit:\s*cameraChase\.getMode\?\.\(\)\s*===\s*'COCKPIT'/);
  assert.match(mainSrc, /PHOTO_CAMERA_PRESETS/);
});

test('computeRivalDopplerWhoosh detects high-speed side pass-bys with accurate stereo panning', () => {
  const player = { x: 0, z: 0, heading: 0, speed: 60 };
  // Rival passing on right side (rx = -cos(0) = -1, so negative X is right when heading = 0)
  const rightRival = { x: -3.2, z: 0.5, speed: 42, wrecked: false };
  const hit = computeRivalDopplerWhoosh(player, [rightRival]);
  assert.equal(hit.trigger, true);
  assert.ok(hit.pan > 0.3, `expected positive right stereo pan, got ${hit.pan}`);
  assert.ok(hit.intensity > 0.3);

  // Far rival or matching speed -> no whoosh
  const farRival = { x: -20, z: 0, speed: 20, wrecked: false };
  assert.equal(computeRivalDopplerWhoosh(player, [farRival]).trigger, false);
  const sameSpeed = { x: -3.2, z: 0, speed: 59, wrecked: false };
  assert.equal(computeRivalDopplerWhoosh(player, [sameSpeed]).trigger, false);
});

test('computeTireAcoustics modulates dry screech pitch by slip angle and shifts to wide-Q wet sizzle in rain', () => {
  const lightDrift = computeTireAcoustics({ speedRatio: 0.7, slipAngle: 0.1, roadWetness: 0, isDrifting: true });
  const deepDrift = computeTireAcoustics({ speedRatio: 0.7, slipAngle: 0.45, roadWetness: 0, isDrifting: true });
  const wetDrift = computeTireAcoustics({ speedRatio: 0.7, slipAngle: 0.45, roadWetness: 1, isDrifting: true });
  assert.ok(deepDrift.freqA > lightDrift.freqA && deepDrift.freqB > lightDrift.freqB, 'deeper slip angle must raise tire screech pitch');
  assert.ok(wetDrift.qA < deepDrift.qA && wetDrift.freqA > deepDrift.freqA, 'wet asphalt must widen Q and raise spectrum into water sizzle');
  const wetCruise = computeTireAcoustics({ speedRatio: 0.8, roadWetness: 0.9, isDrifting: false });
  assert.ok(wetCruise.gain > 0, 'wet asphalt at racing speed should emit subtle tire spray sizzle');
});
