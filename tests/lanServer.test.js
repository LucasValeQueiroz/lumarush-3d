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
