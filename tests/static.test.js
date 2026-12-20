const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const build = require('../scripts/build-static');

test('Vercel shell is self-contained and solo rewards survive reload', async t => {
  const out = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cafe-static-'));
  t.after(() => fs.rmSync(out, { recursive: true }));
  build(out);
  const read = file => fs.readFileSync(path.join(out, file), 'utf8');
  assert.doesNotMatch(read('index.html'), /socket\.io/);
  const shell = read('sw.js').split('const SHELL_ASSETS = [')[1].split('];')[0];
  for (const [, file] of shell.matchAll(/'([^']+)'/g)) assert.ok(fs.existsSync(path.join(out, file)), file);
  const saved = new Map();
  const localStorage = { getItem: k => saved.get(k) ?? null, setItem: (k,v) => saved.set(k,v) };
  function boot() {
    const window = { crypto: require('node:crypto') };
    vm.runInNewContext(read('solo.js'), { window, localStorage, navigator: {}, Response });
    return async (url, body) => {
      const res = await window.soloRequest('/api/' + url, { body: JSON.stringify(body) });
      assert.ok(res.ok, url);
      return res.json();
    };
  }
  const api = boot();
  await api('study', { action: 'save', name: 'Ada', avatar: {} });
  const { task } = await api('tasks', { title: 'Graphs' });
  await api('tasks/' + task.id + '/complete', {});
  const focus = await api('study', { action: 'start', minutes: 25 });
  const restored = await boot()('study');
  assert.equal(restored.profile.balance, 1);
  assert.equal(restored.timer.end, focus.timer.end);
});

test('solo build only exposes a configured public multiplayer origin', t => {
  const out = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cafe-link-'));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  const html = () => fs.readFileSync(path.join(out, 'index.html'), 'utf8');
  build(out);
  assert.match(html(), /id="invite-cafe" hidden/);
  build(out, 'https://cafe.example.org/');
  assert.match(html(), /data-server="https:\/\/cafe.example.org"/);
  assert.throws(() => build(out, 'https://cafe.example.org/deploy?token=private'), /public HTTPS/);
});
