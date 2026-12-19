// Only use this for subtrees which own their resources (avatars, decor, side rooms).
function releaseCafeMesh(root) {
  root.removeFromParent();
  const owned = new Set();
  root.traverse((node) => {
    if (node.geometry) owned.add(node.geometry);
    for (const material of [].concat(node.material || [])) {
      owned.add(material);
      if (material.map) owned.add(material.map);
    }
    if (node.isInstancedMesh) owned.add(node);
  });
  owned.forEach((item) => item.dispose());
}

// Reuse the café WebGL context and animation loop. These are seated spaces.
function cafeSpace(engine, roof, theme, people, decor) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-6, 6, 4, -4, 0.1, 120);
  const tint = { Indigo: 0x504887, Matcha: 0x397563, Sakura: 0xa75073 }[theme] || 0x504887;
  scene.background = new THREE.Color(0x15132e);
  const unit = new THREE.BoxGeometry();
  const materials = new Map();
  function box(x, y, z, w, h, d, color, glow = false) {
    const key = color + ':' + glow;
    if (!materials.has(key))
      materials.set(
        key,
        glow ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshLambertMaterial({ color }),
      );
    const mesh = new THREE.Mesh(unit, materials.get(key));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    scene.add(mesh);
  }
  scene.add(new THREE.HemisphereLight(0xffeede, 0xb697ca, 1.9));
  const lamp = new THREE.PointLight(0xffb866, 12, 9);
  lamp.position.set(-1, 3, 1);
  scene.add(lamp);
  const size = roof ? 10 : 7;
  box(0, -0.3, 0, size, 0.5, 6, 0x714631);
  box(0, -0.015, 0, size - 1, 0.045, 4.8, tint);
  box(0, 0.6, -2.9, size, 1.2, 0.2, 0x352640);
  if (!roof) {
    box(-3.5, 1.8, 0, 0.2, 3.6, 6, tint);
    box(0, 2.3, -3, size, 2.3, 0.2, tint);
    box(0, 2.3, -2.85, 6.3, 1.9, 0.1, 0x1e2142);
  }
  for (let i = 0; i < 16; i++) {
    const x = (i - 7.5) * (roof ? 0.8 : 0.38);
    const height = 0.4 + ((i * 7) % 11) * 0.09;
    const z = roof ? -5 : -2.75;
    box(x, 1 + height / 2, z, roof ? 0.76 : 0.36, height, 0.1, 0x383464, true);
    box(x, 1 + height * 0.8, z + 0.08, 0.11, 0.1, 0.1, 0xffd097, true);
    if (i % 3 === 0) box(x, 3.2 - Math.sin(i * 0.4) * 0.22, z + 0.1, 0.13, 0.13, 0.14, 0xffdd88, true);
  }
  for (const x of [-1, 1]) {
    box(x * (size / 2 - 0.5), 0.4, 2, 0.6, 0.8, 0.6, 0xac6040);
    box(x * (size / 2 - 0.5), 1, 2, 0.9, 0.8, 0.9, 0x4e9777);
  }
  const avatars = [];
  if (!roof) {
    box(0, 0.77, 0, 4, 0.14, 1.25, 0xb47a50);
    for (const x of [-1.8, 1.8]) box(x, 0.4, 0, 0.15, 0.8, 1, 0x58372e);
    box(-1.5, 1.14, 0, 0.36, 0.55, 0.36, 0xffd78a, true);
    box(0.1, 1.35, 0, 1.28, 0.88, 0.15, 0x241f39);
    box(0.1, 1.35, -0.09, 1.16, 0.76, 0.04, 0x96dcf5, true);
    decor.forEach((item, i) => {
      if (!item) return;
      const model = engine.createDecorMesh3D(item);
      if (model) {
        model.position.set(i - 1, 0.85, 0.32);
        scene.add(model);
      }
    });
  }
  people.forEach((person, i) => {
    const x = roof ? ((i % 4) - 1.5) * 1.85 : 0,
      z = roof ? Math.floor(i / 4) * 2.4 - 1.3 : -1;
    box(x, 0.25, z, 1, 0.5, 1, 0xb05452);
    const mesh = VoxelAvatar3D.createAvatarMesh(person.avatar);
    mesh.position.set(x, 0.48, z);
    scene.add(mesh);
    avatars.push(mesh);
  });
  camera.position.set(3, 5, 10);
  camera.lookAt(0, 1, 0);
  return {
    render(dt, time) {
      const aspect = engine.container.clientWidth / engine.container.clientHeight;
      const half = Math.max(3.8, (size * 0.65) / aspect);
      camera.left = -half * aspect;
      camera.right = half * aspect;
      camera.top = half;
      camera.bottom = -half;
      camera.updateProjectionMatrix();
      avatars.forEach((mesh) =>
        VoxelAvatar3D.animateAvatar(
          mesh,
          roof ? 'sit-sofa' : 'sit-desk',
          engine.reducedMotion ? 0 : time,
          dt,
          engine.reducedMotion,
        ),
      );
      engine.renderer.render(scene, camera);
    },
    dispose() {
      releaseCafeMesh(scene);
    },
  };
}
