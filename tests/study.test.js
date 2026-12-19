const { test } = require('node:test');
const assert = require('node:assert/strict');
const { act, settle, view } = require('../server/study');
const { once } = require('node:events');
const connect = require('socket.io-client');
const minute = 60000;
function setup() {
  const d = {};
  for (const key of 'abcde') act(d, key, { action: 'save', name: 'Ada' }, 0);
  return d;
}
test('focus survives pause and restart, credits exactly once after offline break', () => {
  let d = setup();
  act(d, 'a', { action: 'start', minutes: 5 }, 0);
  const { id, phase } = d.profiles.a.timer;
  assert.throws(() => act(d, 'a', { action: 'cancel', id: 'old', phase }, minute));
  act(d, 'a', { action: 'pause', id, phase }, minute);
  assert.equal(settle(d, 10 * minute), false);
  act(d, 'a', { action: 'resume', id, phase }, 10 * minute);
  assert.equal(d.profiles.a.timer.end, 14 * minute);
  assert.equal(view(d, 'b', minute).timer, null);
  d = JSON.parse(JSON.stringify(d));
  assert.equal(settle(d, 20 * minute), true);
  for (let i = 0; i < 100; i++) assert.equal(settle(d, 20 * minute), false);
  assert.equal(d.profiles.a.timer, null);
  assert.equal(d.profiles.a.coffeeBalance, 1);
  assert.equal(d.profiles.a.minutes, 5);
});
function table() {
  const d = setup();
  for (const actor of 'abcd') act(d, actor, { action: 'join', id: d.table?.id }, 0);
  assert.throws(() => act(d, 'e', { action: 'join', id: d.table.id }, 0));
  const input = { action: 'begin', id: d.table.id, minutes: 5 };
  assert.throws(() => act(d, 'b', input, 0));
  act(d, 'a', input, 0);
  return d;
}
test('four same-name students share a deadline, leader transfers on leave', () => {
  const d = table();
  const id = d.table.id;
  assert.throws(() => act(d, 'b', { action: 'pause', id, phase: 'focus' }, 1));
  act(d, 'a', { action: 'leave', id }, 1);
  assert.equal(view(d, 'b', 1).table.leader, true);
  assert.equal(view(d, 'e', 1).timer, null);
  settle(d, 5 * minute);
  assert.equal(d.table.phase, 'break');
  for (const key of 'abcde') assert.equal(d.profiles[key].together, Number('bcd'.includes(key)));
  settle(d, 10 * minute);
  assert.equal(d.table, null);
});
test('abandoned paused table expires without rewards', () => {
  const d = table();
  act(d, 'a', { action: 'pause', id: d.table.id, phase: 'focus' }, 0);
  settle(d, 30 * minute);
  assert.equal(d.table, null);
  assert.equal(d.profiles.a.sessions, 0);
});
test('letter delivery requires consent, conserves coffee and rejects replay and blocked sender', () => {
  const d = setup(),
    { a, b } = d.profiles;
  a.coffeeBalance = 1;
  const input = { action: 'send', gift: true, text: 'private', to: b.id, sequence: 0 };
  assert.throws(() => act(d, 'a', input, minute));
  act(d, 'b', { action: 'mail', enabled: true }, 0);
  act(d, 'a', input, minute);
  assert.throws(() => act(d, 'a', input, 2 * minute), /already/);
  assert.equal(a.coffeeBalance, 0);
  assert.equal(b.coffeeBalance, 1);
  assert.equal(b.inbox.length, 1);
  assert.ok(!JSON.stringify(view(d, 'c', minute)).includes('private'));
  act(d, 'b', { action: 'block', from: a.id }, minute);
  assert.throws(() => act(d, 'a', { ...input, sequence: 1, gift: false }, 2 * minute), /unavailable/);
  assert.equal(b.inbox.length, 0);
});
test(
  'live café, four HTTP profiles, socket reconnect and scoped rooftop quiz',
  { timeout: 25000 },
  async (t) => {
    const fs = require('node:fs');
    const dir = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'study-'));
    process.env.CAFE_DATA_DIR = dir;
    process.env.NODE_ENV = 'test';
    process.env.HOST_KEY = require('node:crypto').randomUUID();
    const { io, server } = require('../server');
    const sockets = [];
    t.after(async () => {
      for (const s of sockets) s.disconnect();
      await new Promise((resolve) => io.close(resolve));
      fs.rmSync(dir, { recursive: true });
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    let id;
    const clients = [];
    for (const name of ['Ada', 'Bob', 'Cy', 'Dee']) {
      const initial = await fetch(base + '/api/study');
      const cookie = initial.headers.get('set-cookie').split(';')[0];
      const api = async (body, path = 'study') => {
        const response = await fetch(base + '/api/' + path, {
          method: body ? 'POST' : 'GET',
          headers: { cookie, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        assert.equal(response.status, 200);
        return response.json();
      };
      clients.push(api);
      const saved = await api({ action: 'save', name });
      assert.ok(!JSON.stringify(await api(undefined, 'state')).includes(saved.profile.id));
      id = (await api({ action: 'join', id })).table.id;
      const socket = connect(base, { extraHeaders: { cookie }, transports: ['websocket'] });
      sockets.push(socket);
      await once(socket, 'connect');
      socket.emit('player:join', { name });
      await once(socket, 'player:position');
    }
    const [a, b, c, d] = sockets;
    const welcome = await clients[0]({}, 'welcome-coffee');
    assert.equal(welcome.state.coffeeBalance, 1);
    assert.equal((await clients[1]()).profile.balance, 0);
    await clients[1]({ action: 'mail', enabled: true });
    const target = (await clients[1]()).profile.id;
    await clients[0]({ action: 'send', text: 'private note', sequence: 0, gift: true, to: target });
    assert.equal((await clients[1]()).profile.balance, 1);
    const publicState = await clients[2](undefined, 'state');
    assert.equal(publicState.coffeeBalance, 0);
    assert.ok(!JSON.stringify(publicState).includes('private note'));
    assert.ok(publicState.leaderboards.students.some((s) => s.name === 'Ada' && s.coffees === 1));
    const started = await clients[0]({ action: 'begin', minutes: 5, id });
    b.disconnect();
    b.connect();
    await once(b, 'connect');
    b.emit('player:join', { name: 'Bob' });
    await once(b, 'player:position');
    assert.equal((await clients[1]()).timer.end, started.timer.end);
    let leaked = false;
    d.on('roof:message', () => (leaked = true));
    d.on('roof:question', () => (leaked = true));
    for (const s of [a, b]) {
      s.emit('roof:enter');
      await once(s, 'roof:people');
    }
    a.emit('roof:say', 'hi');
    assert.equal((await once(b, 'roof:message'))[0].text, 'hi');
    a.emit('roof:play');
    const [q] = await once(b, 'roof:question');
    c.emit('roof:enter');
    assert.equal((await once(c, 'roof:question'))[0].spectator, true);
    for (const s of [c, b]) s.emit('roof:answer', { id: q.id, pick: 1 });
    await once(b, 'roof:recorded');
    b.emit('roof:answer', { id: q.id, pick: 0 });
    assert.deepEqual((await once(a, 'roof:result'))[0].winners, ['Bob']);
    assert.equal(leaked, false);
  },
);
