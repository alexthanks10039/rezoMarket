import test from 'node:test';
import assert from 'node:assert/strict';

process.env.VERCEL = '1';
process.env.CORS_ALLOWED_ORIGINS = 'https://store.example, https://preview.example/';

const { default: app } = await import('../../src/index.js');
const server = app.listen(0);
const address = server.address();
const baseUrl = `http://127.0.0.1:${address.port}`;

test('CORS allows configured origins and rejects unlisted browser origins', async (t) => {
  t.after(() => server.close());

  const allowed = await fetch(`${baseUrl}/health`, {
    headers: { Origin: 'https://store.example' },
  });
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://store.example');

  const preview = await fetch(`${baseUrl}/health`, {
    headers: { Origin: 'https://preview.example' },
  });
  assert.equal(preview.headers.get('access-control-allow-origin'), 'https://preview.example');

  const denied = await fetch(`${baseUrl}/health`, {
    headers: { Origin: 'https://attacker.example' },
  });
  assert.equal(denied.headers.get('access-control-allow-origin'), null);

  const serverToServer = await fetch(`${baseUrl}/health`);
  assert.equal(serverToServer.status, 200);
});
