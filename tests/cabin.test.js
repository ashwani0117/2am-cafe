const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { io: connect } = require('socket.io-client');
const { spawn, tracker } = require('../server/movement');
const layout = require('../public/layout');

test('crowded spawns, swept contact, chair and cushion separation', () => {
  const crowd = new Map();
  for (let i = 0; i < 24; i++) {
    const p = spawn(crowd, null, 184, 136);
    for (const other of crowd.values()) assert.ok(Math.hypot(p.x - other.x, p.y - other.y) >= 16);
    crowd.set(i, p);
  }
  assert.ok(layout.blocked(0, 0, 2, 0, 1, 0));
  assert.ok(!layout.blocked(0, 0, 2, 0, 1, 1));
  const seated = { x: 207, y: 105 };
  const visitor = { x: 225, y: 105 };
  const people = new Map([
    ['a', seated],
    ['b', visitor],
  ]);
  const allow = tracker(people);
  const sit = {
    isSitting: true,
    facing: 'down',
    sitMode: 'sofa',
    activeDeskName: 'Waiting Sofa',
    y: 105,
  };
  assert.equal(allow(visitor, { ...sit, x: 207 }), false);
  assert.equal(allow(visitor, { ...sit, x: 216 }), false);
  assert.equal(allow(visitor, { ...sit, x: 224 }), false);
  assert.equal(allow(visitor, { ...sit, x: 225 }), true);
  assert.equal(allow(visitor, { x: 214, y: 105, facing: 'left' }), false);
  people.delete('a');
  assert.equal(allow(visitor, { ...sit, x: 207 }), true);
  assert.equal(allow({ x: 110, y: 324 }, { x: 112, y: 324, facing: 'right' }), false);
});

test(
  'cabin isolates signaling, seats four, locks presenting and releases seats on disconnect',
  { timeout: 15000 },
  async (t) => {
    const { io, server } = require('../server');
    const clients = [];
    t.after(async () => {
      clients.forEach((c) => c.close());
      await new Promise((resolve) => io.close(resolve));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    let state;
    const seats = new Set();
    for (let i = 0; i < 5; i++) {
      const s = connect(base, { transports: ['websocket'], forceNew: true });
      clients.push(s);
      s.emit('player:join', { name: 'Student' });
      await once(s, 'players:snapshot');
      if (i === 4) break;
      const moved = once(s, 'player:position');
      s.emit('cabin:join');
      [state] = await once(s, 'cabin:state');
      const [p] = await moved;
      assert.ok(layout.inside(p.x / 16, p.y / 16));
      seats.add([p.x, p.y].join(','));
      assert.equal(state.people[i].mic, false);
    }
    assert.equal(seats.size, 4);
    const [a, b, , , visitor] = clients;
    visitor.emit('cabin:join');
    await once(visitor, 'cabin:full');
    let leaked = false;
    visitor.on('cabin:state', () => (leaked = true));
    visitor.on('cabin:signal', () => (leaked = true));
    visitor.on('cabin:media', () => (leaked = true));
    clients[2].on('cabin:media', () => (leaked = true));
    const received = [];
    b.on('cabin:signal', (v) => received.push(v));
    const pkt = {
      to: b.id,
      fromKey: state.people[0].key,
      key: state.people[1].key,
      description: { type: 'offer', sdp: 'test' },
    };
    visitor.emit('cabin:signal', pkt);
    a.emit('cabin:signal', { ...pkt, to: visitor.id });
    a.emit('cabin:signal', { ...pkt, fromKey: 'stale' });
    a.emit('cabin:signal', pkt);
    const [msg] = await once(b, 'cabin:signal');
    assert.equal(msg.from, a.id);
    assert.equal(await a.timeout(3000).emitWithAck('cabin:share', true), true);
    assert.equal(await b.timeout(3000).emitWithAck('cabin:share', true), false);
    assert.equal(received.length, 1);
    a.emit('cabin:signal', { to: b.id, key: pkt.key, fromKey: pkt.fromKey, relay: true });
    assert.equal((await once(b, 'cabin:signal'))[0].relay, true);
    const samples = Buffer.alloc(2048);
    const events = [];
    b.on('cabin:media', (_id, _key, kind) => events.push(kind));
    a.emit('cabin:media', 'voice', pkt.fromKey, samples); // still muted
    a.emit('cabin:mic', true);
    await once(b, 'cabin:state');
    a.emit('cabin:media', 'voice', 'stale', samples);
    a.emit('cabin:media', 'voice', pkt.fromKey, samples);
    const [sender, , kind, bytes] = await once(b, 'cabin:media');
    assert.equal(sender, a.id);
    assert.equal(kind, 'voice');
    assert.deepEqual(bytes, samples);
    a.emit('cabin:media', 'slide', pkt.fromKey, Buffer.from([255, 216, 255, 217]));
    await once(b, 'cabin:media');
    assert.deepEqual(events, ['voice', 'slide']);
    assert.equal(leaked, false);
    const updated = once(b, 'cabin:state');
    a.disconnect();
    const [after] = await updated;
    assert.equal(after.presenter, null);
    assert.equal(after.people.length, 3);
    visitor.emit('cabin:join');
    const [next] = await once(visitor, 'cabin:state');
    assert.equal(next.people[3].chair, 0);
    assert.equal(await b.timeout(3000).emitWithAck('cabin:share', true), true);
    visitor.emit('cabin:leave');
    const [back] = await once(visitor, 'player:position');
    assert.ok(!back.isSitting && !layout.inside(back.x / 16, back.y / 16));
  },
);
