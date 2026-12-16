/**
 * Pillar 3 (O3) of the LumaRush 3D Online Ecosystem:
 * Pure deterministic protocol, room-code generator, serverless WebRTC SDP invite codec,
 * and synchronized pre-line grid slot builder for Global P2P Multiplayer Rooms (`LUMA-XXXX`).
 */

const ROOM_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Generates a readable 4-character LUMA room code (e.g. `LUMA-7K4P`).
 */
export function generateRoomCode(rng = Math.random) {
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(rng() * ROOM_ALPHABET.length) % ROOM_ALPHABET.length;
    suffix += ROOM_ALPHABET[idx];
  }
  return `LUMA-${suffix}`;
}

export function isValidRoomCode(code) {
  return typeof code === 'string' && /^LUMA-[23456789A-HJ-NP-Z]{4}$/.test(code.trim().toUpperCase());
}

/**
 * Encodes a WebRTC SDP offer/answer into a compact copy/pasteable invite token:
 * `LUMA-OFFER:<base64>` or `LUMA-ANSWER:<base64>`.
 */
export function encodeSignalPacket({ kind = 'offer', roomCode = 'LUMA-0000', pilotName = 'Piloto', sdp = '' }) {
  if (!sdp || typeof sdp !== 'string') return null;
  const tag = kind === 'answer' ? 'LUMA-ANSWER:' : 'LUMA-OFFER:';
  const payload = JSON.stringify({
    v: 1,
    k: kind === 'answer' ? 'answer' : 'offer',
    r: String(roomCode || '').trim().toUpperCase(),
    p: String(pilotName || 'Piloto').trim().slice(0, 20),
    s: sdp,
  });
  const bytes = new TextEncoder().encode(payload);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `${tag}${btoa(bin)}`;
}

/**
 * Decodes and validates a `LUMA-OFFER:...` or `LUMA-ANSWER:...` invite token.
 */
export function decodeSignalPacket(raw) {
  if (typeof raw !== 'string') return { valid: false, reason: 'not_string', packet: null };
  const trimmed = raw.trim();
  let expectedKind = null;
  let b64 = '';
  if (trimmed.startsWith('LUMA-OFFER:')) {
    expectedKind = 'offer';
    b64 = trimmed.slice('LUMA-OFFER:'.length);
  } else if (trimmed.startsWith('LUMA-ANSWER:')) {
    expectedKind = 'answer';
    b64 = trimmed.slice('LUMA-ANSWER:'.length);
  } else {
    return { valid: false, reason: 'invalid_prefix', packet: null };
  }

  try {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || parsed.v !== 1 || parsed.k !== expectedKind || typeof parsed.s !== 'string' || parsed.s.length < 16) {
      return { valid: false, reason: 'malformed_packet', packet: null };
    }
    return {
      valid: true,
      reason: 'ok',
      packet: {
        kind: parsed.k,
        roomCode: parsed.r || 'LUMA-0000',
        pilotName: parsed.p || 'Piloto',
        sdp: parsed.s,
      },
    };
  } catch {
    return { valid: false, reason: 'corrupt_base64', packet: null };
  }
}

/**
 * Assigns synchronized pre-line starting grid slots for Host + all connected online peers
 * so every car spawns side-by-side behind the finish gantry without overlapping!
 */
export function buildRoomRaceStartGrid(hostId, peerIds = []) {
  const allIds = [hostId, ...peerIds.filter((id) => id && id !== hostId)];
  const grid = {};
  for (let i = 0; i < allIds.length; i++) {
    const row = Math.floor(i / 2);
    const col = i % 2;
    grid[allIds[i]] = {
      startT: 0.992 - row * 0.0055,
      lateralOffset: col === 0 ? -3.4 : 3.4,
      slotIndex: i,
    };
  }
  return grid;
}

/**
 * Serializes a compact low-latency `peer_state` packet matching `lanClient.js`
 * so `main.js` renders online WebRTC friends seamlessly alongside LAN peers!
 */
export function serializePeerStatePacket(peerId, pilotName, carState, carPreset) {
  return {
    type: 'peer_state',
    id: peerId,
    pilotName: String(pilotName || 'Amigo').slice(0, 20),
    x: Math.round((carState.x || 0) * 100) / 100,
    y: Math.round((carState.y || 0) * 100) / 100,
    z: Math.round((carState.z || 0) * 100) / 100,
    heading: Math.round((carState.heading || 0) * 1000) / 1000,
    speed: Math.round((carState.speed || 0) * 10) / 10,
    steerAngle: Math.round((carState.steerAngle || 0) * 100) / 100,
    chassisRoll: Math.round((carState.chassisRoll || 0) * 100) / 100,
    braking: Boolean(carState.braking),
    boostActive: Boolean(carState.boostActive),
    lap: carState.lap ?? 1,
    progress: Math.round((carState.progress ?? 0) * 10000) / 10000,
    crossedStart: Boolean(carState.crossedStart),
    finished: Boolean(carState.finished),
    finishTime: carState.finishTime ?? null,
    carPreset: carPreset || 'emerald',
  };
}
