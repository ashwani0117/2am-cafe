const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const THREE = require('three');
const cafeRoute = require('../public/navigation');
const map = require('../public/assets/cafe-map.json');

const layer = name => map.layers.find(l => l.name === name);
const collisionGrid = Array.from({ length: map.height }, (_, z) =>
  layer('Collisions').data.slice(z * map.width, (z + 1) * map.width).map(Boolean));

// Run the actual frame loop with a synthetic clock and no graphics context.
const window = { VoxelAvatar3D: { animateAvatar() {} } };
const source = fs.readFileSync(require.resolve('../public/cafe3d.js'), 'utf8');
vm.runInNewContext(source.replace('return { mount };', 'return { mount, Cafe3DEngine };'),
  { window, THREE, cafeRoute, requestAnimationFrame() {} });

for (const fps of [30, 60, 120]) {
  for (const [x,z] of [[7.5,5.5], [11.5,8.5]]) {
    test('all 13 seats from ' + [x,z] + ' at ' + fps + ' Hz', () => {
      const engine = Object.assign(Object.create(window.Cafe3D.Cafe3DEngine.prototype), {
        collisionGrid, localPlayer: new THREE.Group(), keys: {}, overviewMode: true,
        koiList: [], lanternLights: [], ripples: [], friendBuddies: [], remotePlayers: [],
        clock: { getDelta: () => 1/fps }, targetRing: new THREE.Group(),
        updateCameraTransform() {}, renderer: { render() {} }, updateProjectedOverlays() {},
        showFloatingNote() {}
      });
      const seats = layer('Objects').objects.filter(o => ['desk','sofa'].includes(o.type));
      assert.equal(seats.length, 13);
      for (const seat of seats) {
        const props = Object.fromEntries(seat.properties.map(p => [p.name, p.value]));
        engine.localPlayer.position.set(x,0,z);
        engine.isSitting = false;
        engine.pendingSeat = { name: seat.name, kind: seat.type,
          seatX: props.seatX / 16, seatZ: props.seatY / 16 };
        engine.setMoveTarget(props.seatX / 16, props.seatY / 16);
        for (let i = 0; i < fps * 30 && !engine.isSitting; i++) {
          engine.animate();
          const pos = engine.localPlayer.position;
          assert.ok(engine.isWalkable(pos.x, pos.z));
        }
        assert.ok(engine.isSitting, seat.name);
        assert.equal(engine.activeDeskName, seat.name);
      }
    });
  }
}
test('blocked and disconnected destinations have no route', () => {
  const grid = [[false,true,false]];
  for (const x of [1,2,3]) assert.deepEqual(cafeRoute(grid, { x:0, z:0 }, x, 0), []);
});
