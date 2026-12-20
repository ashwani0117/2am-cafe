const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const THREE = require('three');

function load(file, globals) {
  const source = fs.readFileSync(require.resolve('../public/' + file), 'utf8');
  vm.runInNewContext(source, globals);
  return globals;
}

function gestures() {
  const dom = new EventTarget();
  dom.setPointerCapture = () => {};
  const camera = { keys: {}, zoomGoal: 12, pitchGoal: 0.55, camYaw: 0 };
  const { bindCafePointers } = load('controls.js', {
    window: new EventTarget(),
    document: { activeElement: null },
  });
  const taps = [];
  bindCafePointers(
    dom,
    camera,
    (e) => taps.push(e.pointerId),
    () => {},
  );
  function send(type, id, x, y = 30) {
    dom.dispatchEvent(
      Object.assign(new Event('pointer' + type), {
        pointerId: id,
        clientX: x,
        clientY: y,
        pointerType: 'touch',
        button: 0,
      }),
    );
  }
  return { camera, send, taps };
}

test('release activates a tap once, never an orbit or cancelled touch', () => {
  const { camera, send, taps } = gestures();
  send('down', 1, 10);
  assert.equal(taps.length, 0);
  send('up', 1, 13);
  send('down', 2, 30);
  send('move', 2, 80, 300);
  send('up', 2, 30);
  send('down', 3, 5);
  send('cancel', 3, 5);
  send('up', 3, 5);
  assert.deepEqual(taps, [1]);
  assert.ok(camera.camYaw < 0);
  assert.equal(camera.pitchGoal, 1.38);
});

test('pinching suppresses both taps and limits zoom', () => {
  const { camera, send, taps } = gestures();
  send('down', 1, 50);
  send('down', 2, 100);
  send('move', 2, 300);
  assert.equal(camera.zoomGoal, 5.5);
  send('up', 2, 300);
  send('up', 1, 50);
  assert.deepEqual(taps, []);
});

test('seating interpolates consistently across refresh rates and snaps in reduced motion', () => {
  const { window } = load('voxel-avatar.js', { THREE, window: {} });
  function sample(fps, reduced) {
    const rig = {};
    for (const name of ['bodyRoot', 'leftLeg', 'rightLeg', 'leftArm', 'rightArm', 'head']) {
      rig[name] = new THREE.Group();
    }
    for (let i = 0; i < fps / 10; i++) {
      window.VoxelAvatar3D.animateAvatar({ userData: { rig } }, 'sit-desk', 0, 1 / fps, reduced);
    }
    return rig.bodyRoot.position.y;
  }
  const y = sample(30, false);
  assert.ok(y < 0 && y > -0.32);
  assert.ok(Math.abs(y - sample(120, false)) < 1e-6);
  assert.equal(sample(60, true), -0.32);
});

test('weather toggles reuse geometry, keep rain outside and cap nearby lights', () => {
  const { buildAtmosphere } = load('atmosphere.js', { THREE });
  const scene = new THREE.Scene();
  const deskLights = Array.from({ length: 10 }, (_, i) => {
    const light = new THREE.PointLight();
    light.position.x = i;
    return light;
  });
  const camTarget = new THREE.Vector3();
  const weather = buildAtmosphere({
    scene, deskLights, lanternLights: [], camTarget, pondRect: { x: 34, z: 10, w: 13, h: 17 }
  }, () => new THREE.Texture());
  const rain = scene.children.find(child => child.isLineSegments);
  const initial = scene.children.length;
  const night = scene.background;
  weather.update(.016, true);
  const positions = rain.geometry.attributes.position;
  for (let i = 0; i < positions.count; i += 2) {
    assert.ok(positions.getX(i) >= 31 || Math.abs(positions.getZ(i) - 2.77) < .001);
  }
  assert.equal(deskLights.filter(light => light.visible).length, 6);
  assert.equal(deskLights[9].visible, false);
  camTarget.x = 9;
  weather.lighting(false);
  assert.notEqual(scene.background, night);
  weather.update(.016, false);
  assert.equal(deskLights[9].visible, true);
  assert.equal(rain.visible, false);
  weather.lighting(true);
  assert.equal(scene.background, night);
  assert.equal(scene.children.length, initial);
});

test('joystick filters drift, clamps diagonal travel and releases its steering finger', () => {
  const pad = new EventTarget();
  pad.setPointerCapture = () => {};
  pad.classList = { add() {}, remove() {} };
  pad.firstElementChild = { offsetWidth: 40, style: {} };
  pad.getBoundingClientRect = () => ({ width: 100, height: 100, left: 0, top: 0 });
  const window = new EventTarget();
  const document = new EventTarget();
  const player = {};
  load('controls.js', { window, document }).bindCafeJoystick(pad, player);
  function send(type, pointerId, clientX, clientY) {
    pad.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX, clientY, button: 0 }));
  }
  const speed = () => Math.hypot(player.stick.x, player.stick.z);
  send('pointerdown', 1, 53, 50);
  assert.equal(speed(), 0);
  send('pointermove', 1, 65, 50);
  assert.ok(speed() > 0 && speed() < 0.5);
  send('pointermove', 1, 160, -60);
  send('pointerdown', 2, 50, 50);
  send('pointerup', 2);
  assert.ok(Math.abs(speed() - 1) < 1e-8);
  assert.ok(player.stick.z < 0 && player.stick.x > 0);
  send('pointercancel', 1);
  assert.equal(speed(), 0);
  for (const event of ['blur', 'resize', 'pagehide']) {
    send('pointerdown', 1, 90, 50);
    assert.equal(speed(), 1);
    window.dispatchEvent(new Event(event));
    assert.equal(speed(), 0);
  }
});
