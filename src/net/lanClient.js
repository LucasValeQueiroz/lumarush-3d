/**
 * Browser LAN multiplayer client.
 * Automatically detects the local Node LAN server (`/api/lan-info`) when playing
 * on localhost or a Wi-Fi LAN IP. Silently stays inactive on static hosts like GitHub Pages.
 */

export function createLanClient(callbacks = {}) {
  const onStatus = callbacks.onStatus ?? (() => {});
  const onPeerState = callbacks.onPeerState ?? (() => {});
  const onPeerLeave = callbacks.onPeerLeave ?? (() => {});
  const onRaceStart = callbacks.onRaceStart ?? (() => {});

  let ws = null;
  let connected = false;
  let myId = null;
  let lanInfo = null;
  let lastSent = 0;

  async function init() {
    try {
      const res = await fetch('./api/lan-info', { cache: 'no-store' });
      if (!res.ok) return;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return;
      lanInfo = await res.json();
      if (!lanInfo || !lanInfo.lan) return;

      const wsProto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${wsProto}//${location.host}/ws`);

      ws.addEventListener('open', () => {
        connected = true;
        onStatus({ connected: true, lanInfo, peerCount: 0 });
      });

      const peerIds = new Set();

      ws.addEventListener('message', (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'welcome') {
            myId = msg.id;
            if (Array.isArray(msg.peers)) {
              for (const p of msg.peers) {
                peerIds.add(p.id);
                onPeerState(p);
              }
            }
            onStatus({ connected: true, lanInfo, peerCount: peerIds.size });
          } else if (msg.type === 'peer_state' && msg.id && msg.id !== myId) {
            peerIds.add(msg.id);
            onPeerState(msg);
            onStatus({ connected: true, lanInfo, peerCount: peerIds.size });
          } else if (msg.type === 'peer_leave' && msg.id) {
            peerIds.delete(msg.id);
            onPeerLeave(msg.id);
            onStatus({ connected: true, lanInfo, peerCount: peerIds.size });
          } else if (msg.type === 'lobby_update' && typeof msg.count === 'number') {
            onStatus({ connected: true, lanInfo, peerCount: Math.max(0, msg.count - 1) });
          } else if (msg.type === 'race_start') {
            const myGrid = (msg.grid && myId && msg.grid[myId]) || null;
            onRaceStart({ ...msg, myId, myGrid });
          }
        } catch {
          // Ignore invalid peer packets
        }
      });

      ws.addEventListener('close', () => {
        connected = false;
        onStatus({ connected: false, lanInfo: null, peerCount: 0 });
      });
    } catch {
      // Running on static host (e.g. GitHub Pages) -> LAN silently stays off
    }
  }

  function sendState(carState, carPreset) {
    if (!connected || !ws || ws.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    if (now - lastSent < 45) return; // ~22 Hz smooth LAN sync
    lastSent = now;

    ws.send(
      JSON.stringify({
        type: 'state',
        x: Math.round(carState.x * 100) / 100,
        y: Math.round(carState.y * 100) / 100,
        z: Math.round(carState.z * 100) / 100,
        heading: Math.round(carState.heading * 1000) / 1000,
        speed: Math.round(carState.speed * 10) / 10,
        steerAngle: Math.round(carState.steerAngle * 100) / 100,
        chassisRoll: Math.round(carState.chassisRoll * 100) / 100,
        braking: Boolean(carState.braking),
        boostActive: Boolean(carState.boostActive),
        lap: carState.lap ?? 1,
        progress: Math.round((carState.progress ?? 0) * 10000) / 10000,
        crossedStart: Boolean(carState.crossedStart),
        finished: Boolean(carState.finished),
        finishTime: carState.finishTime ?? null,
        carPreset,
      }),
    );
  }

  function requestLanRaceStart() {
    if (!connected || !ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ type: 'lobby_start' }));
    return true;
  }

  init();
  return { sendState, requestLanRaceStart, isConnected: () => connected, getMyId: () => myId };
}
