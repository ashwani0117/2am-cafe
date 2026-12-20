const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const connect = require('socket.io-client');

test('Gauri hosts 78 students on one network with private help and shared movement', { timeout: 60000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'cafe-class-'));
  process.env.CAFE_DATA_DIR = dir;
  process.env.NODE_ENV = 'test';
  process.env.HOST_KEY = randomUUID();
  const { server, io } = require('../server');
  const clients = [];
  t.after(async () => {
    for (const socket of clients) socket.close();
    await new Promise(resolve => io.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = async (path, body, cookie = '') => {
    const response = await fetch(base + '/api/' + path, {
      method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', cookie }
    });
    assert.equal(response.status, 200, path);
    return response;
  };
  const login = await post('host/login', { passcode: process.env.HOST_KEY });
  const { token } = await login.json();
  async function enter(name, hostToken) {
    const socket = connect(base, { transports: ['websocket'], auth: { movement: 'frames' } });
    clients.push(socket);
    const snapshot = once(socket, 'players:snapshot');
    socket.emit('player:join', { name, hostToken, isHost: true });
    const [people] = await snapshot;
    const me = people.find(p => p.id === socket.id);
    assert.equal(me.isHost, Boolean(hostToken));
    return { socket, me };
  }
  const { socket: host } = await enter('Gauri', token);
  const arrivals = new Set();
  host.on('player:joined', p => arrivals.add(p.id));
  const group = await Promise.all(Array.from({length: 78}, (_, i) => enter('Student ' + i)));
  const overview = await fetch(base + '/api/host/overview', { headers: { Authorization: 'Bearer ' + token } });
  const { players } = await overview.json();
  assert.equal(players.length, 79);
  assert.equal(arrivals.size, 78);
  assert.equal(players.filter(p => p.isHost).length, 1);
  assert.equal(new Set(players.map(p => [p.x, p.y].join())).size, 79);
  assert.equal(JSON.stringify(players).includes(token), false);
  assert.equal((await fetch(base + '/api/host/overview')).status, 403);

  const help = once(host, 'class:hands');
  const first = group[0].socket;
  let leaked = false;
  group[1].socket.on('class:hands', () => leaked = true);
  first.emit('class:help', true);
  assert.deepEqual((await help)[0], [first.id]);
  const resolved = once(first, 'class:resolved');
  host.emit('class:resolve', first.id);
  await resolved;
  assert.equal(leaked, false);
  const drink = once(host, 'cafe:served');
  first.emit('cafe:order', 1);
  assert.deepEqual((await drink)[0], { id: first.id, index: 1 });

  const moved = new Set();
  const movement = new Promise(resolve => {
    host.on('players:moved', frame => {
      for (const [id, , , , walking] of frame) if (!walking) moved.add(id);
      if (moved.size === 78) resolve();
    });
  });
  const corrections = [];
  for (const { socket, me } of group) {
    socket.on('player:position', () => corrections.push(me.id));
    socket.emit('player:move', { x: me.x, y: me.y - 3, facing: 'up', isMoving: true });
    socket.emit('player:move', { x: me.x, y: me.y - 3, facing: 'up', isMoving: false });
  }
  await movement;
  assert.deepEqual(corrections, []);
  // Each student saves and starts focus from the same IP.
  const timers = await Promise.all(group.map(async ({ me }) => {
    const saved = await post('study', { action: 'save', name: me.name });
    const cookie = saved.headers.get('set-cookie').split(';')[0];
    assert.equal((await saved.json()).profile.name, me.name);
    const start = await post('study', { action: 'start', minutes: 5 }, cookie);
    const personal = await start.json();
    assert.equal(personal.profile.name, me.name);
    assert.ok(personal.timer);
    return personal.timer.id;
  }));
  assert.equal(new Set(timers).size, 78);
  const departure = once(host, 'player:left');
  const id = first.id;
  first.disconnect();
  assert.equal((await departure)[0].id, id);
  assert.equal((await (await fetch(base + '/health')).json()).online, 78);
});
