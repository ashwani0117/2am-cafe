// One public four-person cabin per café. Only current members exchange WebRTC
// signaling. When a pair cannot connect, relay bounded voice and slide packets
// only between those two seats. No media is saved or added to the chat log.
const { randomUUID } = require('node:crypto');
const { chairs } = require('../public/layout');
const { budget } = require('./access');
const { spawn } = require('./movement');

module.exports = function cabin(io, players, publicPlayer) {
  const members = new Map();
  let presenter = null;

  function publish() {
    const people = Array.from(members, ([id, m]) => ({
      id,
      key: m.key,
      name: players.get(id).name,
      mic: m.mic,
      chair: m.chair,
    }));
    for (const { socket } of members.values()) socket.emit('cabin:state', { people, presenter });
    io.emit('cabin:count', members.size);
  }

  function relocate(socket, player, pos, seated) {
    Object.assign(player, pos, {
      facing: seated && pos.y === 320 ? 'down' : 'up',
      isSitting: seated,
      isMoving: false,
      sitMode: 'desk',
      activeDeskName: seated ? 'Meeting cabin' : null,
    });
    const state = publicPlayer(player);
    socket.emit('player:position', state);
    socket.broadcast.emit('player:moved', { ...state, warp: true });
  }

  function attach(socket) {
    const id = socket.id;
    const frames = budget(3, 1000);
    const voice = budget(22, 1000);
    socket.emit('cabin:count', members.size);
    socket.on('cabin:join', () => {
      const player = players.get(id);
      if (!player || members.has(id)) return;
      const chair = chairs.findIndex((_, i) => !Array.from(members.values()).some((m) => m.chair === i));
      if (chair < 0) return socket.emit('cabin:full');
      const { x, z } = chairs[chair];
      members.set(id, {
        socket,
        relay: new Set(),
        key: randomUUID(),
        chair,
        mic: false,
        origin: { x: player.x, y: player.y },
      });
      relocate(socket, player, { x: 16 * x, y: 16 * z }, true);
      publish();
    });

    function leave(disconnected) {
      const member = members.get(id);
      if (!member) return;
      members.delete(id);
      for (const guest of members.values()) guest.relay.delete(id);
      if (presenter === id) presenter = null;
      if (!disconnected) {
        const player = players.get(id);
        const pos = spawn(players, player, member.origin.x, member.origin.y);
        if (pos) relocate(socket, player, pos, false);
        else socket.disconnect(true);
      }
      publish();
    }
    socket.on('cabin:leave', () => leave(false));
    socket.on('disconnecting', () => leave(true));

    socket.on('cabin:mic', (on) => {
      const m = members.get(id);
      if (!m || typeof on !== 'boolean' || m.mic === on) return;
      m.mic = on;
      publish();
    });
    socket.on('cabin:share', (on, ack) => {
      if (!members.has(id) || typeof on !== 'boolean') return;
      const ok = !presenter || presenter === id;
      if (ok) {
        presenter = on ? id : null;
        publish();
      }
      if (typeof ack === 'function') ack(ok);
    });
    socket.on('cabin:media', (kind, key, bytes) => {
      const member = members.get(id);
      if (!member || key !== member.key || !Buffer.isBuffer(bytes)) return;
      if (kind === 'voice') {
        if (!member.mic || bytes.length !== 2048 || !voice('mic')) return;
      } else if (kind === 'slide') {
        if (
          presenter !== id ||
          bytes.length > 45000 ||
          bytes[0] !== 255 ||
          bytes[1] !== 216 ||
          !frames('screen')
        )
          return;
      } else return;
      for (const to of member.relay) {
        const guest = members.get(to);
        if (guest && guest.socket.conn.writeBuffer.length < 8)
          guest.socket.emit('cabin:media', id, key, kind, bytes);
      }
    });
    socket.on('cabin:signal', (pkt) => {
      const source = members.get(id),
        target = members.get(pkt?.to);
      if (
        !source ||
        !target ||
        source === target ||
        target.key !== pkt.key ||
        source.key !== pkt.fromKey
      )
        return;
      const message = { from: id, key: source.key, toKey: target.key };
      const { description, ice } = pkt;
      if (pkt.relay === true) {
        source.relay.add(target.socket.id);
        target.relay.add(id);
        message.relay = true;
      } else if (
        description &&
        ['offer', 'answer'].includes(description.type) &&
        typeof description.sdp === 'string' &&
        description.sdp.length <= 14000
      ) {
        message.description = { type: description.type, sdp: description.sdp };
      } else if (
        ice &&
        typeof ice.candidate === 'string' &&
        ice.candidate.length <= 1500 &&
        typeof ice.sdpMid === 'string' &&
        ice.sdpMid.length <= 32
      ) {
        message.ice = { candidate: ice.candidate, sdpMid: ice.sdpMid };
      } else return;
      target.socket.emit('cabin:signal', message);
    });
  }
  return { attach, has: (id) => members.has(id), publish };
};
