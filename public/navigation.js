// Four-neighbor routes keep players away from blocked diagonal corners.
function cafeRoute(grid, start, x, z) {
  const width = grid[0].length;
  const index = (x, z) => Math.floor(z) * width + Math.floor(x);
  const open = (x, z) => grid[Math.floor(z)]?.[Math.floor(x)] === false;
  if (!open(start.x, start.z) || !open(x, z)) return [];
  const from = index(start.x, start.z);
  const end = index(x, z);
  const queue = [from];
  const parent = new Map([[from, null]]);
  for (const cell of queue) {
    if (cell === end) break;
    const col = cell % width;
    const row = Math.floor(cell / width);
    for (const [nx, nz] of [[col+1,row], [col-1,row], [col,row+1], [col,row-1]]) {
      const next = index(nx, nz);
      if (open(nx, nz) && !parent.has(next)) {
        parent.set(next, cell);
        queue.push(next);
      }
    }
  }
  if (!parent.has(end)) return [];
  const route = [{ x, z }];
  for (let cell = parent.get(end); cell !== null; cell = parent.get(cell)) {
    route.push({ x: cell % width + 0.5, z: Math.floor(cell / width) + 0.5 });
  }
  return route.reverse();
}
if (typeof module !== 'undefined') module.exports = cafeRoute;
