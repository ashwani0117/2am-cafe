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

test('Café 2 startup initializes only its own store and preserves orphaned backups', async t => {
  const { spawn } = require('node:child_process');
  const root = fs.mkdtempSync(path.join(__dirname, '../.second-test-'));
  const serverDir = path.join(root, 'server');
  fs.mkdirSync(serverDir);
  fs.symlinkSync(path.resolve(__dirname, '../public'), path.join(root, 'public'), 'junction');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const file of fs.readdirSync(path.join(__dirname, '../server'))) {
    if (file.endsWith('.js')) fs.copyFileSync(path.join(__dirname, '../server', file), path.join(serverDir, file));
  }
  const scripts = require('../package.json').scripts;
  const inherited = path.join(root, 'primary');
  const file = path.join(serverDir, 'second-data/store.json');
  async function check(command, status) {
    const [exe, ...args] = scripts[command].split(' ');
    const child = spawn(exe, args, {
      cwd: root,
      stdio: ["ignore", "pipe", "inherit"],
      env: { ...process.env, NODE_ENV: 'production', CAFE_DATA_DIR: inherited, CAFE_INIT: '0', PORT: '0' }
    });
    try {
      const [line] = await Promise.race([
        once(child.stdout, 'data'),
        once(child, 'exit').then(() => { throw Error('Server exited before listening'); })
      ]);
      const port = line.toString().match(/localhost:(\d+)/)[1];
      const res = await fetch('http://127.0.0.1:' + port + '/health');
      assert.equal(res.status, status);
      assert.equal(fs.existsSync(inherited), false);
    } finally {
      if (child.exitCode === null) {
        child.kill();
        await once(child, 'exit');
      }
    }
  }
  await check('start', 200);
  const saved = fs.readFileSync(file);
  await check('start:second', 200);
  assert.deepEqual(fs.readFileSync(file), saved);
  fs.renameSync(file, file + '.bak');
  await check('start', 503);
  assert.equal(fs.existsSync(file), false);
  assert.deepEqual(fs.readFileSync(file + '.bak'), saved);
});
