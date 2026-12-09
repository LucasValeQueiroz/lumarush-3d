import test from 'node:test';
import assert from 'node:assert/strict';
import { createLanServer } from '../server/lanServer.mjs';

test('LAN server serves /api/lan-info JSON and index.html on ephemeral port', async () => {
  const { server } = createLanServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const { port } = server.address();
    const infoRes = await fetch(`http://127.0.0.1:${port}/api/lan-info`);
    assert.equal(infoRes.status, 200);
    const info = await infoRes.json();
    assert.equal(info.lan, true);
    assert.equal(info.port, port);
    assert.ok(Array.isArray(info.ips));

    const htmlRes = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('LumaRush 3D'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('LAN server broadcasts synchronized race_start with pre-line grid slots to all connected peers', async () => {
  const { server } = createLanServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const { port } = server.address();
    const ws1 = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const ws2 = new WebSocket(`ws://127.0.0.1:${port}/ws`);

    const msgs1 = [];
    const msgs2 = [];
    ws1.addEventListener('message', (e) => msgs1.push(JSON.parse(e.data)));
    ws2.addEventListener('message', (e) => msgs2.push(JSON.parse(e.data)));

    await Promise.all([
      new Promise((res) => ws1.addEventListener('open', res, { once: true })),
      new Promise((res) => ws2.addEventListener('open', res, { once: true })),
    ]);

    // Wait briefly for welcome + lobby_update
    await new Promise((res) => setTimeout(res, 80));
    ws1.send(JSON.stringify({ type: 'lobby_start' }));

    // Wait for synchronized race_start on both clients
    await new Promise((res) => setTimeout(res, 120));

    const start1 = msgs1.find((m) => m.type === 'race_start');
    const start2 = msgs2.find((m) => m.type === 'race_start');
    assert.ok(start1, 'client 1 should receive synchronized race_start');
    assert.ok(start2, 'client 2 should receive synchronized race_start');
    assert.equal(Object.keys(start1.grid).length, 2, 'grid should include both LAN players');
    for (const slot of Object.values(start1.grid)) {
      assert.ok(slot.startT > 0.9 && slot.startT < 1.0, 'LAN grid slot must be before start/finish line');
    }

    ws1.close();
    ws2.close();
    await new Promise((res) => setTimeout(res, 40));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
