const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

test('production requires explicit initialization, guest mode works without host credentials', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cafe-release-'));
  process.env.CAFE_DATA_DIR = dir;
  process.env.NODE_ENV = 'production';
  delete process.env.HOST_KEY;
  delete process.env.CAFE_INIT;
  const { server, io } = require('../server');
  t.after(async () => {
    await new Promise(resolve => io.close(resolve));
    fs.rmSync(dir, { recursive: true });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const get = (url, options) => fetch('http://127.0.0.1:' + server.address().port + url, options);
  assert.equal((await get('/health')).status, 503);
  assert.deepEqual(fs.readdirSync(dir), []);
  process.env.CAFE_INIT = '1';
  assert.equal((await get('/health')).status, 200);
  delete process.env.CAFE_INIT;
  assert.equal((await get('/api/host/login', { method: 'POST' })).status, 503);
  assert.equal((await get('/api/state')).status, 200);
  const shell = await (await get('/')).text();
  assert.ok(shell.includes('/vendor/three-r160.min.js'));
  const script = await get('/vendor/three-r160.min.js');
  assert.equal(script.status, 200);
  assert.match(await script.text(), /THREE/);
  const sw = await (await get('/sw.js')).text();
  for (const [, url] of sw.matchAll(/^  '(\/[^']*)'/gm)) {
    const asset = await get(url);
    assert.equal(asset.status, 200, url);
    await asset.arrayBuffer();
  }
});
