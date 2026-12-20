/**
 * VoxelAvatar3D — Minecraft / Voxel-Style 3D Pixel-Art Avatars (Three.js)
 * -----------------------------------------------------------------------
 * Builds articulated 3D voxel characters for:
 *  - Gauri (long brown hair, black jacket, grey top, baggy jeans)
 *  - Divya (dark wavy hair, cream floral frock/dress)
 *  - Yuri (brown hair, glasses, striped blue shirt, shoulder strap, light jeans)
 *  - Michael (messy black hair, glasses, navy polo, backpack & phone)
 *  - JJ (curly brown hair, black tee, grey baggy pants, sneakers)
 *  - Plus any Custom Builder avatar & outfit vibe / accessory!
 */

window.VoxelAvatar3D = (function () {
  const PRESET_SPECS = {
    gauri: {
      hairStyle: 'long',
      hairColor: '#694030',
      hairDark: '#38211d',
      skin: '#e5cfbc',
      skinShade: '#cbbcb3',
      topOuter: '#18191c',
      topInner: '#cbbcb3',
      pants: '#5f7184',
      shoes: '#18191c',
      defaultAcc: 'none',
      frock: false,
      strap: false,
      backpack: false,
      muscular: false
    },
    avatar3: {
      // Divya — girl in floral frock
      hairStyle: 'long',
      hairColor: '#1f1717',
      hairDark: '#060504',
      skin: '#faba81',
      skinShade: '#e89f8c',
      topOuter: '#fdf0d4',
      topInner: '#e89f8c',
      pants: '#fdf0d4',
      shoes: '#1f1717',
      defaultAcc: 'lotus-pin',
      frock: true,
      floral: true,
      strap: false,
      backpack: false,
      muscular: false
    },
    avatar2: {
      // Yuri — smiling avatar with glasses, striped blue shirt, shoulder strap
      hairStyle: 'long',
      hairColor: '#47272a',
      hairDark: '#28121d',
      skin: '#dbaa9f',
      skinShade: '#d18e7e',
      topOuter: '#90bbdf',
      topInner: '#bcd3ea',
      pants: '#6999c6',
      shoes: '#293e55',
      defaultAcc: 'glasses',
      frock: false,
      stripedShirt: true,
      strap: true,
      backpack: false,
      muscular: false
    },
    avatar4: {
      // Michael — messy black hair, glasses, navy polo, backpack & phone
      hairStyle: 'short',
      hairColor: '#1e1715',
      hairDark: '#080403',
      skin: '#cba087',
      skinShade: '#7f675d',
      topOuter: '#23293c',
      topInner: '#ebe8e1',
      pants: '#1a120f',
      shoes: '#23293c',
      defaultAcc: 'glasses',
      frock: false,
      strap: false,
      backpack: true,
      phone: true,
      muscular: false
    },
    avatar5: {
      // JJ — curly brown hair, black tee, grey baggy pants
      hairStyle: 'short',
      hairColor: '#382e27',
      hairDark: '#221913',
      skin: '#e6bb98',
      skinShade: '#ad907f',
      topOuter: '#171717',
      topInner: '#252626',
      pants: '#7b7d7c',
      shoes: '#ffffff',
      defaultAcc: 'none',
      frock: false,
      strap: false,
      backpack: false,
      muscular: true
    }
  };

  const VIBE_TINTS = {
    original: null,
    indigo: '#4a55a2',
    lantern: '#e07a38',
    matcha: '#3b8c64',
    lotus: '#d96b93',
    crimson: '#b83b32'
  };

  function resolveColors(cfg) {
    const preset = cfg?.preset || 'gauri';
    const base = PRESET_SPECS[preset];

    let spec;
    if (base) {
      spec = { ...base };
    } else {
      const ab = window.AvatarBuilder;
      const hair = (ab?.HAIR_COLORS || []).find((c) => c.id === cfg?.hairColor) || { main: '#252736', dark: '#11121c' };
      const skin = (ab?.SKIN_TONES || []).find((c) => c.id === cfg?.skinTone) || { main: '#ddb692', shade: '#ad825e' };
      const top = (ab?.TOP_COLORS || []).find((c) => c.id === cfg?.topColor) || { outer: '#322b5c', inner: '#f4a261' };
      const pants = (ab?.PANTS_COLORS || []).find((c) => c.id === cfg?.pantsColor) || { main: '#697f96' };
      spec = {
        hairStyle: cfg?.hairStyle || 'short',
        hairColor: hair.main,
        hairDark: hair.dark,
        skin: skin.main,
        skinShade: skin.shade,
        topOuter: top.outer,
        topInner: top.inner,
        pants: pants.main,
        shoes: '#1a1a20',
        defaultAcc: 'none',
        frock: false,
        strap: false,
        backpack: false,
        muscular: false
      };
    }

    const vibeColor = VIBE_TINTS[cfg?.outfitVibe || 'original'];
    if (vibeColor) {
      spec.topOuter = vibeColor;
    }

    if (cfg?.accessory && cfg.accessory !== 'none') {
      spec.accessory = cfg.accessory;
    } else {
      spec.accessory = spec.defaultAcc || 'none';
    }

    return spec;
  }

  /**
   * Creates a crisp 8x8 pixel-art CanvasTexture for Minecraft/voxel faces.
   */
  function makeFaceTexture(drawFn) {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 8;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    drawFn(ctx);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function mat(color) {
    return new THREE.MeshLambertMaterial({ color });
  }

  function texMat(tex) {
    return new THREE.MeshLambertMaterial({ map: tex });
  }

  /**
   * Builds a complete articulated 3D Voxel Character (~1.75 units tall).
   */
  function createDistantAvatar(cfg) {
    const colors = resolveColors(cfg);
    const blocks = [
      [0, 1.54, 0, 0.55, 0.54, 0.5, colors.skin],
      [0, 1.81, 0, 0.59, 0.18, 0.56, colors.hairColor],
      [0, 1.52, -0.21, 0.58, colors.hairStyle === 'long' ? 0.85 : 0.4, 0.16, colors.hairDark],
      [0, 0.96, 0, 0.52, 0.65, 0.3, colors.topOuter]
    ];
    for (const side of [-1, 1]) {
      blocks.push(
        [side * 0.13, 0.32, 0, 0.22, 0.62, 0.24, colors.pants],
        [side * 0.36, 0.98, 0, 0.17, 0.56, 0.26, colors.topOuter],
        [side * 0.12, 1.53, 0.25, 0.06, 0.08, 0.03, '#251925']
      );
    }
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial(), blocks.length);
    blocks.forEach(([x, y, z, w, h, d, color], i) => {
      mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z));
      mesh.setColorAt(i, new THREE.Color(color));
    });
    return mesh;
  }

  function createAvatarMesh(cfg) {
    const spec = resolveColors(cfg);
    const root = new THREE.Group();

    // Soft ground shadow disc
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 16),
      new THREE.MeshBasicMaterial({ color: 0x080614, transparent: true, opacity: 0.45, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    root.add(shadow);

    const bodyRoot = new THREE.Group();
    root.add(bodyRoot);

    const legW = spec.muscular ? 0.24 : 0.22;
    const legH = 0.62;
    const torsoW = spec.muscular ? 0.56 : 0.5;
    const torsoH = 0.64;
    const torsoD = 0.28;
    const armW = spec.muscular ? 0.22 : 0.18;
    const armH = 0.6;

    // -------------------------------------------------------------------------
    // 1. LEGS (pivoting at hips y = 0.62)
    // -------------------------------------------------------------------------
    function buildLeg(offsetX) {
      const pivot = new THREE.Group();
      pivot.position.set(offsetX, legH, 0);

      const pant = new THREE.Mesh(
        new THREE.BoxGeometry(legW, legH - 0.12, 0.24),
        mat(spec.frock ? spec.skin : spec.pants)
      );
      pant.position.y = -(legH - 0.12) / 2;
      pant.castShadow = true;
      pivot.add(pant);

      const shoe = new THREE.Mesh(
        new THREE.BoxGeometry(legW + 0.02, 0.14, 0.28),
        mat(spec.shoes)
      );
      shoe.position.set(0, -legH + 0.07, 0.02);
      shoe.castShadow = true;
      pivot.add(shoe);

      bodyRoot.add(pivot);
      return pivot;
    }

    const leftLeg = buildLeg(-0.13);
    const rightLeg = buildLeg(0.13);

    // -------------------------------------------------------------------------
    // 2. TORSO (y = 0.62 .. 1.26)
    // -------------------------------------------------------------------------
    const torsoFrontTex = makeFaceTexture((ctx) => {
      ctx.fillStyle = spec.topOuter;
      ctx.fillRect(0, 0, 8, 8);
      if (spec.stripedShirt) {
        ctx.fillStyle = spec.topInner;
        for (let y = 1; y < 8; y += 2) ctx.fillRect(0, y, 8, 1);
      } else {
        ctx.fillStyle = spec.topInner;
        ctx.fillRect(2, 0, 4, 6);
      }
      if (spec.floral) {
        ctx.fillStyle = '#e89f8c';
        ctx.fillRect(1, 2, 2, 2);
        ctx.fillRect(5, 5, 2, 2);
        ctx.fillStyle = '#b0c7bb';
        ctx.fillRect(5, 2, 1, 1);
      }
      if (spec.strap) {
        ctx.fillStyle = '#151018';
        for (let i = 0; i < 8; i++) ctx.fillRect(i, i, 1, 1);
      }
    });

    const torsoSideMat = mat(spec.topOuter);
    const torsoMats = [
      torsoSideMat,
      torsoSideMat,
      torsoSideMat,
      torsoSideMat,
      texMat(torsoFrontTex), // +Z front
      torsoSideMat           // -Z back
    ];

    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(torsoW, torsoH, torsoD),
      torsoMats
    );
    torso.position.y = legH + torsoH / 2;
    torso.castShadow = true;
    bodyRoot.add(torso);

    // Divya's flared floral frock skirt
    if (spec.frock) {
      const skirtTex = makeFaceTexture((ctx) => {
        ctx.fillStyle = spec.topOuter;
        ctx.fillRect(0, 0, 8, 8);
        ctx.fillStyle = '#e89f8c';
        ctx.fillRect(1, 2, 2, 2);
        ctx.fillRect(5, 5, 2, 2);
        ctx.fillStyle = '#d96b59';
        ctx.fillRect(4, 1, 1, 1);
        ctx.fillRect(2, 6, 1, 1);
      });
      const skirtMat = texMat(skirtTex);
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(torsoW + 0.12, 0.44, torsoD + 0.1),
        skirtMat
      );
      skirt.position.set(0, legH - 0.14, 0);
      skirt.castShadow = true;
      bodyRoot.add(skirt);
    }

    // Michael's 3D backpack
    if (spec.backpack) {
      const pack = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.48, 0.18),
        mat('#13151d')
      );
      pack.position.set(0, legH + 0.34, -torsoD / 2 - 0.08);
      pack.castShadow = true;
      bodyRoot.add(pack);
    }

    // -------------------------------------------------------------------------
    // 3. ARMS (pivoting at shoulders y = 1.24)
    // -------------------------------------------------------------------------
    function buildArm(offsetX, holdPhone = false) {
      const pivot = new THREE.Group();
      pivot.position.set(offsetX, legH + torsoH - 0.04, 0);

      const sleeve = new THREE.Mesh(
        new THREE.BoxGeometry(armW, armH * 0.65, 0.2),
        mat(spec.muscular ? spec.skin : spec.topOuter)
      );
      sleeve.position.y = -(armH * 0.65) / 2;
      sleeve.castShadow = true;
      pivot.add(sleeve);

      if (spec.muscular) {
        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(armW + 0.02, 0.18, 0.22),
          mat(spec.topOuter)
        );
        cap.position.y = -0.09;
        pivot.add(cap);
      }

      const hand = new THREE.Mesh(
        new THREE.BoxGeometry(armW * 0.92, armH * 0.35, 0.18),
        mat(spec.skin)
      );
      hand.position.y = -armH * 0.82;
      hand.castShadow = true;
      pivot.add(hand);

      if (holdPhone) {
        const phone = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.15, 0.04),
          mat('#bcd3ea')
        );
        phone.position.set(0, -armH + 0.02, 0.12);
        pivot.add(phone);
      }

      bodyRoot.add(pivot);
      return pivot;
    }

    const armOffset = torsoW / 2 + armW / 2 + 0.01;
    const leftArm = buildArm(-armOffset, false);
    const rightArm = buildArm(armOffset, Boolean(spec.phone));

    // -------------------------------------------------------------------------
    // 4. HEAD, FACE & 3D HAIR (y = 1.26 .. 1.76)
    // -------------------------------------------------------------------------
    const faceTex = makeFaceTexture((ctx) => {
      ctx.fillStyle = spec.skin;
      ctx.fillRect(0, 0, 8, 8);
      // Bangs at top
      ctx.fillStyle = spec.hairColor;
      ctx.fillRect(0, 0, 8, 2);
      ctx.fillRect(0, 2, 1, 2);
      ctx.fillRect(7, 2, 1, 2);
      // Eyes
      ctx.fillStyle = '#18141c';
      ctx.fillRect(1, 4, 2, 2);
      ctx.fillRect(5, 4, 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(1, 4, 1, 1);
      ctx.fillRect(5, 4, 1, 1);
      // Cozy smile/blush
      ctx.fillStyle = '#e08b7b';
      ctx.fillRect(3, 6, 2, 1);
    });

    const hairSideMat = mat(spec.hairColor);
    const headMats = [
      hairSideMat,
      hairSideMat,
      mat(spec.hairDark),
      mat(spec.skinShade),
      texMat(faceTex), // +Z face
      mat(spec.hairDark)
    ];

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.48, 0.48),
      headMats
    );
    head.position.y = legH + torsoH + 0.24;
    head.castShadow = true;
    bodyRoot.add(head);

    // Extra 3D hair volume (long locks / bun / curly crown)
    if (spec.hairStyle === 'long' || spec.hairStyle === 'bob') {
      const len = spec.hairStyle === 'long' ? 0.66 : 0.36;
      const backHair = new THREE.Mesh(
        new THREE.BoxGeometry(0.54, len, 0.16),
        mat(spec.hairDark)
      );
      backHair.position.set(0, legH + torsoH + 0.22 - (len - 0.36) / 2, -0.22);
      backHair.castShadow = true;
      bodyRoot.add(backHair);
    } else if (spec.hairStyle === 'bun') {
      const bun = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.18, 0.22),
        mat(spec.hairColor)
      );
      bun.position.set(0, legH + torsoH + 0.56, -0.06);
      bodyRoot.add(bun);
    } else {
      const crown = new THREE.Mesh(
        new THREE.BoxGeometry(0.52, 0.12, 0.52),
        mat(spec.hairColor)
      );
      crown.position.set(0, legH + torsoH + 0.5, 0);
      bodyRoot.add(crown);
    }

    // 3D Accessories
    if (spec.accessory === 'glasses') {
      const frameMat = mat('#1c1826');
      const lensMat = new THREE.MeshBasicMaterial({ color: 0x7ad7f0, transparent: true, opacity: 0.45 });
      [-0.12, 0.12].forEach((gx) => {
        const rim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.04), frameMat);
        rim.position.set(gx, legH + torsoH + 0.24, 0.25);
        bodyRoot.add(rim);
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.05), lensMat);
        lens.position.set(gx, legH + torsoH + 0.24, 0.255);
        bodyRoot.add(lens);
      });
    } else if (spec.accessory === 'headphones') {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.12), mat('#f4a261'));
      band.position.set(0, legH + torsoH + 0.52, 0);
      bodyRoot.add(band);
      [-0.27, 0.27].forEach((hx) => {
        const cup = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.18), mat('#262147'));
        cup.position.set(hx, legH + torsoH + 0.25, 0);
        bodyRoot.add(cup);
      });
    } else if (spec.accessory === 'lotus-pin') {
      const pin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.06), mat('#f29cb8'));
      pin.position.set(0.22, legH + torsoH + 0.36, 0.22);
      bodyRoot.add(pin);
    }

    root.userData.rig = {
      bodyRoot,
      head,
      torso,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      legH,
      baseY: 0
    };

    return root;
  }

  /**
   * Animates a voxel character rig smoothly for walking, idle, desk typing, or sofa lounging.
   */
  function animateAvatar(avatarGroup, state, timeSec, dt = 1/60, reduced = false) {
    const rig = avatarGroup?.userData?.rig;
    if (!rig) return;
    const joints = rig.joints ||= [rig.leftLeg, rig.rightLeg, rig.leftArm, rig.rightArm, rig.head];
    const last = rig.lastPose ||= new Float32Array(joints.length);
    const y = rig.bodyRoot.position.y;
    for (let i=0; i<joints.length; i++) last[i] = joints[i].rotation.x;
    pose(avatarGroup, state, timeSec);
    const blend = reduced ? 1 : 1 - Math.exp(-18*dt);
    rig.bodyRoot.position.y = y + (rig.bodyRoot.position.y-y)*blend;
    for (let i=0; i<joints.length; i++) {
      const rotation = joints[i].rotation;
      rotation.x = last[i]+(rotation.x-last[i])*blend;
    }
  }

  function pose(avatarGroup, state, timeSec) {
    const rig = avatarGroup?.userData?.rig;
    if (!rig) return;

    const { bodyRoot, leftArm, rightArm, leftLeg, rightLeg, head } = rig;

    if (state === 'sit-desk') {
      // Lower onto study chair, bend knees forward, type at monitor!
      bodyRoot.position.y = -0.32;
      leftLeg.rotation.x = -Math.PI / 2.2;
      rightLeg.rotation.x = -Math.PI / 2.2;
      const typeWave = Math.sin(timeSec * 8) * 0.14;
      leftArm.rotation.x = -1.05 + typeWave;
      rightArm.rotation.x = -1.05 - typeWave;
      head.rotation.x = 0.08 + Math.sin(timeSec * 2) * 0.03;
      return;
    }

    if (state === 'sit-sofa') {
      // Relax on plush sofa cushions
      bodyRoot.position.y = -0.3;
      leftLeg.rotation.x = -Math.PI / 2.3;
      rightLeg.rotation.x = -Math.PI / 2.3;
      leftArm.rotation.x = -0.35;
      rightArm.rotation.x = -0.35;
      head.rotation.x = Math.sin(timeSec * 1.4) * 0.04;
      return;
    }

    if (state === 'walk') {
      const swing = Math.sin(timeSec * 10);
      bodyRoot.position.y = Math.abs(swing) * 0.06;
      leftLeg.rotation.x = swing * 0.65;
      rightLeg.rotation.x = -swing * 0.65;
      leftArm.rotation.x = -swing * 0.55;
      rightArm.rotation.x = swing * 0.55;
      head.rotation.x = 0;
      return;
    }

    // Idle gentle breathing
    bodyRoot.position.y = Math.sin(timeSec * 2.4) * 0.015;
    leftLeg.rotation.x = 0;
    rightLeg.rotation.x = 0;
    leftArm.rotation.x = Math.sin(timeSec * 1.8) * 0.04;
    rightArm.rotation.x = -Math.sin(timeSec * 1.8) * 0.04;
    head.rotation.x = 0;
  }

  return {
    createAvatarMesh,
    createDistantAvatar,
    animateAvatar
  };
})();
