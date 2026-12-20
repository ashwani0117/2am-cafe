// Shared world geometry in tile units. Network coordinates use 16 pixels per tile.
const cafeLayout = (() => {
  const inside = (x, z) => x >= 5 && x < 10 && z >= 19 && z < 23;
  const chairs = [
    { x: 6.5, z: 20 },
    { x: 8.5, z: 20 },
    { x: 6.5, z: 22 },
    { x: 8.5, z: 22 },
  ];
  // Minimum distance from a stationary player to a motion segment, including its ends.
  function blocked(ax, az, bx, bz, x, z, diameter = 1) {
    const dx = bx - ax,
      dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return (ax + t * dx - x) ** 2 + (az + t * dz - z) ** 2 < diameter * diameter - 1e-8;
  }
  return { inside, chairs, blocked, cushion: 9 / 16 };
})();
if (typeof module !== 'undefined') module.exports = cafeLayout;
