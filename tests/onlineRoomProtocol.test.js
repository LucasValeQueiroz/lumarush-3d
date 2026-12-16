import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRoomRaceStartGrid,
  decodeSignalPacket,
  encodeSignalPacket,
  generateRoomCode,
  isValidRoomCode,
  serializePeerStatePacket,
} from '../src/core/onlineRoomProtocol.js';

test('generateRoomCode produces valid LUMA-XXXX codes without ambiguous characters', () => {
  for (let i = 0; i < 20; i++) {
    const code = generateRoomCode();
    assert.equal(isValidRoomCode(code), true, `invalid code generated: ${code}`);
    assert.doesNotMatch(code.slice(5), /[01IO]/);
  }
  assert.equal(isValidRoomCode('BAD-1234'), false);
});

test('encodeSignalPacket and decodeSignalPacket round-trip WebRTC offer and answer tokens', () => {
  const fakeSdp = 'v=0\r\no=- 123456 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n';
  const offerToken = encodeSignalPacket({
    kind: 'offer',
    roomCode: 'LUMA-7K4P',
    pilotName: 'Lucas',
    sdp: fakeSdp,
  });
  assert.ok(offerToken && offerToken.startsWith('LUMA-OFFER:'));

  const decodedOffer = decodeSignalPacket(offerToken);
  assert.equal(decodedOffer.valid, true);
  assert.equal(decodedOffer.packet.kind, 'offer');
  assert.equal(decodedOffer.packet.roomCode, 'LUMA-7K4P');
  assert.equal(decodedOffer.packet.pilotName, 'Lucas');
  assert.equal(decodedOffer.packet.sdp, fakeSdp);

  const answerToken = encodeSignalPacket({
    kind: 'answer',
    roomCode: 'LUMA-7K4P',
    pilotName: 'Marcelo',
    sdp: fakeSdp,
  });
  assert.ok(answerToken && answerToken.startsWith('LUMA-ANSWER:'));
  const decodedAnswer = decodeSignalPacket(answerToken);
  assert.equal(decodedAnswer.valid, true);
  assert.equal(decodedAnswer.packet.kind, 'answer');

  assert.equal(decodeSignalPacket('GARBAGE').valid, false);
});

test('buildRoomRaceStartGrid assigns staggered non-overlapping pre-line grid slots', () => {
  const grid = buildRoomRaceStartGrid('host-1', ['guest-2', 'guest-3']);
  assert.equal(Object.keys(grid).length, 3);
  assert.ok(grid['host-1'].startT > 0.98 && grid['host-1'].startT < 1.0);
  assert.equal(grid['host-1'].lateralOffset, -3.4);
  assert.equal(grid['guest-2'].lateralOffset, 3.4);
  assert.ok(grid['guest-3'].startT < grid['host-1'].startT);
});

test('serializePeerStatePacket outputs lanPeers-compatible quantized peer_state payload', () => {
  const pkt = serializePeerStatePacket(
    'p2p-abc',
    'Igor',
    { x: 12.3456, y: 0.123, z: -45.678, heading: 1.23456, speed: 42.34, steerAngle: -0.256, chassisRoll: 0.044, lap: 2, progress: 0.456789 },
    'coral',
  );
  assert.equal(pkt.type, 'peer_state');
  assert.equal(pkt.id, 'p2p-abc');
  assert.equal(pkt.pilotName, 'Igor');
  assert.equal(pkt.x, 12.35);
  assert.equal(pkt.z, -45.68);
  assert.equal(pkt.carPreset, 'coral');
});
