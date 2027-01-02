import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  computeClusterModeBadge,
  formatClusterSpeedDisplay,
  formatClusterLapTime,
} from '../src/core/renderMath.js';

test('cockpitInterior.js strips static grey GLB rearview mirror unconditionally across all non-wheel meshes', () => {
  const src = fs.readFileSync(new URL('../src/render/cockpitInterior.js', import.meta.url), 'utf8');
  assert.match(
    src,
    /if\s*\(\s*!isWheelPart\s*\)\s*\{[\s\S]{0,160}stripStaticRearviewMirror\(obj\);/,
    'stripStaticRearviewMirror(obj) must run unconditionally on every non-wheel mesh (including interior_light)',
  );
  assert.match(
    src,
    /topMirrorGroup\.position\.set\(\s*swCenterLocal\.x\s*-\s*0\.30\s*,\s*swCenterLocal\.y\s*\+\s*0\.285\s*,\s*swCenterLocal\.z\s*\+\s*0\.10\s*\)/,
    'topMirrorGroup must mount high at upper windshield instead of sitting on the dashboard',
  );
  assert.match(
    src,
    /topMirrorStalk\.position\.set\(\s*0\s*,\s*0\.092\s*,\s*0\.036\s*\)/,
    'topMirrorStalk must sit behind the mirror housing and anchor solidly up into the roof headliner',
  );
  assert.match(
    src,
    /createGtMirrorShape/,
    'center rearview mirror must use a sculpted beveled GT trapezoid housing (not a raw BoxGeometry)',
  );
  assert.match(
    src,
    /createSideMirrorShape/,
    'side mirrors must use sculpted aerodynamic asymmetric contours',
  );
});

test('cockpitInterior.js seals 3P rear parcel shelf & cabin tub cleanly and hides 1P-only attachments by default', () => {
  const src = fs.readFileSync(new URL('../src/render/cockpitInterior.js', import.meta.url), 'utf8');
  assert.match(
    src,
    /rearParcelShelf/,
    '3P cabin tub must include dark rearParcelShelf sealing the rear window against road bleed',
  );
  assert.doesNotMatch(
    src,
    /binnacleDome3P/,
    'legacy boxy binnacleDome3P cylinder must be removed from 3P cabin',
  );
  assert.match(
    src,
    /topMirrorGroup\.visible\s*=\s*false;/,
    '1P-only mirror attachments must initialize hidden until 1st-person Cockpit is active',
  );
  assert.match(
    src,
    /interiorRoot\.scale\.setScalar\(\s*0\.92\s*\)/,
    'interiorRoot must be scaled to 0.92 so dash trim never pokes through exterior fenders',
  );
  assert.match(
    src,
    /seatBaseCushion/,
    'GT3 bucket seats must include a physical seatBaseCushion supporting the driver above floorPan',
  );
  assert.match(
    src,
    /if\s*\(\s*cy\s*<\s*0\.31\s*\)/,
    'interior GLB triangles dipping below y=0.31m must be clipped so zero wedges poke below rocker panels',
  );
  assert.match(
    src,
    /topCenterBand/,
    'GT-RS steering wheel must include the signature yellow 12 oclock top-center marker band',
  );
  assert.match(
    src,
    /hubCrest/,
    'GT-RS steering wheel must include the LUMAIRAM center hub crest emblem',
  );
  assert.match(
    src,
    /gaugeCanvas\.width\s*=\s*1024/,
    'GT-RS instrument cluster must render at crisp HiDPI 1024x384 resolution',
  );
  assert.match(
    src,
    /goldStitchMat/,
    'GT-RS center console shifter boot & knob must feature racing-gold contrast stitching',
  );
});

test('cameraChase.js drives 1P Look-to-Apex from real slipAngle/lateralG and supports 3.8m macro Photo Mode zoom', () => {
  const camSrc = fs.readFileSync(new URL('../src/render/cameraChase.js', import.meta.url), 'utf8');
  assert.match(camSrc, /carState\.slipAngle/, '1P Look-to-Apex must read real slipAngle during drifts');
  assert.match(camSrc, /carState\.lateralG/, '1P Look-to-Apex must blend cornering lateralG');
  assert.match(camSrc, /Math\.max\(3\.8,\s*Math\.min\(19\.0/, 'Photo Mode orbit must allow 3.8m macro zoom');
});

test('computeClusterModeBadge drives live NITRO/AIRBRAKE/DRIFT/DRS badges on the 1P GT-RS cluster', () => {
  assert.equal(computeClusterModeBadge({ boostActive: true }).text, 'NITRO  DRS');
  assert.equal(computeClusterModeBadge({ braking: true, speed: 35 }).text, 'AIRBRAKE');
  assert.equal(computeClusterModeBadge({ drifting: true, speed: 40 }).text, 'DRIFT  ESC');
  assert.equal(computeClusterModeBadge({ slipstream: 0.6, speed: 55 }).text, 'DRS  VÁCUO');
  assert.equal(computeClusterModeBadge({ speed: 20 }).text, 'SPORT+  4.2 BAR');
});

test('1P GT-RS cluster formats KM/H vs MPH speed and live Sport Chrono lap timer cleanly', () => {
  assert.deepEqual(formatClusterSpeedDisplay(160, 'kmh'), { value: 160, unitLabel: 'KM/H' });
  assert.deepEqual(formatClusterSpeedDisplay(160, 'mph'), { value: 99, unitLabel: 'MPH' });
  assert.deepEqual(formatClusterSpeedDisplay(-5, 'mph'), { value: 0, unitLabel: 'MPH' });
  assert.equal(formatClusterLapTime(0), 'OIL 94°C');
  assert.equal(formatClusterLapTime(64.28), 'LAP 01:04.2');
});
