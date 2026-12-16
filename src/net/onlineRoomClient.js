/**
 * Serverless Cross-Play WebRTC P2P Global Multiplayer Room Client (`LUMA-XXXX`).
 * Works 100% across different networks (PC, Web, Android 4G/Wi-Fi) with zero server cost
 * using unordered low-latency RTCDataChannels + compact `LUMA-OFFER` / `LUMA-ANSWER` tokens.
 */

import {
  buildRoomRaceStartGrid,
  decodeSignalPacket,
  encodeSignalPacket,
  generateRoomCode,
  serializePeerStatePacket,
} from '../core/onlineRoomProtocol.js';

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function waitForIceGathering(pc, timeoutMs = 2800) {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      pc.removeEventListener('icegatheringstatechange', onChange);
      resolve();
    }, timeoutMs);
    function onChange() {
      if (pc.iceGatheringState === 'complete') {
        clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', onChange);
        resolve();
      }
    }
    pc.addEventListener('icegatheringstatechange', onChange);
  });
}

export function createOnlineRoomClient(callbacks = {}) {
  const onStatus = callbacks.onStatus ?? (() => {});
  const onPeerState = callbacks.onPeerState ?? (() => {});
  const onPeerLeave = callbacks.onPeerLeave ?? (() => {});
  const onRaceStart = callbacks.onRaceStart ?? (() => {});

  const myId = `p2p-${Math.random().toString(36).slice(2, 8)}`;
  let pc = null;
  let channel = null;
  let roomCode = null;
  let role = null; // 'host' | 'guest'
  let remotePeerId = null;
  let remotePilotName = null;
  let connected = false;
  let lastSentMs = 0;

  function emitStatus(stateText = 'idle') {
    onStatus({
      connected,
      state: stateText,
      roomCode,
      role,
      remotePilotName,
      peerCount: connected ? 1 : 0,
    });
  }

  function close() {
    if (remotePeerId) {
      onPeerLeave(remotePeerId);
      remotePeerId = null;
    }
    if (channel) {
      try {
        channel.close();
      } catch {
        // ignore
      }
      channel = null;
    }
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      pc = null;
    }
    connected = false;
    roomCode = null;
    role = null;
    remotePilotName = null;
    emitStatus('idle');
  }

  function wireDataChannel(dc) {
    channel = dc;
    dc.addEventListener('open', () => {
      connected = true;
      emitStatus('connected');
    });
    dc.addEventListener('close', () => {
      connected = false;
      if (remotePeerId) {
        onPeerLeave(remotePeerId);
        remotePeerId = null;
      }
      emitStatus('disconnected');
    });
    dc.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'peer_state' && msg.id && msg.id !== myId) {
          remotePeerId = msg.id;
          if (msg.pilotName) remotePilotName = msg.pilotName;
          onPeerState(msg);
        } else if (msg.type === 'race_start') {
          const myGrid = (msg.grid && msg.grid[myId]) || msg.guestGrid || null;
          onRaceStart({ ...msg, myId, myGrid });
        }
      } catch {
        // Ignore malformed peer packets
      }
    });
  }

  /**
   * Host Step 1: creates a new `LUMA-XXXX` room and returns a copyable `LUMA-OFFER:...` invite token.
   */
  async function createRoom(pilotName = 'Piloto') {
    if (typeof RTCPeerConnection === 'undefined') {
      return { ok: false, reason: 'webrtc_unsupported' };
    }
    close();
    role = 'host';
    roomCode = generateRoomCode();
    pc = new RTCPeerConnection(ICE_CONFIG);
    const dc = pc.createDataChannel('lumarush-sync', { ordered: false, maxRetransmits: 0 });
    wireDataChannel(dc);

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIceGathering(pc);

    const token = encodeSignalPacket({
      kind: 'offer',
      roomCode,
      pilotName,
      sdp: pc.localDescription?.sdp || offer.sdp,
    });
    emitStatus('waiting_answer');
    return { ok: Boolean(token), roomCode, token };
  }

  /**
   * Host Step 2: accepts the guest's `LUMA-ANSWER:...` token to complete the P2P handshake.
   */
  async function acceptGuestAnswer(answerToken) {
    if (!pc || role !== 'host') return { ok: false, reason: 'no_active_host_room' };
    const decoded = decodeSignalPacket(answerToken);
    if (!decoded.valid || decoded.packet.kind !== 'answer') {
      return { ok: false, reason: decoded.reason || 'invalid_answer' };
    }
    remotePilotName = decoded.packet.pilotName;
    await pc.setRemoteDescription({ type: 'answer', sdp: decoded.packet.sdp });
    emitStatus('connecting');
    return { ok: true, remotePilotName };
  }

  /**
   * Guest Step 1: joins a host's `LUMA-OFFER:...` token and returns a `LUMA-ANSWER:...` token to send back.
   */
  async function joinRoomWithOffer(offerToken, pilotName = 'Piloto') {
    if (typeof RTCPeerConnection === 'undefined') {
      return { ok: false, reason: 'webrtc_unsupported' };
    }
    const decoded = decodeSignalPacket(offerToken);
    if (!decoded.valid || decoded.packet.kind !== 'offer') {
      return { ok: false, reason: decoded.reason || 'invalid_offer' };
    }
    close();
    role = 'guest';
    roomCode = decoded.packet.roomCode;
    remotePilotName = decoded.packet.pilotName;
    pc = new RTCPeerConnection(ICE_CONFIG);
    pc.addEventListener('datachannel', (ev) => wireDataChannel(ev.channel));

    await pc.setRemoteDescription({ type: 'offer', sdp: decoded.packet.sdp });
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitForIceGathering(pc);

    const token = encodeSignalPacket({
      kind: 'answer',
      roomCode,
      pilotName,
      sdp: pc.localDescription?.sdp || answer.sdp,
    });
    emitStatus('waiting_host');
    return { ok: Boolean(token), roomCode, remotePilotName, token };
  }

  function sendState(carState, carPreset, pilotName = 'Piloto') {
    if (!connected || !channel || channel.readyState !== 'open') return;
    const now = performance.now();
    if (now - lastSentMs < 40) return; // ~25 Hz low-latency P2P telemetry
    lastSentMs = now;
    try {
      channel.send(JSON.stringify(serializePeerStatePacket(myId, pilotName, carState, carPreset)));
    } catch {
      // Ignore transient datachannel congestion
    }
  }

  function launchOnlineRace() {
    if (!connected || !channel || channel.readyState !== 'open') return false;
    const guestId = remotePeerId || 'guest-slot';
    const grid = buildRoomRaceStartGrid(myId, [guestId]);
    const msg = {
      type: 'race_start',
      roomCode,
      grid,
      guestGrid: grid[guestId],
    };
    try {
      channel.send(JSON.stringify(msg));
    } catch {
      return false;
    }
    onRaceStart({ ...msg, myId, myGrid: grid[myId] });
    return true;
  }

  return {
    createRoom,
    acceptGuestAnswer,
    joinRoomWithOffer,
    sendState,
    launchOnlineRace,
    close,
    isConnected: () => connected,
    getRoomCode: () => roomCode,
    getMyId: () => myId,
  };
}
