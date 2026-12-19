// One continuous pixel panorama for the north windows and the avatar stage.
function cafePanorama(ctx, w, h, night) {
  let seed = 2107;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, night ? '#15183f' : '#6098ca');
  sky.addColorStop(0.58, night ? '#6056a5' : '#ffc496');
  sky.addColorStop(1, night ? '#ef9486' : '#ffdbac');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff1bd';
  for (let i = 0; i < w / 3; i++) {
    const x = Math.floor(random() * w),
      y = Math.floor(random() * h * 0.6);
    if (night) ctx.fillRect(x, y, 1, 1);
  }
  for (let x = 42; x < w; x += 264) {
    for (let y = -7; y <= 7; y++) {
      const r = Math.round(Math.sqrt(52 - y * y));
      ctx.fillRect(x - r, 16 + y, 2 * r, 1);
    }
  }
  for (let row = 0; row < 3; row++) {
    const color = (night ? ['#47467e', '#2e305c', '#191c3c'] : ['#aa8295', '#776489', '#50496b'])[row];
    for (let x = 0; x < w; ) {
      const width = 6 + Math.floor(random() * 15);
      const top = Math.floor(h * (0.34 + 0.17 * row + random() * 0.28));
      ctx.fillStyle = color;
      ctx.fillRect(x, top, width, h - top);
      ctx.fillRect(x + 2, top - 3, 4, 4);
      if (random() < 0.3) ctx.fillRect(x + 3, top - 9, 1, 7);
      for (let i = x + 2; i < x + width - 1; i += 4) {
        for (let j = top + 3; j < h; j += 5) {
          if (random() < 0.56) continue;
          ctx.fillStyle = random() < 0.65 ? '#ffcf89' : '#919eea';
          ctx.fillRect(i, j, 2, 2);
        }
      }
      x += width;
    }
  }
}

