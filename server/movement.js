const map = require('../public/assets/cafe-map.json');
const layer = name => map.layers.find(l => l.name === name);
const walls = layer('Collisions').data;
const seats = new Map(layer('Objects').objects.filter(o => ['desk', 'sofa'].includes(o.type))
  .map(o => [o.name, { kind: o.type, ...Object.fromEntries(o.properties.map(p => [p.name, p.value])) }]));

function tracker() {
  let credit = 24;
  let last = Date.now();
  return (player, input) => {
    const { x, y, facing, activeDeskName, sitMode } = input;
    if (![x,y].every(Number.isFinite) || x < 0 || y < 0 ||
        x >= map.width * 16 || y >= map.height * 16 ||
        walls[Math.floor(y / 16) * map.width + Math.floor(x / 16)] ||
        !['up','down','left','right'].includes(facing)) return false;
    const seat = input.isSitting && seats.get(activeDeskName);
    if (input.isSitting && (!seat || seat.kind !== sitMode ||
        Math.hypot(x - seat.seatX, y - seat.seatY) > 4)) return false;
    const now = Date.now();
    credit = Math.min(48, credit + (now - last) * 0.125);
    last = now;
    const distance = Math.hypot(x - player.x, y - player.y);
    if (distance > credit + (seat ? 40 : 0)) return false;
    credit = Math.max(0, credit - distance);
    return true;
  };
}
module.exports = tracker;
