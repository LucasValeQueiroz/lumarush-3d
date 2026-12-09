import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

/**
 * Zero-dependency Node.js local static + WebSocket (RFC 6455) LAN multiplayer server.
 * Run `node server/lanServer.mjs` (or double-click `Jogar-LumaRush-LAN.bat`) to host
 * LumaRush 3D for every PC & phone on the same Wi-Fi/Ethernet network!
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.hdr': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.ico': 'image/x-icon',
};

export function getLanAddresses() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const list of Object.values(nets)) {
    if (!Array.isArray(list)) continue;
    for (const info of list) {
      if (info.family === 'IPv4' && !info.internal) {
        ips.push(info.address);
      }
    }
  }
  return ips;
}

function encodeWsText(str) {
  const payload = Buffer.from(str, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x81, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function decodeWsFrames(buffer) {
  const messages = [];
  let offset = 0;

  while (offset + 2 <= buffer.length) {
    const byte1 = buffer[offset];
    const byte2 = buffer[offset + 1];
    const opcode = byte1 & 0x0f;
    const masked = (byte2 & 0x80) !== 0;
    let payloadLen = byte2 & 0x7f;
    let headerLen = 2;

    if (payloadLen === 126) {
      if (offset + 4 > buffer.length) break;
      payloadLen = buffer.readUInt16BE(offset + 2);
      headerLen = 4;
    } else if (payloadLen === 127) {
      if (offset + 10 > buffer.length) break;
      payloadLen = Number(buffer.readBigUInt64BE(offset + 2));
      headerLen = 10;
    }

    const maskLen = masked ? 4 : 0;
    const frameTotal = headerLen + maskLen + payloadLen;
    if (offset + frameTotal > buffer.length) break;

    if (opcode === 0x8) {
      messages.push({ type: 'close' });
    } else if (opcode === 0x1) {
      const payloadStart = offset + headerLen + maskLen;
      const data = Buffer.alloc(payloadLen);
      if (masked) {
        const mask = buffer.subarray(offset + headerLen, offset + headerLen + 4);
        for (let i = 0; i < payloadLen; i++) {
          data[i] = buffer[payloadStart + i] ^ mask[i % 4];
        }
      } else {
        buffer.copy(data, 0, payloadStart, payloadStart + payloadLen);
      }
      messages.push({ type: 'text', data: data.toString('utf8') });
    }

    offset += frameTotal;
  }

  return { messages, remaining: buffer.subarray(offset) };
}

export function createLanServer(options = {}) {
  const rootDir = options.rootDir ?? ROOT_DIR;
  const clients = new Map(); // id -> { socket, state }
  let nextId = 1;

  function broadcast(senderId, obj) {
    const frame = encodeWsText(JSON.stringify(obj));
    for (const [id, client] of clients.entries()) {
      if (id === senderId) continue;
      if (!client.socket.destroyed) {
        client.socket.write(frame);
      }
    }
  }

  function broadcastAll(obj) {
    const frame = encodeWsText(JSON.stringify(obj));
    for (const client of clients.values()) {
      if (!client.socket.destroyed) {
        client.socket.write(frame);
      }
    }
  }

  function broadcastLobbyUpdate() {
    const players = Array.from(clients.keys()).map((pid, idx) => ({ id: pid, slot: idx }));
    broadcastAll({ type: 'lobby_update', count: players.length, players });
  }

  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (urlPath === '/api/lan-info') {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 4173;
      const payload = JSON.stringify({
        lan: true,
        port,
        ips: getLanAddresses(),
        playersOnline: clients.size,
      });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(payload);
      return;
    }

    const safeRel = path.normalize(urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, ''));
    const fullPath = path.resolve(rootDir, safeRel);
    if (!fullPath.startsWith(rootDir)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.readFile(fullPath, (err, content) => {
      if (err) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      res.end(content);
    });
  });

  server.on('upgrade', (req, socket) => {
    const urlPath = (req.url || '').split('?')[0];
    if (urlPath !== '/ws') {
      socket.destroy();
      return;
    }
    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.destroy();
      return;
    }

    const accept = crypto
      .createHash('sha1')
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64');

    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        '\r\n',
      ].join('\r\n'),
    );

    const id = `p${nextId++}`;
    clients.set(id, { socket, state: null });

    // Send welcome packet with assigned ID and existing peers
    const existingPeers = [];
    for (const [peerId, peer] of clients.entries()) {
      if (peerId !== id && peer.state) {
        existingPeers.push({ id: peerId, ...peer.state });
      }
    }
    socket.write(encodeWsText(JSON.stringify({ type: 'welcome', id, peers: existingPeers })));
    broadcastLobbyUpdate();

    let recvBuf = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      recvBuf = Buffer.concat([recvBuf, chunk]);
      const { messages, remaining } = decodeWsFrames(recvBuf);
      recvBuf = remaining;

      for (const msg of messages) {
        if (msg.type === 'close') {
          socket.end();
          return;
        }
        if (msg.type === 'text') {
          try {
            const parsed = JSON.parse(msg.data);
            if (parsed && parsed.type === 'state') {
              const entry = clients.get(id);
              if (entry) entry.state = parsed;
              broadcast(id, { ...parsed, type: 'peer_state', id });
            } else if (parsed && parsed.type === 'lobby_start') {
              // Build staggered pre-line starting grid for every connected LAN player
              const ids = Array.from(clients.keys());
              const grid = {};
              ids.forEach((pid, idx) => {
                grid[pid] = {
                  startT: Math.min(0.992, 0.956 + idx * 0.008),
                  lateralOffset: ids.length === 1 ? 0 : idx % 2 === 0 ? -4.5 : 4.5,
                };
              });
              broadcastAll({
                type: 'race_start',
                initiatedBy: id,
                startAt: Date.now() + 250,
                grid,
              });
            }
          } catch {
            // Ignore malformed JSON frames
          }
        }
      }
    });

    const cleanup = () => {
      if (clients.delete(id)) {
        broadcast(id, { type: 'peer_leave', id });
        broadcastLobbyUpdate();
      }
    };
    socket.on('close', cleanup);
    socket.on('error', cleanup);
  });

  return { server, clients };
}

// Direct CLI execution: `node server/lanServer.mjs [port]`
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.argv[2] || process.env.PORT || 4173);
  const { server } = createLanServer();
  server.listen(port, '0.0.0.0', () => {
    const ips = getLanAddresses();
    console.log('\n🏁 LumaRush 3D — Servidor Local & Multiplayer LAN ativo!');
    console.log(`   👉 Neste PC:        http://localhost:${port}`);
    for (const ip of ips) {
      console.log(`   👉 Amigos (Wi-Fi):  http://${ip}:${port}`);
    }
    console.log('   Pressione Ctrl+C para encerrar.\n');
  });
}
