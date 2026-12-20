// Send one shared frame of changed positions to modern clients in busy rooms.
// Legacy tabs still receive the original player:moved payload.
module.exports = function presence(io, players) {
  const pending = new Set();
  let timer;

  function flush() {
    timer = null;
    const frame = [];
    let movingOnly = true;
    for (const id of pending) {
      const p = players.get(id);
      if (!p || p.activeDeskName === 'Meeting cabin') continue;
      frame.push([id, p.x, p.y, p.facing, p.isMoving, p.isSitting, p.sitMode, p.activeDeskName]);
      if (!p.isMoving) movingOnly = false;
    }
    pending.clear();
    if (!frame.length) return;
    const recipients = io.to('frames');
    // Congested devices can skip intermediate steps. Always deliver stops and seats.
    (movingOnly ? recipients.volatile : recipients).emit('players:moved', frame);
  }

  function move(socket, player) {
    const busy = players.size >= 12;
    if (busy) {
      pending.add(player.id);
      timer ||= setTimeout(flush, 80);
      if (!io.sockets.adapter.rooms.has('individual')) return;
    } else {
      pending.delete(player.id);
    }
    const { id, x, y, facing, isMoving, isSitting, sitMode, activeDeskName } = player;
    const others = busy ? socket.to('individual') : socket.broadcast;
    others.emit('player:moved', { id, x, y, facing, isMoving, isSitting, sitMode, activeDeskName });
  }

  return move;
};
