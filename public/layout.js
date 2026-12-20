// Shared world geometry in tile units. Network coordinates use 16 pixels per tile.
const cafeLayout = (() => {
  // Keep a full tile clear of Window Desk #3 and the veranda rail.
  const cabin = { left: 7, right: 12, back: 19, front: 23 };
  const cx = (cabin.left + cabin.right) / 2;
  const cz = (cabin.back + cabin.front) / 2;
  const inside = (x, z) =>
    x >= cabin.left && x < cabin.right && z >= cabin.back && z < cabin.front;
  const chairs = [-1, 1].flatMap(dz => [-1, 1].map(dx => ({ x: cx + dx, z: cz + dz })));

  // Keep shoulders clear and leave room for the chord between network updates
  // when rounding a corner. Tile centres (including desk approaches) stay open.
  const gap = 0.375;
  function slideAxis(start, end, across, low, high, sideA, sideB) {
    if (across <= sideA - gap || across >= sideB + gap) return end;
    // An older client may already be within the margin. Always allow retreat.
    if (start < low && end > start) return Math.max(start, Math.min(end, low - gap));
    if (start >= high && end < start) return Math.min(start, Math.max(end, high + gap));
    return end;
  }
  const slideX = (x, next, z) =>
    slideAxis(x, next, z, cabin.left, cabin.right, cabin.back, cabin.front);
  const slideZ = (z, next, x) =>
    slideAxis(z, next, x, cabin.back, cabin.front, cabin.left, cabin.right);
  // Minimum distance from a stationary player to a motion segment, including its ends.
  function blocked(ax, az, bx, bz, x, z, diameter = 1) {
    const dx = bx - ax,
      dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return (ax + t * dx - x) ** 2 + (az + t * dz - z) ** 2 < diameter * diameter - 1e-8;
  }
  return { cx, cz, inside, slideX, slideZ, chairs, blocked, cushion: 9 / 16 };
})();
if (typeof module !== 'undefined') module.exports = cafeLayout;
