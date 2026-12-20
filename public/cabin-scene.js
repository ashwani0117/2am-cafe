// The booth sits in the western aisle. Layer 1 gives the meeting camera a
// cutaway view through the front wall without creating a second renderer.
function buildCabin(engine) {
  const root = new THREE.Group();
  const focus = new THREE.Vector3(cafeLayout.cx, 1.13, cafeLayout.cz);
  root.position.set(focus.x, 0, focus.z);
  const batches = [[], []];
  function box(x, y, z, w, h, d, color, light = false) {
    batches[+light].push([
      new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z),
      new THREE.Color(color),
    ]);
  }
  const walnut = 0x653929,
    cedar = 0xac633e,
    gold = 0xffce86,
    pine = 0x2c756c;
  box(0, 0.015, 0, 5, 0.14, 4, walnut);
  for (let i = 0; i < 12; i++)
    box(0, 0.095, (i - 5.5) / 3, 4.98, 0.04, 0.326, i % 2 ? 0xb0704a : 0x965333);
  box(0, 0.123, 0, 4.24, 0.035, 3.38, 0xb87852);
  box(0, 0.15, 0, 4.14, 0.028, 3.28, 0x323158);
  box(0, 1.54, -1.92, 5, 3, 0.16, 0x342244);
  box(0, 3.07, -1.91, 5.06, 0.18, 0.25, walnut);
  box(0, 2.95, -1.79, 4.9, 0.035, 0.06, gold, true);
  // Moon and a copper waveform on the midnight acoustic panel.
  box(0, 2.05, -1.79, 2.88, 1.49, 0.09, cedar);
  box(0, 2.05, -1.72, 2.76, 1.37, 0.08, 0x211d46);
  for (let i = -10; i <= 10; i++) {
    const h = [0.08, 0.2, 0.4, 0.62, 0.32, 0.1, 0.28, 0.18, 0.39, 0.13, 0.07][Math.abs(i)];
    box(i * 0.116, 1.82, -1.65, 0.059, h, 0.04, Math.abs(i) < 6 ? 0xffac77 : 0xa389eb, true);
  }
  for (let i = -2; i <= 2; i++) {
    const w = [4, 3, 2][Math.abs(i)];
    box(
      -0.035 * w + 0.055 * Math.abs(i),
      2.47 + i * 0.069,
      -1.65,
      0.07 * (i === 0 ? 1 : 2),
      0.072,
      0.04,
      gold,
      true,
    );
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++)
      box(side * (1.54 + i * 0.15), 1.48, -1.79, 0.095, 2.86, 0.14, i % 2 ? cedar : walnut);
    box(side * 2.41, 0.53, 0, 0.18, 1.04, 4, walnut);
    box(side * 2.41, 1.08, 0, 0.21, 0.1, 4, cedar);
    box(side * 2.41, 1.57, -1.87, 0.2, 3.1, 0.22, cedar);
    box(side * 2.41, 1.58, 1.84, 0.18, 3.12, 0.2, walnut);
    box(side * 2.41, 3.08, 0, 0.21, 0.18, 4, cedar);
    box(side * 1.92, 2.55, -1.32, 0.035, 1, 0.04, walnut);
    box(side * 1.92, 2.22, -1.32, 0.37, 0.42, 0.37, gold, true);
    for (const y of [2, 2.45]) box(side * 1.92, y, -1.32, 0.45, 0.07, 0.45, cedar);
    box(side * 2, 0.36, -1.3, 0.39, 0.5, 0.39, 0xd67254);
    for (let k = -1; k <= 1; k++)
      box(side * 2 + k * 0.14, 0.78, -1.3, 0.15, k ? 0.52 : 0.95, 0.26, k ? 0x377559 : 0x74bb78);
    box(side * 1.35, 0.46, 0, 0.12, 0.77, 0.85, walnut);
    box(side * 1.1, 0.918, 0.05, 0.3, 0.02, 0.36, 0xe7bf92);
    box(side * 1.1, 0.934, 0.05, 0.26, 0.02, 0.32, 0xffe3c8);
    box(side * 0.64, 1, 0, 0.17, 0.2, 0.17, side === 1 ? 0xeb8370 : 0x80c6b8);
    box(side * 0.64, 1.106, 0, 0.13, 0.016, 0.13, 0x391f26);
  }
  box(0, 0.83, 0, 3.25, 0.14, 1.09, cedar);
  box(0, 0.71, 0, 3.05, 0.12, 0.94, walnut);
  box(0, 0.954, 0, 0.44, 0.1, 0.28, 0x282440);
  box(0, 1.015, 0, 0.25, 0.03, 0.06, 0x76dfc1, true);
  for (const seat of cafeLayout.chairs) {
    const x = seat.x - focus.x,
      z = seat.z - focus.z;
    box(x, 0.31, z, 0.59, 0.32, 0.57, walnut);
    box(x, 0.48, z, 0.84, 0.21, 0.72, pine);
    box(x, 0.78, z * 1.35, 0.84, 0.65, 0.14, pine);
    box(x, 1.12, z * 1.35, 0.84, 0.05, 0.14, 0x5aab92);
  }
  batches.forEach((batch, i) => {
    const mat = i ? new THREE.MeshBasicMaterial() : new THREE.MeshLambertMaterial();
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), mat, batch.length);
    batch.forEach(([matrix, color], index) => {
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, color);
    });
    mesh.layers.enable(1);
    root.add(mesh);
  });
  const lamp = new THREE.PointLight(0xffb76b, 5, 6);
  lamp.layers.set(1);
  lamp.position.set(0, 3, 1);
  root.add(lamp);
  for (const light of [engine.dirLight, engine.ambientLight, engine.hemiLight]) light.layers.enable(1);
  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(5, 2.9, 4),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hit.position.y = 1.47;
  hit.userData = { kind: 'cabin', label: 'Meeting cabin · Voice & screen sharing' };
  root.add(hit);
  engine.clickables.push(hit);
  engine.scene.add(root);
  const label = engine.createWorldLabel('Meeting cabin', 'cabin-label');
  return { label, focus, anchor: new THREE.Vector3(focus.x, 3.32, focus.z - 0.5) };
}