function buildAtmosphere(engine, texture) {
  const { scene } = engine;
  const night = texture(696, 86, (c, w, h) => cafePanorama(c, w, h, true));
  const day = texture(696, 86, (c, w, h) => cafePanorama(c, w, h, false));
  function horizon(isNight) {
    return texture(512, 320, (c, w, h) => {
      const sky = c.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, isNight ? '#161533' : '#6485ab');
      sky.addColorStop(0.65, isNight ? '#373266' : '#f0ba9a');
      sky.addColorStop(1, isNight ? '#181432' : '#917896');
      c.fillStyle = sky;
      c.fillRect(0, 0, w, h);
      if (!isNight) return;
      for (let i = 0; i < 410; i++) {
        c.fillStyle = i % 5 ? '#acaffe77' : '#ffe1b2';
        c.fillRect((i * 71) % w, (i * i * 47 + i) % h, 1, 1);
      }
    });
  }
  const nightSky = horizon(true),
    daySky = horizon(false);
  scene.background = nightSky;
  const windows = new THREE.Mesh(
    new THREE.PlaneGeometry(29, 3.6),
    new THREE.MeshBasicMaterial({ map: night }),
  );
  windows.position.set(16.5, 2.1, 2.74);
  scene.add(windows);

  // Batch the timber mullions, trailing plants and amber festoon lights.
  const blocks = [];
  function block(x, y, z, w, h, d, color) {
    blocks.push({ x, y, z, w, h, d, color });
  }
  for (const y of [0.36, 3.19, 3.94]) block(16.5, y, 2.82, 29, 0.12, 0.2, 0x542e27);
  for (let x = 2; x <= 31; x++) {
    const post = (x - 2) % 4 === 0;
    block(x, 2.12, 2.83, post ? 0.16 : 0.055, 3.75, 0.18, 0x402435);
    if (!post) continue;
    block(x, 2.12, 2.94, 0.032, 3.75, 0.05, 0xad5c34);
    for (let n = 0; n < 13; n++) {
      block(
        x + Math.sin(n * 3) * 0.24,
        3.92 - n * 0.095,
        3.06,
        0.21,
        0.16,
        0.19,
        [0x395f58, 0x70975a, 0x315051][n % 3],
      );
    }
  }
  for (let i = 0; i < 290; i++) {
    const y = 3.86 - 0.6 * Math.abs(Math.sin((i * Math.PI) / 40));
    block(2 + i / 10, y, 3.12, 0.11, 0.045, 0.04, 0x271831);
    if (i % 5 === 0) block(2 + i / 10, y - 0.1, 3.12, 0.09, 0.15, 0.09, i % 10 ? 0xffba55 : 0xffeeac);
  }
  const trim = new THREE.InstancedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial(),
    blocks.length,
  );
  blocks.forEach(({ x, y, z, w, h, d, color }, i) => {
    trim.setMatrixAt(i, new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z));
    trim.setColorAt(i, new THREE.Color(color));
  });
  scene.add(trim);

  const glow = texture(64, 64, (c) => {
    const gradient = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, '#ffcf83');
    gradient.addColorStop(0.35, '#ff862b70');
    gradient.addColorStop(1, '#ff792000');
    c.fillStyle = gradient;
    c.fillRect(0, 0, 64, 64);
  });
  const lamps = [...engine.deskLights, ...engine.lanternLights.map((l) => l.light)];
  // Keep the light count constant to avoid recompiling shaders when walking.
  // Distant lamps retain their emissive geometry, pools and halos.
  const nearest = [...lamps];
  const budget = 6;
  const lastTarget = new THREE.Vector3(Infinity, 0, 0);
  function selectLights() {
    const target = engine.camTarget;
    if (lastTarget.distanceToSquared(target) < 0.25) return;
    lastTarget.copy(target);
    nearest.sort((a, b) => a.position.distanceToSquared(target) - b.position.distanceToSquared(target));
    nearest.forEach((light, i) => {
      light.visible = i < budget;
    });
  }

  const additive = { map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const halo = new THREE.SpriteMaterial({ ...additive, opacity: 0.52 });
  const pools = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(),
    new THREE.MeshBasicMaterial({ ...additive, opacity: 0.42 }),
    lamps.length,
  );
  lamps.forEach((light, i) => {
    const { x, y, z } = light.position;
    const sprite = new THREE.Sprite(halo);
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(2.3);
    scene.add(sprite);
    pools.setMatrixAt(
      i,
      new THREE.Matrix4()
        .makeRotationX(-Math.PI / 2)
        .scale(new THREE.Vector3(5, 5, 1))
        .setPosition(x, 0.065, z),
    );
  });
  scene.add(pools);

  // The window layer sits just inside the glass. Outdoor rain stays east of the veranda.
  const drops = new Float32Array(1250 * 6);
  for (let i = 0; i < drops.length; i += 6) {
    const glass = i < 3000;
    drops[i] = glass ? 2 + Math.random() * 29 : 31 + Math.random() * 20;
    drops[i + 1] = Math.random() * (glass ? 3.5 : 10);
    drops[i + 2] = glass ? 2.77 : Math.random() * 38;
  }
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(drops, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  const rain = new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({
      color: 0xb5d6ff,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
  );
  rain.frustumCulled = false;
  scene.add(rain);
  // Reuse a single ring mesh for all rain impacts on the koi pond.
  const pond = engine.pondRect;
  const rings = new THREE.InstancedMesh(
    new THREE.RingGeometry(0.9, 1, 16).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0xbdeaff,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
    36,
  );
  const matrix = new THREE.Matrix4();
  let time = 0;
  rings.frustumCulled = false;
  scene.add(rings);
  return {
    lighting(isNight) {
      windows.material.map = isNight ? night : day;
      scene.background = isNight ? nightSky : daySky;
      halo.opacity = isNight ? 0.52 : 0.1;
      pools.material.opacity = isNight ? 0.42 : 0.08;
    },
    update(dt, enabled) {
      selectLights();
      rings.visible = rain.visible = enabled;
      if (!enabled) return;
      time += dt;
      for (let i = 0; i < rings.count; i++) {
        const t = time * 1.15 + i * 0.773;
        const cycle = Math.floor(t);
        const radius = 0.26 * (t - cycle);
        const x = pond.x + 1 + (((i * 71 + cycle * 43) % 113) / 113) * (pond.w - 2);
        const z = pond.z + 1 + (((i * 59 + cycle * 61) % 127) / 127) * (pond.h - 2);
        rings.setMatrixAt(i, matrix.makeScale(radius, 1, radius).setPosition(x, -0.045, z));
      }
      rings.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < drops.length; i += 6) {
        const glass = i < 3000;
        const height = glass ? 3.5 : 10;
        const length = glass ? 0.1 : 0.32;
        drops[i + 1] = (drops[i + 1] + height - dt * (glass ? 2.2 : 9)) % height;
        drops[i + 3] = drops[i] - length * 0.16;
        drops[i + 4] = drops[i + 1] + length;
        drops[i + 5] = drops[i + 2];
      }
      positions.needsUpdate = true;
    },
  };
}
