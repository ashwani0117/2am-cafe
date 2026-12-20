const map = require('../public/assets/cafe-map.json');
const layout = require('../public/layout');
const layer = (name) => map.layers.find((l) => l.name === name);
const walls = layer('Collisions').data;
const seats = new Map(
  layer('Objects')
    .objects.filter((o) => ['desk', 'sofa'].includes(o.type))
    .map((o) => [
      o.name,
      { kind: o.type, ...Object.fromEntries(o.properties.map((p) => [p.name, p.value])) },
    ]),
);

function open(x, y) {
  return (
    x >= 0 &&
    y >= 0 &&
    x < map.width * 16 &&
    y < map.height * 16 &&
    !layout.inside(x / 16, y / 16) &&
    !walls[Math.floor(y / 16) * map.width + Math.floor(x / 16)]
  );
}

function occupied(players, player, x, y, fromX = x, fromY = y, diameter = 16) {
  for (const other of players.values()) {
    if (other !== player && layout.blocked(fromX, fromY, x, y, other.x, other.y, diameter)) return true;
  }
  return false;
}

// Disperse arrivals over the central floor. Returns from the cabin still
// prefer the nearest free tile to the original spot.
function spawn(players, player, x, y) {
  if (open(x, y) && !occupied(players, player, x, y)) return { x, y };
  // Space out new arrivals so the first row can still walk out when a class joins.
  if (!player || !players.has(player.id)) {
    for (let row = 0; row < 10; row++) {
      const py = 16 * (4 + 2 * row) + 8;
      for (let col = 0; col < 13; col++) {
        const px = 16 * (2 + 2 * col) + 8;
        if (!open(px, py)) continue;
        if (!occupied(players, player, px, py, px, py, 30)) return { x: px, y: py };
      }
    }
  }
  for (let radius = 1; radius <= Math.max(map.width, map.height); radius++) {
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue;
        const px = 16 * (Math.floor(x / 16) + dx) + 8,
          py = 16 * (Math.floor(y / 16) + dz) + 8;
        if (open(px, py) && !occupied(players, player, px, py)) return { x: px, y: py };
      }
    }
  }
}

function tracker(players) {
  let credit = 24;
  let last = Date.now();
  return (player, input) => {
    const { x, y, facing, activeDeskName, sitMode } = input;
    if (
      ![x, y].every(Number.isFinite) ||
      !open(x, y) ||
      !['up', 'down', 'left', 'right'].includes(facing)
    )
      return false;
    const seat = input.isSitting && seats.get(activeDeskName);
    if (input.isSitting) {
      if (!seat || seat.kind !== sitMode || Math.abs(y - seat.seatY) > 2) return false;
      const offset = Math.abs(x - seat.seatX);
      // Centre remains valid for earlier clients. The same spacing rule applies.
      if (offset !== 0 && !(seat.kind === 'sofa' && offset === layout.cushion * 16)) return false;
    }
    const now = Date.now();
    credit = Math.min(48, credit + (now - last) * 0.125);
    last = now;
    const distance = Math.hypot(x - player.x, y - player.y);
    if (distance > credit + (seat ? 6 : 0)) return false;
    if (occupied(players, player, x, y, player.x, player.y)) return false;
    // Prevent tunnelling through the cabin, including during a kick.
    for (let i = 1; i < distance; i++) {
      if (
        layout.inside(
          (player.x + ((x - player.x) * i) / distance) / 16,
          (player.y + ((y - player.y) * i) / distance) / 16,
        )
      )
        return false;
    }
    credit = Math.max(0, credit - distance);
    return true;
  };
}
module.exports = { tracker, spawn };
