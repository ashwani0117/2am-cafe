const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { io: connect } = require('socket.io-client');
const { sessions } = require('../server/access');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cafe-test-'));
const file = path.join(dir, 'store.json');
process.env.CAFE_DATA_DIR = dir;
process.env.NODE_ENV = 'test';
process.env.HOST_KEY = randomUUID();
const { io, server } = require('../server');
let base;
before(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  await new Promise(resolve => io.close(resolve));
  fs.rmSync(dir, { recursive: true });
});

function visitor() {
  let cookie = '';
  return async (url, method = 'GET', body, status = 200, token = '') => {
    const res = await fetch(base + '/api/' + url, {
      method, body: JSON.stringify(body),
      headers: { cookie, 'Content-Type': 'application/json', authorization: 'Bearer ' + token }
    });
    assert.equal(res.status, status, method + ' ' + url);
    cookie = res.headers.get('set-cookie')?.split(';')[0] || cookie;
    if (status !== 204) return res.json();
  };
}

const alice = visitor(), bob = visitor();
test('separate guests, private metadata, one award per task and welcome', async () => {
  const { task, state } = await alice('tasks', 'POST', { title: 'Graphs' }, 201);
  assert.equal(state.owners, undefined);
  const url = 'tasks/' + task.id;
  await bob(url, 'DELETE', undefined, 403);
  await bob(url + '/complete', 'PATCH', {}, 403);
  for (const expected of [true, false]) {
    const result = await alice(url + '/complete', 'PATCH', { studentName: 'Alice' });
    assert.equal(result.newlyAwarded, expected);
    assert.equal(result.state.totalCoffees, 1);
  }
  for (const expected of [true, false]) assert.equal((await alice("welcome-coffee", "POST", {})).newlyAwarded, expected);
  await alice(url, 'DELETE');
});

test('notes, saved friends, unique votes and shared décor', async () => {
  const { task } = await alice('tasks', 'POST', { title: 'Earn a decoration' }, 201);
  await alice('tasks/' + task.id + '/complete', 'PATCH', { studentName: 'Alice' });
  const state = await alice('state');
  const { note } = await alice('notes', 'POST', {
    title: 'Graph', content: 'Try BFS', deskName: state.desks[0]
  }, 201);
  await bob('notes/' + note.id, 'DELETE', undefined, 403);
  await alice('notes/' + note.id, 'DELETE');
  const { buddy } = await alice('friends', 'POST', { name: 'Sam' }, 201);
  await bob('friends', 'POST', { id: buddy.id }, 403);
  await alice('friends/' + buddy.id, 'DELETE');
  const mentor = state.leaderboards.mentors[0];
  for (let i = 0; i < 2; i++) {
    const vote = await alice('mentors/' + mentor.id + '/upvote', 'POST', {});
    assert.equal(vote.state.leaderboards.mentors.find(m => m.id === mentor.id).votes, mentor.votes + 1);
  }
  await alice('desk/claim', 'POST', { deskName: state.desks[0] });
  await alice('shop/buy', 'POST', { itemId: 'matcha' });
  const result = await alice('desk/equip', 'POST', { itemId: 'matcha', slot: 0 });
  assert.equal(result.state.placedDecor[0], 'matcha');
  assert.equal(result.state.totalCoffees, state.totalCoffees);
});

test('malformed and missing saves fail closed, backup restores', async () => {
  await alice('tasks', 'POST', { title: 'Before recovery' }, 201);
  const original = fs.readFileSync(file);
  const backup = fs.readFileSync(file + '.bak');
  for (const bad of ['{', '{}', '{"tasks":null,"totalCoffees":0}']) {
    fs.writeFileSync(file, bad);
    await alice('tasks', 'POST', { title: 'Do not save' }, 503);
    assert.equal(fs.readFileSync(file, 'utf8'), bad);
    assert.deepEqual(fs.readFileSync(file + '.bak'), backup);
  }
  fs.unlinkSync(file);
  await alice('state', 'GET', undefined, 503);
  assert.equal(fs.existsSync(file), false);
  fs.writeFileSync(file, backup);
  assert.equal((await alice('state')).revision, JSON.parse(backup).revision);
  fs.writeFileSync(file, original);
});

