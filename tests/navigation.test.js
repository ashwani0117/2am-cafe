const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const THREE = require('three');
const cafeRoute = require('../public/navigation');
const cafeLayout = require('../public/layout');
const map = require('../public/assets/cafe-map.json');

const layer = name => map.layers.find(l => l.name === name);
const collisionGrid = Array.from({ length: map.height }, (_, z) =>
  layer('Collisions').data.slice(z * map.width, (z + 1) * map.width).map((v,x) => !!v || cafeLayout.inside(x,z)));

// Run the actual frame loop with a synthetic clock and no graphics context.
const window = { VoxelAvatar3D: { animateAvatar() {} } };
const source = fs.readFileSync(require.resolve('../public/cafe3d.js'), 'utf8');
vm.runInNewContext(source.replace('return { mount };', 'return { mount, Cafe3DEngine };'),
  { window, THREE, cafeLayout, cafeRoute, requestAnimationFrame() {} });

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
          const before = engine.localPlayer.position.clone();
          engine.animate();
          const pos = engine.localPlayer.position;
          assert.ok(before.distanceTo(pos) <= Math.max(6.2/fps, 0.34), "cannot snap from an intermediate waypoint");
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

test('two cushions per sofa, no third occupant or desk sharing, release on departure', () => {
  const engine = Object.assign(Object.create(window.Cafe3D.Cafe3DEngine.prototype), {
    remotePlayers: new Map(), setMoveTarget() {}, isSitting: false
  });
  const sofa = {kind:'sofa',seatX:13.5,seatZ:6.5};
  const occupy = (id, x, z) => engine.remotePlayers.set(id, {
    mesh:{position:{x,z}}, targetX:x, targetZ:z
  });
  engine.chooseSeat(sofa,13);
  const left = engine.pendingSeat;
  assert.ok(left.seatX < 13.5);
  occupy(1,left.seatX,6.56);
  engine.chooseSeat(sofa,13);
  const right = engine.pendingSeat;
  assert.ok(right.seatX-left.seatX >= 1);
  occupy(2,right.seatX,6.56);
  engine.pendingSeat=null;
  engine.chooseSeat(sofa,14);
  assert.equal(engine.pendingSeat,null);
  engine.remotePlayers.delete(1);
  engine.chooseSeat(sofa,14);
  assert.equal(engine.pendingSeat.seatX,left.seatX);
  occupy(3,10.5,13.5);
  engine.pendingSeat=null;
  engine.chooseSeat({kind:'desk',seatX:10.5,seatZ:13.5});
  assert.equal(engine.pendingSeat,null);
});

test('approach either sofa cushion past a guest without crossing their footprint', () => {
  const sofa = {kind:'sofa', name:'Waiting Sofa', seatX:13.5, seatZ:6.5};
  for (const [start, guest, cushion] of [
    [[11.5,8.5], [11.5,7.5], 12.9375],
    [[11.5,7.5], [11.5,8.5], 12.9375],
    [[11.5,8.5], [12.9375,6.5625], 14.0625],
    [[11.5,7.5], [12.9375,6.5625], 14.0625]
  ]) {
    const other = new THREE.Group();
    other.position.set(guest[0],0,guest[1]);
    const engine = Object.assign(Object.create(window.Cafe3D.Cafe3DEngine.prototype), {
      collisionGrid, localPlayer:new THREE.Group(), keys:{}, overviewMode:true,
      koiList:[], lanternLights:[], ripples:[], friendBuddies:[],
      remotePlayers:new Map([[1,{mesh:other,targetX:guest[0],targetZ:guest[1]}]]),
      clock:{getDelta:()=>1/30},targetRing:new THREE.Group(),
      updateCameraTransform(){},renderer:{render(){}},updateProjectedOverlays(){},showFloatingNote(){}
    });
    const pos=engine.localPlayer.position;
    pos.set(start[0],0,start[1]);
    engine.chooseSeat(sofa,13);
    for(let i=0;i<120 && !engine.isSitting;i++){
      engine.animate();
      assert.ok(pos.distanceTo(other.position)>=1);
    }
    assert.ok(engine.isSitting);
    assert.equal(pos.x,cushion);
  }
});
