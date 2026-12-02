import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUNNY_VALLEY_TRACK,
  createTrack,
  sampleTrackAt,
  projectOntoTrack,
} from '../src/core/track.js';

test('createTrack builds a closed Sunny Valley circuit with valid tangents and arc length', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);

  assert.equal(track.id, 'sunny-valley');
  assert.equal(track.roadWidth, 16);
  assert.equal(track.halfWidth, 8);
  assert.equal(track.laps, 3);
  assert.ok(track.samples.length >= 200, 'should have dense spline samples');
  assert.ok(track.totalLength > 500, 'circuit should have realistic racing length');

  // Every sample must have unit-length tangent and horizontal right vector
  for (const s of track.samples) {
    const tMag = Math.hypot(s.tx, s.ty, s.tz);
    const rMag = Math.hypot(s.rx, s.rz);
    assert.ok(Math.abs(tMag - 1) < 1e-6, `tangent length should be 1, got ${tMag}`);
    assert.ok(Math.abs(rMag - 1) < 1e-6, `right length should be 1, got ${rMag}`);
    // Right vector must be orthogonal to horizontal tangent
    const dot = s.tx * s.rx + s.tz * s.rz;
    assert.ok(Math.abs(dot) < 1e-6, `right must be perpendicular to tangent, dot=${dot}`);
  }
});

test('sampleTrackAt wraps t smoothly around [0, 1)', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const start = sampleTrackAt(track, 0);
  const wrapped = sampleTrackAt(track, 1);
  const negativeWrap = sampleTrackAt(track, -0.00001);

  assert.ok(Math.hypot(start.x - wrapped.x, start.z - wrapped.z) < 1e-6);
  assert.ok(Math.hypot(start.x - negativeWrap.x, start.z - negativeWrap.z) < 0.1);
});

test('projectOntoTrack accurately recovers lateral offset and progress', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const mid = sampleTrackAt(track, 0.35);
  const offset = 4.25;
  const testX = mid.x + mid.rx * offset;
  const testZ = mid.z + mid.rz * offset;

  const proj = projectOntoTrack(track, testX, testZ);
  assert.ok(Math.abs(proj.lateralOffset - offset) < 0.35, `expected ~${offset}, got ${proj.lateralOffset}`);
  assert.ok(Math.abs(proj.t - 0.35) < 0.02, `expected t~0.35, got ${proj.t}`);
});

test('createTrack rejects fewer than 4 control points', () => {
  assert.throws(() => createTrack({ controlPoints: [{ x: 0, y: 0, z: 0 }] }));
});