test('failed atomic rename leaves prior file readable', async t => {
  await alice('state');
  const bytes = fs.readFileSync(file);
  const rename = fs.renameSync;
  t.mock.method(fs, 'renameSync', (from, to) => {
    if (to === file) throw new Error('simulated write failure');
    rename(from, to);
  });
  await alice('tasks', 'POST', { title: 'Interrupted' }, 503);
  assert.deepEqual(fs.readFileSync(file), bytes);
});

test('sessions expire and invoke revocation', async () => {
  let revoked;
  const auth = sessions(token => { revoked = token; }, 5);
  const token = auth.issue();
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(auth.valid(token), false);
  assert.equal(revoked, token);
});

test('multiplayer privacy, host moderation, movement, logout and reconnect', { timeout: 8000 }, async t => {
  const { token } = await alice('host/login', 'POST', { passcode: process.env.HOST_KEY });
  await bob('screen', 'POST', {}, 403);
  await alice('screen', 'POST', { message: 'Focus' }, 200, token);
  async function join(name, hostToken) {
    const socket = connect(base, { transports: ['websocket'], forceNew: true });
    t.after(() => socket.close());
    socket.emit('player:join', { name, hostToken });
    await once(socket, 'players:snapshot');
    return socket;
  }
  const host = await join('Owner', token);
  const a = await join('A'), b = await join('B');
  const secret = randomUUID();
  const received = [];
  for (const s of [host, a, b]) s.onAny((...event) => received.push(JSON.stringify(event)));
  a.emit('player:typing', { active: true, text: secret });
  assert.deepEqual((await once(host, 'player:typing'))[0], { id: a.id, active: true });
  a.emit('player:update', { targetId: b.id, name: 'Denied' });
  a.emit('player:update', { name: 'Alice' });
  assert.equal((await once(b, 'player:updated'))[0].name, 'Alice');
  assert.equal(received.some(v => v.includes(secret)), false);
  host.emit('player:update', { targetId: b.id, name: 'Approved' });
  assert.equal((await once(b, 'player:updated'))[0].name, 'Approved');
  a.emit('player:move', { x: 800, y: 500, facing: 'up' });
  assert.equal((await once(a, 'player:position'))[0].x, 184);
  a.emit('player:move', { x: 186, y: 136, facing: 'right' });
  assert.equal((await once(b, 'player:moved'))[0].x, 186);
  const revision = once(b, 'state:revision');
  const { state } = await alice('tasks', 'POST', { title: 'Sockets' }, 201);
  assert.equal((await revision)[0], state.revision);
  const revoked = once(host, 'host:revoked');
  await alice('host/logout', 'POST', {}, 204, token);
  await revoked;
  await alice('host/verify', 'GET', undefined, 401, token);
  const left = once(b, 'player:left');
  a.disconnect();
  await left;
  a.connect();
  a.emit('player:join', { name: 'Alice' });
  const [snapshot] = await once(a, 'players:snapshot');
  assert.equal(snapshot.length, 3);
  assert.equal(snapshot.some(p => p.isHost), false);
});

test('host manages legacy buddies, login budget is enforced', async () => {
  const { token } = await alice('host/login', 'POST', { passcode: process.env.HOST_KEY });
  const buddy = (await bob('state')).friendAvatars[0];
  await bob('friends', 'POST', buddy, 403);
  await alice('friends', 'POST', buddy, 201, token);
  const responses = [];
  for (let i = 0; i < 5; i++) {
    const res = await fetch(base + '/api/host/login', { method: 'POST' });
    responses.push(res.status);
  }
  assert.equal(responses[0], 401);
  assert.equal(responses.at(-1), 429);
});
