/**
 * Cafe3D — Pure 3D Three.js Voxel Study Cafe Engine
 * -------------------------------------------------
 * Replaces the 2D Phaser renderer with a full WebGL 3D environment:
 *  - Builds the entire cafe, garden, koi pond, wooden dock, bookshelves,
 *    10 study desks, 3 plush waiting sofas, lanterns, and twilight trees
 *    from `assets/cafe-map.json` in crisp Minecraft/voxel style.
 *  - Renders Gauri, Divya (floral frock), Yuri (blue shirt & glasses),
 *    Michael (backpack & phone), JJ (black tee & grey pants), and custom
 *    friends as articulated 3D voxel avatars that walk, sit at desks (typing),
 *    lounge on sofas, chat with 3D-projected speech bubbles, and joke-kick!
 *  - Mouse controls: Left-click floor/desk/sofa/pond/cat/lantern,
 *    Right-drag (or Space+drag) to orbit 360°, Mouse wheel to zoom.
 */

window.Cafe3D = (function () {
  const TILE = 16;

  function makePixelTex(width, height, drawFn) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    drawFn(ctx, width, height);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  class Cafe3DEngine {
    constructor(containerEl, labelsOverlayEl) {
      this.container = containerEl;
      this.labelsOverlay = labelsOverlayEl;

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x191638);
      this.scene.fog = new THREE.FogExp2(0x191638, 0.016);

      const w = containerEl.clientWidth || window.innerWidth;
      const h = containerEl.clientHeight || window.innerHeight;
      this.camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 180);

      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      this.renderer.setSize(w, h);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      containerEl.innerHTML = '';
      containerEl.appendChild(this.renderer.domElement);

      // Orbit / Follow Camera State
      this.camYaw = 0.15;
      this.camPitch = this.pitchGoal = 0.55; // ~39 deg downward angle
      this.camDist = this.zoomGoal = 12;
      this.camTarget = new THREE.Vector3(12, 0.8, 10);
      this.overviewMode = false;
      this.boundsVisible = false;
      this.nightMode = true;
      this.raining = localStorage.getItem('cafe-rain') !== 'off';
      this.reducedMotion = localStorage.getItem('cafe-motion') === 'reduce' ||
        (!localStorage.getItem('cafe-motion') && matchMedia('(prefers-reduced-motion: reduce)').matches);

      // World state
      this.mapData = null;
      this.collisionGrid = [];
      this.desks = [];
      this.sofas = [];
      this.pondRect = null;
      this.counterRect = null;
      this.clickables = [];
      this.boundBoxesGroup = new THREE.Group();
      this.boundBoxesGroup.visible = false;
      this.scene.add(this.boundBoxesGroup);

      // Dynamic entities
      this.localPlayer = null;
      this.gauriNpc = null;
      this.remotePlayers = new Map();
      this.friendBuddies = new Map();
      this.deskDecorGroup = new THREE.Group();
      this.scene.add(this.deskDecorGroup);

      this.koiList = [];
      this.fireflies = [];
      this.lanternLights = [];
      this.deskLights = [];
      this.ripples = [];
      this.floatingLabels = [];
      this.speechBubbles = new Map();
      this.typingBubbles = new Map();
      this.deskNoteBadges = new Map();
      this.ownedDeskBadgeEl = null;
      this.ownedDeskPos = null;
      this.ownedDeskName = null;
      this.groupSeats = [];
      this.groupSessionActive = false;
      this.groupBadgeEl = null;
      this.groupBadgePos = null;
      this.bigScreenCanvas = null;
      this.bigScreenCtx = null;
      this.bigScreenTex = null;

      // Input state
      this.keys = {};
      this.moveTarget = null;
      this.pendingSeat = null;
      this.isSitting = false;
      window.CAFE_UI?.seated?.(false);
      this.sitMode = null;
      this.activeDeskName = null;
      this.facing = 'down';
      this.lastMoveEmit = 0;
      this.wasMoving = false;
      this.lastKickAt = 0;

      this.raycaster = new THREE.Raycaster();
      this.pointerNDC = new THREE.Vector2();
      this.clock = new THREE.Clock();

      this.initLights();
      this.initHoverCursor();
      this.bindEvents();
      this.loadWorld();
    }

    initLights() {
      this.ambientLight = new THREE.AmbientLight(0xffd1b0, 1.04);
      this.scene.add(this.ambientLight);

      this.hemiLight = new THREE.HemisphereLight(0x9caef8, 0x784536, 0.8);
      this.scene.add(this.hemiLight);

      this.dirLight = new THREE.DirectionalLight(0xc7d2fe, 0.75);
      this.dirLight.position.set(16, 28, 12);
      this.dirLight.castShadow = true;
      this.dirLight.shadow.mapSize.set(1024, 1024);
      this.dirLight.shadow.camera.near = 2;
      this.dirLight.shadow.camera.far = 75;
      this.dirLight.shadow.camera.left = -30;
      this.dirLight.shadow.camera.right = 30;
      this.dirLight.shadow.camera.top = 30;
      this.dirLight.shadow.camera.bottom = -30;
      this.scene.add(this.dirLight);
    }

    initHoverCursor() {
      const geo = new THREE.RingGeometry(0.32, 0.44, 4);
      geo.rotateZ(Math.PI / 4);
      geo.rotateX(-Math.PI / 2);
      this.hoverRing = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: 0x52b788, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
      );
      this.hoverRing.position.y = 0.04;
      this.hoverRing.visible = false;
      this.scene.add(this.hoverRing);

      const targetGeo = new THREE.RingGeometry(0.22, 0.34, 16);
      targetGeo.rotateX(-Math.PI / 2);
      this.targetRing = new THREE.Mesh(
        targetGeo,
        new THREE.MeshBasicMaterial({ color: 0xffb703, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
      );
      this.targetRing.position.y = 0.05;
      this.targetRing.visible = false;
      this.scene.add(this.targetRing);
    }

    async loadWorld() {
      try {
        const res = await fetch('/assets/cafe-map.json');
        this.mapData = await res.json();
        this.buildWorldFromTiled(this.mapData);
        this.onSkyReady?.();
        this.spawnLocalAndNpc();

        window.CAFE_SCENE = this;
        if (window.CAFE_STATE) {
          this.syncDeskVisuals(window.CAFE_STATE);
          this.syncDeskNotes(window.CAFE_STATE.notes || []);
          this.syncFriendBuddies(window.CAFE_STATE.friendAvatars || []);
          this.updateBigScreen(window.CAFE_STATE.bigScreen, window.CAFE_STATE.leaderboards);
        }
        if (window.CAFE_NET && window.CAFE_NET.onSceneReady) {
          window.CAFE_NET.onSceneReady(this);
        }
      } catch (err) {
        console.error('[Cafe3D] Failed to load cafe-map.json:', err);
      }

      this.animate();
    }

    buildWorldFromTiled(map) {
      const W = map.width;
      const H = map.height;

      const getLayer = (name) => (map.layers || []).find((l) => l.name === name);
      const groundData = getLayer('Ground')?.data || [];
      const pondDecorData = getLayer('PondDecor')?.data || [];
      const furnData = getLayer('Furniture')?.data || [];
      const collData = getLayer('Collisions')?.data || [];

      this.collisionGrid = [];
      for (let y = 0; y < H; y++) {
        const row = [];
        for (let x = 0; x < W; x++) {
          row.push(collData[y * W + x] > 0 || cafeLayout.inside(x, y));
        }
        this.collisionGrid.push(row);
      }

      // Pixel-art floor textures
      const oakTex = makePixelTex(16, 16, (ctx) => {
        const rows = ['#6b422e', '#5a3726', '#7c4f37', '#5a3726'];
        const his = ['#7c4f37', '#6b422e', '#8f5d42', '#6b422e'];
        rows.forEach((col, i) => {
          ctx.fillStyle = col;
          ctx.fillRect(0, i * 4, 16, 3);
          ctx.fillStyle = his[i];
          ctx.fillRect(0, i * 4, 16, 1);
          ctx.fillStyle = '#291710';
          ctx.fillRect(0, i * 4 + 3, 16, 1);
        });
        ctx.fillStyle = '#291710';
        ctx.fillRect(7, 0, 1, 3);
        ctx.fillRect(13, 4, 1, 3);
        ctx.fillRect(3, 8, 1, 3);
        ctx.fillRect(10, 12, 1, 3);
      });

      const stoneTex = makePixelTex(16, 16, (ctx) => {
        ctx.fillStyle = '#303846';
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = '#4b5769';
        ctx.fillRect(0, 0, 16, 1);
        ctx.fillRect(0, 0, 1, 16);
        ctx.fillStyle = '#202630';
        ctx.fillRect(0, 15, 16, 1);
        ctx.fillRect(15, 0, 1, 16);
        ctx.fillRect(7, 1, 1, 14);
        ctx.fillRect(1, 8, 14, 1);
        ctx.fillStyle = '#345c44';
        ctx.fillRect(11, 11, 3, 2);
      });

      const grassTex = makePixelTex(16, 16, (ctx) => {
        ctx.fillStyle = '#1d3833';
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = '#2d574b';
        ctx.fillRect(2, 3, 2, 2);
        ctx.fillRect(10, 11, 2, 2);
        ctx.fillRect(12, 4, 1, 2);
      });

      const dockTex = makePixelTex(16, 16, (ctx) => {
        ctx.fillStyle = '#99623d';
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = '#4d2d1b';
        ctx.fillRect(0, 0, 1, 16);
        ctx.fillRect(5, 0, 1, 16);
        ctx.fillRect(11, 0, 1, 16);
        ctx.fillRect(0, 15, 16, 1);
        ctx.fillStyle = '#b87c52';
        ctx.fillRect(1, 0, 1, 15);
        ctx.fillRect(6, 0, 1, 15);
      });

      const tatamiTex = makePixelTex(16, 16, (ctx) => {
        ctx.fillStyle = '#a89d6f';
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = '#948a60';
        for (let y = 0; y < 16; y += 2) ctx.fillRect(0, y, 16, 1);
        ctx.fillStyle = '#6e3127';
        ctx.fillRect(0, 0, 16, 1);
        ctx.fillRect(0, 15, 16, 1);
      });

      const rugTex = makePixelTex(16, 16, (ctx) => {
        ctx.fillStyle = '#2b234d';
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = '#3b3069';
        ctx.fillRect(1, 1, 14, 14);
        ctx.fillStyle = '#f4a261';
        ctx.fillRect(7, 7, 2, 2);
      });

      // Invisible raycast floor plane for click-to-walk & hover
      const floorPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(W, H),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      floorPlane.rotation.x = -Math.PI / 2;
      floorPlane.position.set(W / 2, 0.01, H / 2);
      floorPlane.userData = { kind: 'floor' };
      this.scene.add(floorPlane);
      this.clickables.push(floorPlane);

      // Build batched floor blocks by tile category
      const geoTile = new THREE.BoxGeometry(1, 0.2, 1);
      const tileGroups = {
        wood: { mat: new THREE.MeshLambertMaterial({ map: oakTex }), coords: [], y: -0.1 },
        stone: { mat: new THREE.MeshLambertMaterial({ map: stoneTex }), coords: [], y: -0.12 },
        grass: { mat: new THREE.MeshLambertMaterial({ map: grassTex }), coords: [], y: -0.12 },
        dock: { mat: new THREE.MeshLambertMaterial({ map: dockTex }), coords: [], y: 0.02 },
        tatami: { mat: new THREE.MeshLambertMaterial({ map: tatamiTex }), coords: [], y: -0.07 },
        rug: { mat: new THREE.MeshLambertMaterial({ map: rugTex }), coords: [], y: -0.06 },
        waterBed: { mat: new THREE.MeshLambertMaterial({ color: 0x0d323b }), coords: [], y: -0.45 }
      };

      for (let z = 0; z < H; z++) {
        for (let x = 0; x < W; x++) {
          const g = groundData[z * W + x];
          if (g === 5 || g === 6) tileGroups.wood.coords.push([x, z]);
          else if (g === 7) tileGroups.dock.coords.push([x, z]);
          else if (g === 8) tileGroups.tatami.coords.push([x, z]);
          else if (g === 33) tileGroups.rug.coords.push([x, z]);
          else if (g === 9 || g === 10 || g === 11) tileGroups.waterBed.coords.push([x, z]);
          else if (g === 4) tileGroups.grass.coords.push([x, z]);
          else if (g !== 1) tileGroups.stone.coords.push([x, z]);

          // Optional bounds wireframe box
          if (this.collisionGrid[z][x] && x > 0 && z > 0 && x < W - 1 && z < H - 1) {
            const box = new THREE.Mesh(
              new THREE.BoxGeometry(0.96, 0.35, 0.96),
              new THREE.MeshBasicMaterial({ color: 0xf4a261, wireframe: true, transparent: true, opacity: 0.55 })
            );
            box.position.set(x + 0.5, 0.2, z + 0.5);
            this.boundBoxesGroup.add(box);
          }
        }
      }

      Object.values(tileGroups).forEach((grp) => {
        if (!grp.coords.length) return;
        const im = new THREE.InstancedMesh(geoTile, grp.mat, grp.coords.length);
        im.receiveShadow = true;
        const dummy = new THREE.Object3D();
        grp.coords.forEach(([x, z], i) => {
          dummy.position.set(x + 0.5, grp.y, z + 0.5);
          dummy.updateMatrix();
          im.setMatrixAt(i, dummy.matrix);
        });
        this.scene.add(im);
      });

      // Parse Objects layer
      const objs = getLayer('Objects')?.objects || [];
      this.spawnPos = { x: 7.5, z: 5.5 };
      objs.forEach((o) => {
        if (o.type === 'spawn') {
          this.spawnPos = { x: o.x / TILE, z: o.y / TILE };
        } else if (o.type === 'pond') {
          this.pondRect = { x: o.x / TILE, z: o.y / TILE, w: o.width / TILE, h: o.height / TILE };
        } else if (o.type === 'counter') {
          this.counterRect = { x: o.x / TILE, z: o.y / TILE, w: o.width / TILE, h: o.height / TILE };
        } else if (o.type === 'desk') {
          const props = {};
          (o.properties || []).forEach((p) => (props[p.name] = p.value));
          this.desks.push({
            kind: 'desk',
            name: o.name,
            x: o.x / TILE,
            z: o.y / TILE,
            w: o.width / TILE,
            seatX: (props.seatX ?? o.x + 8) / TILE,
            seatZ: (props.seatY ?? o.y + 24) / TILE
          });
        } else if (o.type === 'sofa') {
          const props = {};
          (o.properties || []).forEach((p) => (props[p.name] = p.value));
          this.sofas.push({
            kind: 'sofa',
            name: o.name,
            x: o.x / TILE,
            z: o.y / TILE,
            w: o.width / TILE,
            seatX: (props.seatX ?? o.x + 24) / TILE,
            seatZ: (props.seatY ?? o.y + 8) / TILE
          });
        } else if (o.type === 'cat') {
          this.spawnDockCat3D(o.x / TILE, o.y / TILE);
        }
      });

      // Build 3D Water Pond + Rims + Lily Pads + Lotus Flowers + Koi Fish
      this.buildPond3D(pondDecorData, W, H);

      // Build 3D Walls, Shoji Screens, Starry Windows & Tall Bookshelves
      this.shelfBoxes = [];
      this.buildArchitecture3D(furnData, groundData, W, H);
      if (this.shelfBoxes.length) {
        const shelves = new THREE.InstancedMesh(
          new THREE.BoxGeometry(), new THREE.MeshLambertMaterial(), this.shelfBoxes.length
        );
        this.shelfBoxes.forEach(({matrix, color}, index) => {
          shelves.setMatrixAt(index, matrix);
          shelves.setColorAt(index, color);
        });
        shelves.castShadow = shelves.receiveShadow = true;
        this.scene.add(shelves);
      }
      this.shelfBoxes = null;

      // Build 3D Study Desks & Chairs, Plush Sofas, Counter, Lanterns, Plants, Trees
      this.buildFurniture3D(furnData, W, H);
      this.buildSeatLights();

      // Big glowing 3D Screen mounted above Gauri / cafe counter
      this.buildOwnerBigScreen3D();

      // 4-Seat Group Study Table for group sessions
      this.buildGroupStudyTable3D();
      this.buddySeats = [...this.desks,...this.sofas.flatMap(s => this.cushions(s))];
      this.cabin = buildCabin(this);
      this.updateCabinCount?.();

      // 2 A.M. Fireflies above garden & pond
      this.spawnFireflies3D();
      this.atmosphere = buildAtmosphere(this, makePixelTex);
    }

    buildOwnerBigScreen3D() {
      const cx = this.counterRect ? this.counterRect.x + this.counterRect.w / 2 : 7.5;
      const cz = this.counterRect ? this.counterRect.z - 1.15 : 5.6;

      this.bigScreenCanvas = document.createElement('canvas');
      this.bigScreenCanvas.width = 512;
      this.bigScreenCanvas.height = 256;
      this.bigScreenCtx = this.bigScreenCanvas.getContext('2d');
      this.bigScreenTex = new THREE.CanvasTexture(this.bigScreenCanvas);
      this.bigScreenTex.minFilter = THREE.LinearFilter;
      if (THREE.SRGBColorSpace) this.bigScreenTex.colorSpace = THREE.SRGBColorSpace;

      const group = new THREE.Group();
      group.position.set(cx, 3.65, cz);

      // Frame bezel
      const bezel = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 2.85, 0.22),
        new THREE.MeshLambertMaterial({ color: 0x17142e })
      );
      bezel.castShadow = true;
      group.add(bezel);

      // Amber trim border
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(5.74, 2.99, 0.14),
        new THREE.MeshBasicMaterial({ color: 0xf4a261 })
      );
      trim.position.z = -0.05;
      group.add(trim);

      // Support posts down to back wall/counter
      [-2.1, 2.1].forEach((px) => {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 2.1, 0.16),
          new THREE.MeshLambertMaterial({ color: 0x3f251a })
        );
        post.position.set(px, -2.1, -0.04);
        group.add(post);
      });

      // Glowing canvas screen face
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(5.32, 2.62),
        new THREE.MeshBasicMaterial({ map: this.bigScreenTex })
      );
      face.position.z = 0.12;
      face.userData = {
        kind: 'big-screen',
        label: 'Owner Big Screen (Click to toggle Message / Leaderboard)'
      };
      group.add(face);
      this.clickables.push(face);

      // Soft warm glow light emitted from screen
      const screenLight = new THREE.PointLight(0xf4a261, 0.9, 9, 2);
      screenLight.position.set(0, 0, 1.1);
      group.add(screenLight);

      this.scene.add(group);

      this.updateBigScreen(
        { mode: 'message', leaderboardTab: 'mentors', message: 'Welcome to 2 A.M. Cafe! Ask Gauri anything ☕' },
        null
      );
    }

    updateBigScreen(bigScreen, leaderboards) {
      if (!this.bigScreenCtx || !this.bigScreenTex) return;
      const ctx = this.bigScreenCtx;
      const W = 512;
      const H = 256;

      // Deep indigo background + subtle lantern grid
      ctx.fillStyle = '#0e0c1d';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(244, 162, 97, 0.18)';
      ctx.lineWidth = 2;
      ctx.strokeRect(8, 8, W - 16, H - 16);

      // Header bar
      ctx.fillStyle = '#1d183b';
      ctx.fillRect(10, 10, W - 20, 40);
      ctx.fillStyle = '#ffb703';
      ctx.font = 'bold 20px monospace';
      ctx.textBaseline = 'middle';

      const mode = bigScreen?.mode || 'message';
      if (mode === 'leaderboard' && leaderboards) {
        const tab = bigScreen?.leaderboardTab || 'mentors';
        const titles = {
          mentors: 'TOP CHANNELS & MENTORS',
          students: 'TOP STUDY STUDENTS',
          topics: 'CS ENGINEERING TOPICS',
          projects: 'TOP STUDENT PROJECTS'
        };
        ctx.fillText(`🏆 ${titles[tab] || 'LEADERBOARD'}`, 24, 30);

        const rows = (leaderboards[tab] || []).slice(0, 5);
        rows.forEach((row, i) => {
          const y = 78 + i * 33;
          ctx.fillStyle = i === 0 ? '#ffb703' : '#f5ebd6';
          ctx.font = 'bold 18px monospace';
          const name = row.name || row.topic || 'Item';
          const score = tab === 'students'
            ? `☕ ${row.coffees}`
            : tab === 'topics'
              ? `${row.score} pts`
              : `▲ ${row.votes || 0}`;
          ctx.fillText(`${i + 1}. ${name.slice(0, 26)}`, 26, y);
          ctx.fillStyle = '#7ad7f0';
          ctx.textAlign = 'right';
          ctx.fillText(score, W - 26, y);
          ctx.textAlign = 'left';
        });
      } else {
        ctx.fillText('☕ 2 A.M. OWNER BOARD — GAURI', 24, 30);
        const msg = (bigScreen?.message || 'Welcome to 2 A.M. Study Cafe!').trim();
        ctx.fillStyle = '#f5ebd6';
        ctx.font = 'bold 26px monospace';

        // Word-wrap message cleanly across lines
        const words = msg.split(/\s+/);
        const lines = [];
        let cur = '';
        words.forEach((w) => {
          const cand = cur ? `${cur} ${w}` : w;
          if (cand.length > 26 && cur) {
            lines.push(cur);
            cur = w;
          } else {
            cur = cand;
          }
        });
        if (cur) lines.push(cur);

        const startY = 128 - ((lines.length - 1) * 34) / 2;
        lines.slice(0, 4).forEach((ln, i) => {
          ctx.textAlign = 'center';
          ctx.fillText(ln, W / 2, startY + i * 34);
        });
        ctx.textAlign = 'left';

        ctx.fillStyle = '#f29cb8';
        ctx.font = '15px monospace';
        ctx.fillText('Ask Gauri anything • Group Study Table open!', 26, H - 26);
      }

      this.bigScreenTex.needsUpdate = true;
    }

    buildGroupStudyTable3D() {
      const cx = 24.5;
      const cz = 12.2;
      const grp = new THREE.Group();
      grp.position.set(cx, 0, cz);

      const woodTop = new THREE.MeshLambertMaterial({ color: 0x7c4f37 });
      const woodDark = new THREE.MeshLambertMaterial({ color: 0x3f251a });

      // Wide square wooden group table
      const top = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.14, 2.4), woodTop);
      top.position.y = 0.78;
      top.castShadow = true;
      top.receiveShadow = true;
      grp.add(top);

      // 4 sturdy table legs
      [[-1.25, -0.95], [1.25, -0.95], [-1.25, 0.95], [1.25, 0.95]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.75, 0.18), woodDark);
        leg.position.set(lx, 0.37, lz);
        leg.castShadow = true;
        grp.add(leg);
      });

      // Center warm study lantern + open books/laptops facing all 4 seats
      const centerLamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.42, 0.32),
        new THREE.MeshLambertMaterial({ color: 0xffb703, emissive: 0xf4a261, emissiveIntensity: 1.0 })
      );
      centerLamp.position.set(0, 1.05, 0);
      grp.add(centerLamp);

      const gLight = new THREE.PointLight(0xffb703, 1.1, 7.5, 1.8);
      gLight.position.set(cx, 1.5, cz);
      this.scene.add(gLight);
      this.deskLights.push(gLight);

      const laptopMat = new THREE.MeshLambertMaterial({ color: 0x17142e });
      const screenMat = new THREE.MeshBasicMaterial({ color: 0x5fd1e6 });
      [
        { x: -0.75, z: -0.6, ry: 0 },
        { x: 0.75, z: -0.6, ry: 0 },
        { x: -0.75, z: 0.6, ry: Math.PI },
        { x: 0.75, z: 0.6, ry: Math.PI }
      ].forEach((lp) => {
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 0.32), laptopMat);
        base.position.set(lp.x, 0.87, lp.z);
        const scr = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.04), screenMat);
        scr.position.set(lp.x, 1.0, lp.z + (lp.ry === 0 ? 0.14 : -0.14));
        grp.add(base, scr);
      });

      // Hitbox for clicking the Group Study Table
      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 1.4, 2.6),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = 0.7;
      hit.userData = {
        kind: 'group-table',
        label: 'Group Study Table (4 seats — Click to gather squad!)'
      };
      grp.add(hit);
      this.clickables.push(hit);

      this.scene.add(grp);

      // 4 cushioned chairs around the table (facing inward!)
      const seatDefs = [
        { name: 'Group Seat 1', x: cx - 0.85, z: cz - 1.55, rotY: 0 },         // North side facing South
        { name: 'Group Seat 2', x: cx + 0.85, z: cz - 1.55, rotY: 0 },         // North side facing South
        { name: 'Group Seat 3', x: cx - 0.85, z: cz + 1.55, rotY: Math.PI },   // South side facing North
        { name: 'Group Seat 4', x: cx + 0.85, z: cz + 1.55, rotY: Math.PI }    // South side facing North
      ];

      this.groupSeats = seatDefs.map((s) => {
        const chair = new THREE.Group();
        chair.position.set(s.x, 0, s.z);
        const seat = new THREE.Mesh(
          new THREE.BoxGeometry(0.56, 0.1, 0.54),
          new THREE.MeshLambertMaterial({ color: 0x52b788 })
        );
        seat.position.y = 0.44;
        seat.castShadow = true;
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.4, 0.46), woodDark);
        base.position.y = 0.2;
        chair.add(seat, base);
        this.scene.add(chair);
        return { ...s, kind: 'group', seatX: s.x, seatZ: s.z };
      });

      this.groupBadgePos = new THREE.Vector3(cx, 1.95, cz);
      this.groupBadgeEl = this.createWorldLabel('Group table · 4 seats', 'desk-owner');
    }

    gatherGroupStudy() {
      if (!this.groupSeats.length) return false;
      this.groupSessionActive = !this.groupSessionActive;

      this.arrangeBuddies();
      if (this.groupBadgeEl) {
        this.groupBadgeEl.textContent = this.groupSessionActive
          ? `Study buddies · ${Math.min(4,this.friendBuddies.size)}/4` : 'Group table · 4 seats';
      }
      if (this.groupSessionActive) {
        this.showFloatingNote(24.5, 2.2, 12.2, 'Group Study Session Started! 📚', '#52b788');
      }
      return this.groupSessionActive;
    }

    setRemoteTyping(data) {
      if (!data || !data.id) return;
      const key = data.id;
      const prev = this.typingBubbles.get(key);
      if (!data.active) {
        if (prev) {
          prev.el.remove();
          this.typingBubbles.delete(key);
        }
        return;
      }
      if (prev) {
        prev.el.textContent = '⌨️ Typing…';
        return;
      }
      const el = document.createElement('div');
      el.className = 'world-typing';
      el.textContent = '⌨️ Typing…';
      this.labelsOverlay.appendChild(el);
      this.typingBubbles.set(key, { el, ownerId: key });
    }

    buildPond3D(pondDecorData, W, H) {
      if (!this.pondRect) return;
      const { x: px, z: pz, w: pw, h: ph } = this.pondRect;

      // Translucent shimmering water surface
      const waterMat = new THREE.MeshPhongMaterial({
        color: 0x1a6878,
        emissive: 0x0b2a33,
        shininess: 85,
        transparent: true,
        opacity: 0.82
      });
      const waterMesh = new THREE.Mesh(new THREE.BoxGeometry(pw - 1.2, 0.14, ph - 1.2), waterMat);
      waterMesh.position.set(px + pw / 2, -0.14, pz + ph / 2);
      waterMesh.receiveShadow = true;
      waterMesh.userData = { kind: 'pond', label: 'Koi Pond (Click for water ripple)' };
      this.scene.add(waterMesh);
      this.clickables.push(waterMesh);

      // Wooden pond rim beams
      const rimMat = new THREE.MeshLambertMaterial({ color: 0x7c492c });
      const rimTop = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.28, 0.65), rimMat);
      rimTop.position.set(px + pw / 2, 0.08, pz + 0.35);
      const rimBot = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.28, 0.65), rimMat);
      rimBot.position.set(px + pw / 2, 0.08, pz + ph - 0.35);
      const rimLeft = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.28, ph), rimMat);
      rimLeft.position.set(px + 0.35, 0.08, pz + ph / 2);
      const rimRight = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.28, ph), rimMat);
      rimRight.position.set(px + pw - 0.35, 0.08, pz + ph / 2);
      [rimTop, rimBot, rimLeft, rimRight].forEach((m) => {
        m.castShadow = true;
        m.receiveShadow = true;
        this.scene.add(m);
      });

      // Lily pads, pink 3D lotus flowers & reeds
      const lilyMat = new THREE.MeshLambertMaterial({ color: 0x5aa64e });
      const petalMat = new THREE.MeshLambertMaterial({ color: 0xf29cb8 });
      const reedMat = new THREE.MeshLambertMaterial({ color: 0x3a703a });

      for (let z = 0; z < H; z++) {
        for (let x = 0; x < W; x++) {
          const val = pondDecorData[z * W + x];
          if (val === 21 || val === 22) {
            const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 8), lilyMat);
            pad.position.set(x + 0.5, -0.04, z + 0.5);
            this.scene.add(pad);
            if (val === 22) {
              const lotus = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.26, 6), petalMat);
              lotus.rotation.x = Math.PI;
              lotus.position.set(x + 0.5, 0.14, z + 0.5);
              this.scene.add(lotus);
            }
          } else if (val === 23) {
            for (let r = 0; r < 3; r++) {
              const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.75 + r * 0.12, 0.08), reedMat);
              stalk.position.set(x + 0.3 + r * 0.2, 0.25, z + 0.4 + (r % 2) * 0.2);
              this.scene.add(stalk);
            }
          }
        }
      }

      // 4 Swimming 3D Koi Fish
      const koiSpecs = [
        { cx: px + 6.5, cz: pz + 9.5, rx: 3.1, rz: 2.2, speed: 0.55, phase: 0.0, col: 0xd94f3d },
        { cx: px + 8.5, cz: pz + 6.5, rx: 2.4, rz: 1.5, speed: -0.45, phase: 1.7, col: 0xf47c2c },
        { cx: px + 4.8, cz: pz + 11.5, rx: 2.5, rz: 1.6, speed: 0.38, phase: 3.1, col: 0xf5ebd6 },
        { cx: px + 7.8, cz: pz + 12.2, rx: 1.9, rz: 1.2, speed: -0.62, phase: 4.4, col: 0xd94f3d }
      ];

      koiSpecs.forEach((spec) => {
        const koiGroup = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(0.55, 0.16, 0.22),
          new THREE.MeshLambertMaterial({ color: spec.col })
        );
        const tail = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.12, 0.14),
          new THREE.MeshLambertMaterial({ color: 0xf5ebd6 })
        );
        tail.position.x = -0.35;
        koiGroup.add(body, tail);
        koiGroup.position.set(spec.cx, -0.1, spec.cz);
        this.scene.add(koiGroup);
        this.koiList.push({ group: koiGroup, tail, ...spec });
      });
    }

    buildArchitecture3D(furnData, groundData, W, H) {
      const wallMat = new THREE.MeshLambertMaterial({ color: 0x262040 });
      const shojiMat = new THREE.MeshLambertMaterial({
        color: 0xf2e4c7,
        emissive: 0x5c4223,
        emissiveIntensity: 0.38
      });
      const windowMat = new THREE.MeshLambertMaterial({
        color: 0x151e4a,
        emissive: 0x1c2c6b,
        emissiveIntensity: 0.5
      });
      const woodMat = new THREE.MeshLambertMaterial({ color: 0x4b2d1f });
      const railMat = new THREE.MeshLambertMaterial({ color: 0x7c4f37 });

      for (let z = 0; z < H; z++) {
        for (let x = 0; x < W; x++) {
          const f = furnData[z * W + x];
          const g = groundData[z * W + x];

          // Main back wall row (z=2) & bookshelf wall behind sofa (z=4)
          if (f === 26 || f === 27) {
            const wall = new THREE.Mesh(new THREE.BoxGeometry(1, 2.8, 0.45), f === 26 ? shojiMat : windowMat);
            wall.position.set(x + 0.5, 1.4, z + 0.5);
            wall.castShadow = true;
            wall.receiveShadow = true;
            this.scene.add(wall);

            const frame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.35, 0.5), woodMat);
            frame.position.set(x + 0.5, 0.18, z + 0.5);
            this.scene.add(frame);
          } else if (f === 28) {
            // Tall 3D Wooden Bookshelf filled with colorful books!
            this.buildBookshelf3D(x + 0.5, z + 0.5);
          } else if (f === 30) {
            // Veranda wooden railing
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.16), woodMat);
            post.position.set(x + 0.5, 0.36, z + 0.5);
            const rail = new THREE.Mesh(new THREE.BoxGeometry(1, 0.14, 0.16), railMat);
            rail.position.set(x + 0.5, 0.68, z + 0.5);
            this.scene.add(post, rail);
          } else if (g === 25 && f === 0) {
            const wainscot = new THREE.Mesh(new THREE.BoxGeometry(1, 0.4, 0.45), wallMat);
            wainscot.position.set(x + 0.5, 0.2, z + 0.5);
            this.scene.add(wainscot);
          }
        }
      }
    }

    buildBookshelf3D(cx, cz) {
      const shelfGroup = new THREE.Group();
      shelfGroup.position.set(cx, 0, cz);

      // Static boxes share a draw call. Keep a separate library target per shelf.
      const box = (x, y, z, w, h, d, color) => this.shelfBoxes.push({
        matrix: new THREE.Matrix4().makeScale(w, h, d).setPosition(cx + x, y, cz + z),
        color: new THREE.Color(color)
      });
      box(0, 1.18, 0, 0.98, 2.35, 0.52, 0x45291c);
      const colors = [0xd94f3d, 0xf4a261, 0x7ad7f0, 0x52b788, 0xf29cb8, 0x9bafc1];
      [0.48, 1.08, 1.68].forEach((sy, row) => {
        box(0, sy - 0.18, 0.02, 0.9, 0.08, 0.56, 0x6b422e);
        for (let b = 0; b < 4; b++) {
          const h = 0.28 + ((b + row) % 2) * 0.08;
          box(-0.32 + b * 0.21, sy - 0.14 + h / 2, 0.06, 0.18, h, 0.44, colors[(b + row * 2) % 6]);
        }
      });

      const hit = new THREE.Mesh(new THREE.BoxGeometry(1,2.4,.6),new THREE.MeshBasicMaterial({visible:false}));
      hit.position.y=1.2;
      hit.userData={kind:'library',label:'Engineering library'};
      shelfGroup.add(hit);
      this.clickables.push(hit);
      this.scene.add(shelfGroup);
    }

    buildFurniture3D(furnData, W, H) {
      const woodMat = new THREE.MeshLambertMaterial({ color: 0x6b422e });
      const woodDark = new THREE.MeshLambertMaterial({ color: 0x3f251a });

      // 1. Gauri's Espresso Counter
      if (this.counterRect) {
        const c = this.counterRect;
        const counterMesh = new THREE.Mesh(
          new THREE.BoxGeometry(c.w, 1.0, 0.9),
          woodDark
        );
        counterMesh.position.set(c.x + c.w / 2, 0.5, c.z + 0.5);
        counterMesh.castShadow = true;
        counterMesh.receiveShadow = true;
        counterMesh.userData = { kind: 'counter', label: 'Cafe Counter (Click for 1st Coffee!)' };
        this.scene.add(counterMesh);
        this.clickables.push(counterMesh);

        const top = new THREE.Mesh(
          new THREE.BoxGeometry(c.w + 0.12, 0.12, 1.02),
          new THREE.MeshLambertMaterial({ color: 0x8f5d42 })
        );
        top.position.set(c.x + c.w / 2, 1.02, c.z + 0.5);
        this.scene.add(top);

        // Espresso machine + pastry tray
        const espresso = new THREE.Mesh(
          new THREE.BoxGeometry(0.75, 0.58, 0.52),
          new THREE.MeshLambertMaterial({ color: 0x7c8794 })
        );
        espresso.position.set(c.x + 0.65, 1.35, c.z + 0.45);
        const cup = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.09, 0.16, 8),
          new THREE.MeshLambertMaterial({ color: 0xf5ebd6 })
        );
        cup.position.set(c.x + 2.2, 1.16, c.z + 0.55);
        this.scene.add(espresso, cup);
      }

      // 2. 10 Detailed Study Desks + Chairs
      this.desks.forEach((d) => {
        const grp = new THREE.Group();
        grp.position.set(d.x + d.w / 2, 0, d.z + 0.5);

        // Desk top & legs
        const top = new THREE.Mesh(new THREE.BoxGeometry(d.w - 0.08, 0.12, 0.92), woodMat);
        top.position.y = 0.78;
        top.castShadow = true;
        top.receiveShadow = true;
        grp.add(top);

        const leftPed = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.74, 0.8), woodDark);
        leftPed.position.set(-d.w / 4, 0.37, 0);
        leftPed.castShadow = true;
        const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.74, 0.76), woodDark);
        rightLeg.position.set(d.w / 2 - 0.22, 0.37, 0);
        grp.add(leftPed, rightLeg);

        // Glowing Monitor + Keyboard + Brass Desk Lamp + Mug
        const monitor = new THREE.Mesh(
          new THREE.BoxGeometry(0.68, 0.46, 0.08),
          new THREE.MeshLambertMaterial({ color: 0x17142e })
        );
        monitor.position.set(0.35, 1.12, -0.18);
        const screen = new THREE.Mesh(
          new THREE.PlaneGeometry(0.58, 0.36),
          new THREE.MeshBasicMaterial({ color: 0x5fd1e6 })
        );
        screen.position.set(0.35, 1.12, -0.13);
        const keyboard = new THREE.Mesh(
          new THREE.BoxGeometry(0.52, 0.04, 0.22),
          new THREE.MeshLambertMaterial({ color: 0xe5d7ba })
        );
        keyboard.position.set(0.35, 0.86, 0.14);

        const lampShade = new THREE.Mesh(
          new THREE.ConeGeometry(0.18, 0.22, 6),
          new THREE.MeshLambertMaterial({ color: 0xffb703, emissive: 0xf4a261, emissiveIntensity: 0.7 })
        );
        lampShade.position.set(0.78, 1.24, -0.22);
        const lampStem = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.35, 0.06), woodDark);
        lampStem.position.set(0.78, 1.0, -0.22);

        const notebook = new THREE.Mesh(
          new THREE.BoxGeometry(0.38, 0.04, 0.28),
          new THREE.MeshLambertMaterial({ color: 0xf5e8cc })
        );
        notebook.position.set(-0.52, 0.86, 0.08);

        // Warm desk lamp pool
        const lampLight = new THREE.PointLight(0xffb34d, 2.4, 4.5, 2);
        lampLight.position.set(d.x + d.w - 0.3, 1.35, d.z + 0.45);
        this.scene.add(lampLight);
        this.deskLights.push(lampLight);

        grp.add(monitor, screen, keyboard, lampShade, lampStem, notebook);

        // Interactive hitbox for clicking the desk
        const hit = new THREE.Mesh(
          new THREE.BoxGeometry(d.w, 1.4, 1.1),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hit.position.y = 0.7;
        hit.userData = { kind: 'desk', desk: d, label: `${d.name} (Click to sit & study)` };
        grp.add(hit);
        this.clickables.push(hit);

        this.scene.add(grp);

        // Study Chair in front of desk
        const chair = new THREE.Group();
        chair.position.set(d.seatX, 0, d.seatZ);
        const seat = new THREE.Mesh(
          new THREE.BoxGeometry(0.56, 0.1, 0.54),
          new THREE.MeshLambertMaterial({ color: 0xb83f35 })
        );
        seat.position.y = 0.44;
        seat.castShadow = true;
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.1), woodDark);
        back.position.set(0, 0.68, 0.24);
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.4, 0.46), woodDark);
        base.position.y = 0.2;
        chair.add(seat, back, base);
        this.scene.add(chair);
      });

      // 3. 3 Plush Waiting & Bookshelf Sofas
      const sofaVelvet = new THREE.MeshLambertMaterial({ color: 0x993538 });
      const sofaCush = new THREE.MeshLambertMaterial({ color: 0xc9554d });
      this.sofas.forEach((s) => {
        const grp = new THREE.Group();
        grp.position.set(s.x + s.w / 2, 0, s.z + 0.5);

        const base = new THREE.Mesh(new THREE.BoxGeometry(s.w - 0.1, 0.42, 0.9), sofaVelvet);
        base.position.y = 0.24;
        base.castShadow = true;
        const back = new THREE.Mesh(new THREE.BoxGeometry(s.w - 0.1, 0.55, 0.24), sofaVelvet);
        back.position.set(0, 0.66, -0.33);
        back.castShadow = true;
        const cush = new THREE.Mesh(new THREE.BoxGeometry(s.w - 0.45, 0.14, 0.65), sofaCush);
        cush.position.set(0, 0.48, 0.06);
        const armL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 0.9), sofaVelvet);
        armL.position.set(-s.w / 2 + 0.16, 0.46, 0);
        const armR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 0.9), sofaVelvet);
        armR.position.set(s.w / 2 - 0.16, 0.46, 0);

        const hit = new THREE.Mesh(
          new THREE.BoxGeometry(s.w, 1.0, 1.0),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hit.position.y = 0.5;
        hit.userData = { kind: 'sofa', sofa: s, label: `${s.name} (Click to sit & relax)` };
        this.clickables.push(hit);

        cush.scale.x = 0.49;
        cush.position.x = -cafeLayout.cushion;
        const right = cush.clone();
        right.position.x = cafeLayout.cushion;
        grp.add(base, back, cush, right, armL, armR, hit);
        this.scene.add(grp);
      });

      // 4. Low Coffee Table, Lanterns, Potted Plants, Book Stacks, Twilight Trees
      const leafMat = new THREE.MeshLambertMaterial({ color: 0x26635c });
      const leafHi = new THREE.MeshLambertMaterial({ color: 0x388578 });
      const trunkMat = new THREE.MeshLambertMaterial({ color: 0x45291a });

      for (let z = 0; z < H; z++) {
        for (let x = 0; x < W; x++) {
          const f = furnData[z * W + x];
          if (f === 50) {
            // Low coffee table
            const tbl = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.36, 0.68), woodMat);
            tbl.position.set(x + 0.5, 0.2, z + 0.5);
            tbl.castShadow = true;
            this.scene.add(tbl);
          } else if (f === 38) {
            // Potted plant
            const pot = new THREE.Mesh(
              new THREE.CylinderGeometry(0.26, 0.2, 0.35, 7),
              new THREE.MeshLambertMaterial({ color: 0xa8553b })
            );
            pot.position.set(x + 0.5, 0.18, z + 0.5);
            const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), leafHi);
            bush.position.set(x + 0.5, 0.56, z + 0.5);
            bush.castShadow = true;
            this.scene.add(pot, bush);
          } else if (f === 39 || f === 40) {
            // Paper or stone lantern
            this.buildLantern3D(x + 0.5, z + 0.5, f === 40);
          } else if (f === 46) {
            // Book stack
            [0xd94f3d, 0x5f7184, 0xf4a261].forEach((c, idx) => {
              const bk = new THREE.Mesh(
                new THREE.BoxGeometry(0.46 - idx * 0.04, 0.12, 0.34),
                new THREE.MeshLambertMaterial({ color: c })
              );
              bk.position.set(x + 0.5, 0.06 + idx * 0.12, z + 0.5);
              bk.rotation.y = idx * 0.25;
              this.scene.add(bk);
            });
          } else if (f === 41) {
            // 2x2 Twilight Tree (anchored at TL tile)
            const tree = new THREE.Group();
            tree.position.set(x + 1.0, 0, z + 1.0);
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.5, 6), trunkMat);
            trunk.position.y = 0.75;
            trunk.castShadow = true;
            const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.35, 1.75), leafMat);
            canopy.position.y = 2.05;
            canopy.castShadow = true;
            const crown = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.65, 1.15), leafHi);
            crown.position.y = 2.85;
            tree.add(trunk, canopy, crown);
            this.scene.add(tree);
          }
        }
      }
    }

    buildLantern3D(cx, cz, isStone) {
      const grp = new THREE.Group();
      grp.position.set(cx, 0, cz);

      const postMat = new THREE.MeshLambertMaterial({ color: isStone ? 0x4b5769 : 0x3f251a });
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.85, 0.24), postMat);
      post.position.y = 0.42;

      const glowMat = new THREE.MeshLambertMaterial({
        color: 0xffb703,
        emissive: 0xf4a261,
        emissiveIntensity: 1.1
      });
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.46), glowMat);
      lamp.position.y = 1.08;

      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(0.44, 0.22, 4),
        new THREE.MeshLambertMaterial({ color: isStone ? 0x5d6a7e : 0x261712 })
      );
      cap.rotation.y = Math.PI / 4;
      cap.position.y = 1.44;

      const light = new THREE.PointLight(0xffaa55, 3, 7.5, 1.7);
      light.position.set(cx, 1.2, cz);
      this.scene.add(light);
      this.lanternLights.push({ light, baseIntensity: 3, phase: cx + cz });

      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 1.6, 0.7),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = 0.8;
      hit.userData = { kind: 'lantern', light, label: 'Lantern (Click to flare glow)' };
      this.clickables.push(hit);

      grp.add(post, lamp, cap, hit);
      this.scene.add(grp);
    }

    spawnDockCat3D(cx, cz) {
      const cat = new THREE.Group();
      cat.position.set(cx, 0.14, cz);
      const black = new THREE.MeshLambertMaterial({ color: 0x15121c });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.24, 0.32), black);
      body.position.y = 0.12;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.26), black);
      head.position.set(0.2, 0.26, 0);
      const ear1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.06), black);
      ear1.position.set(0.22, 0.42, 0.08);
      const ear2 = ear1.clone();
      ear2.position.z = -0.08;
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.06), black);
      tail.position.set(-0.34, 0.14, 0);
      const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.05), eyeMat);
      e1.position.set(0.33, 0.28, 0.06);
      const e2 = e1.clone();
      e2.position.z = -0.06;

      cat.add(body, head, ear1, ear2, tail, e1, e2);
      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.6, 0.7),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.userData = { kind: 'cat', cat, label: 'Dock Cat (Click to pet)' };
      cat.add(hit);
      this.clickables.push(hit);
      this.scene.add(cat);
      this.dockCat = cat;
    }

    spawnFireflies3D() {
      const geo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
      for (let i = 0; i < 18; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.8 });
        const dot = new THREE.Mesh(geo, mat);
        const bx = 32 + Math.random() * 17;
        const by = 0.7 + Math.random() * 1.6;
        const bz = 5 + Math.random() * 24;
        dot.position.set(bx, by, bz);
        this.scene.add(dot);
        this.fireflies.push({
          dot,
          bx,
          by,
          bz,
          phase: Math.random() * Math.PI * 2,
          speed: 0.7 + Math.random() * 0.8
        });
      }
    }

    spawnLocalAndNpc() {
      const profile = window.CAFE_PROFILE || { name: 'Gauri', avatar: { preset: 'gauri' } };
      const isOwner = profile.avatar?.preset === 'gauri';

      // Gauri NPC behind counter (visible when user plays as Divya/JJ/Michael/Yuri/Custom)
      this.gauriNpc = window.VoxelAvatar3D.createAvatarMesh({ preset: 'gauri' });
      this.gauriNpc.position.set(this.spawnPos.x, 0, this.spawnPos.z);
      this.gauriNpc.userData.labelEl = this.createWorldLabel('★ Gauri (Owner)', 'npc');
      const npcHit = new THREE.Mesh(
        new THREE.BoxGeometry(0.8, 1.8, 0.8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      npcHit.position.y = 0.9;
      npcHit.userData = { kind: 'gauri-npc', label: 'Gauri (Cafe Owner — Click for 1st Coffee!)' };
      this.gauriNpc.add(npcHit);
      this.clickables.push(npcHit);
      this.scene.add(this.gauriNpc);

      // Local player avatar
      this.localPlayer = window.VoxelAvatar3D.createAvatarMesh(profile.avatar);
      const sx = isOwner ? this.spawnPos.x : 11.5;
      const sz = isOwner ? this.spawnPos.z : 8.5;
      this.localPlayer.position.set(sx, 0, sz);
      this.localPlayer.userData.labelEl = this.createWorldLabel(profile.name || 'Student', 'self');
      this.scene.add(this.localPlayer);

      this.showGauri = !isOwner;
      this.gauriNpc.visible = !isOwner;
      this.gauriNpc.userData.labelEl.style.display = isOwner ? 'none' : 'block';

      this.camTarget.set(sx, 0.9, sz);
      this.updateCameraTransform();
    }

    createWorldLabel(text, kind = 'friend') {
      const el = document.createElement('div');
      el.className = `world-label ${kind}`;
      el.textContent = text;
      this.labelsOverlay.appendChild(el);
      return el;
    }

    applyLocalProfile(profile) {
      if (!this.localPlayer || !profile) return;
      const pos = this.localPlayer.position.clone();
      const rot = this.localPlayer.rotation.y;
      const oldLabel = this.localPlayer.userData.labelEl;
      if (oldLabel) oldLabel.remove();

      releaseCafeMesh(this.localPlayer);
      this.localPlayer = window.VoxelAvatar3D.createAvatarMesh(profile.avatar);
      this.localPlayer.position.copy(pos);
      this.cabinLayer(this.localPlayer,this.activeDeskName);
      this.localPlayer.rotation.y = rot;
      this.localPlayer.userData.labelEl = this.createWorldLabel(profile.name || 'Student', 'self');
      this.scene.add(this.localPlayer);

      const isOwner = profile.avatar?.preset === 'gauri';
      if (this.gauriNpc) {
        this.showGauri = !isOwner;
        this.gauriNpc.visible = !isOwner;
        this.gauriNpc.userData.labelEl.style.display = isOwner ? 'none' : 'block';
      }
    }

    // -------------------------------------------------------------------------
    // Persistent Friend Buddies (Divya, Yuri, Michael, JJ + custom)
    // -------------------------------------------------------------------------
    syncFriendBuddies(list) {
      const signature = JSON.stringify(list);
      if (this.buddyKey === signature) return;
      this.buddyKey = signature;
      this.friendBuddies.forEach((b) => {
        releaseCafeMesh(b.mesh);
        if (b.labelEl) b.labelEl.remove();
        const idx = this.clickables.indexOf(b.hit);
        if (idx !== -1) this.clickables.splice(idx, 1);
      });
      this.friendBuddies.clear();

      if (!Array.isArray(list)) return;
      const allSeats = [...this.desks, ...this.sofas];

      list.forEach((buddy, idx) => {
        if (!buddy || !buddy.id) return;
        const seat = allSeats.find((s) => s.name === buddy.seatName) || allSeats[idx % allSeats.length];
        if (!seat) return;

        const mesh = window.VoxelAvatar3D.createAvatarMesh(buddy.avatar);
        const isSofa = seat.kind === 'sofa';
        mesh.position.set(seat.seatX, 0, isSofa ? seat.seatZ + 0.08 : seat.seatZ + 0.06);
        mesh.rotation.y = isSofa ? 0 : Math.PI; // face monitor (up=-Z) or lounge forward (+Z)

        const hit = new THREE.Mesh(
          new THREE.BoxGeometry(0.85, 1.8, 0.85),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hit.position.y = 0.9;
        hit.userData = {
          kind: 'buddy',
          buddy,
          label: `${buddy.name} at ${seat.name} (Click to customize, K to kick)`
        };
        mesh.add(hit);
        this.clickables.push(hit);

        const labelEl = this.createWorldLabel(buddy.name || 'Friend', 'buddy');
        this.scene.add(mesh);

        this.friendBuddies.set(buddy.id, {
          ...buddy,
          mesh,
          hit,
          labelEl,
          sitState: isSofa ? 'sit-sofa' : 'sit-desk'
        });
      });
    }

    // -------------------------------------------------------------------------
    // Real-Time Multiplayer Remote Friends
    // -------------------------------------------------------------------------
    syncPlayersSnapshot(list, mySocketId) {
      const ids = new Set();
      (list || []).forEach((p) => {
        if (!p || p.id === mySocketId) return;
        ids.add(p.id);
        this.addOrUpdateRemotePlayer(p);
      });
      for (const id of Array.from(this.remotePlayers.keys())) {
        if (!ids.has(id)) this.removeRemotePlayer(id);
      }
    }

    addOrUpdateRemotePlayer(p) {
      if (!p || !p.id) return;
      const existing = this.remotePlayers.get(p.id);
      const wx = Number.isFinite(p.x) ? p.x / TILE : 11.5;
      const wz = Number.isFinite(p.y) ? p.y / TILE : 8.5;

      // Reconnect snapshots can include a chair change while the tab was offline.
      if (existing && existing.look === JSON.stringify(p.avatar)) {
        existing.name = p.name;
        existing.labelEl.textContent = p.name;
        existing.hit.userData.name = p.name;
        existing.hit.userData.label = p.name + ' (Click or K to joke-kick 💥)';
        this.moveRemotePlayer({ ...p, warp: existing.activeDeskName !== p.activeDeskName });
        return;
      }
      if (existing) this.removeRemotePlayer(p.id);

      const mesh = window.VoxelAvatar3D.createAvatarMesh(p.avatar);
      mesh.position.set(wx, 0, wz);
      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 1.8, 0.85),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = 0.9;
      hit.userData = {
        kind: 'remote',
        id: p.id,
        name: p.name || 'Friend',
        label: `${p.name || 'Friend'} (Click or K to joke-kick 💥)`
      };
      mesh.add(hit);
      this.clickables.push(hit);

      const labelEl = this.createWorldLabel(p.name || 'Friend', 'remote');
      this.scene.add(mesh);

      this.cabinLayer(mesh,p.activeDeskName);
      this.remotePlayers.set(p.id, {
        avatar: p.avatar,
        look: JSON.stringify(p.avatar),
        activeDeskName: p.activeDeskName,
        id: p.id,
        name: p.name || 'Friend',
        mesh,
        hit,
        labelEl,
        targetX: wx,
        targetZ: wz,
        facing: p.facing || 'down',
        isMoving: Boolean(p.isMoving),
        isSitting: Boolean(p.isSitting),
        sitMode: p.sitMode || 'desk'
      });
    }

    moveRemotePlayer(data) {
      const r = this.remotePlayers.get(data?.id);
      if (!r) return;
      if (Number.isFinite(data.x)) r.targetX = data.x / TILE;
      if (Number.isFinite(data.y)) r.targetZ = data.y / TILE;
      if (typeof data.facing === 'string') r.facing = data.facing;
      r.isMoving = Boolean(data.isMoving);
      r.isSitting = Boolean(data.isSitting);
      r.activeDeskName = data.activeDeskName;
      r.sitMode = data.sitMode || 'desk';
      if (data.warp) this.cabinLayer(r.mesh, data.activeDeskName);
      if (data.warp) r.mesh.position.set(r.targetX,0,r.targetZ);
    }

    removeRemotePlayer(id) {
      const r = this.remotePlayers.get(id);
      if (!r) return;
      releaseCafeMesh(r.mesh);
      if (r.labelEl) r.labelEl.remove();
      const idx = this.clickables.indexOf(r.hit);
      if (idx !== -1) this.clickables.splice(idx, 1);
      this.setRemoteTyping({ id, active: false });
      this.remotePlayers.delete(id);

      const b = this.speechBubbles.get(id);
      if (b) {
        b.el.remove();
        clearTimeout(b.timeout);
        this.speechBubbles.delete(id);
      }
    }

    // -------------------------------------------------------------------------
    // Desk Ownership, 3D Decorations & Sticky Notes
    // -------------------------------------------------------------------------
    syncDeskVisuals(state) {
      const signature = JSON.stringify([state?.ownedDesk,state?.placedDecor]);
      if (this.decorKey === signature) return;
      this.decorKey = signature;
      while (this.deskDecorGroup.children.length) {
        releaseCafeMesh(this.deskDecorGroup.children[0]);
      }
      if (this.ownedDeskBadgeEl) {
        this.ownedDeskBadgeEl.remove();
        this.ownedDeskBadgeEl = null;
      }
      this.ownedDeskName = state?.ownedDesk || null;
      this.ownedDeskPos = null;

      const desk = this.desks.find((d) => d.name === this.ownedDeskName);
      if (!desk) return;

      this.ownedDeskPos = new THREE.Vector3(desk.x + desk.w / 2, 1.55, desk.z + 0.5);
      this.ownedDeskBadgeEl = this.createWorldLabel('★ My Desk', 'desk-owner');

      const ring = new THREE.Mesh(
        new THREE.BoxGeometry(desk.w + 0.08, 0.06, 1.04),
        new THREE.MeshBasicMaterial({ color: 0xffb703, wireframe: true })
      );
      ring.position.set(desk.x + desk.w / 2, 0.84, desk.z + 0.5);
      this.deskDecorGroup.add(ring);

      const slotOffsets = [-0.7, -0.15, 0.72];
      (state.placedDecor || []).forEach((itemId, slotIdx) => {
        if (!itemId) return;
        const mesh = this.createDecorMesh3D(itemId);
        if (!mesh) return;
        mesh.position.set(desk.x + desk.w / 2 + slotOffsets[slotIdx], 0.85, desk.z + 0.62);
        this.deskDecorGroup.add(mesh);
      });
    }

    createDecorMesh3D(itemId) {
      const grp = new THREE.Group();
      if (itemId === 'matcha') {
        const cup = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.09, 0.16, 8),
          new THREE.MeshLambertMaterial({ color: 0xf5ebd6 })
        );
        cup.position.y = 0.08;
        const tea = new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.09, 0.03, 8),
          new THREE.MeshLambertMaterial({ color: 0x52b788 })
        );
        tea.position.y = 0.15;
        grp.add(cup, tea);
      } else if (itemId === 'bonsai') {
        const pot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.18), new THREE.MeshLambertMaterial({ color: 0x6e432b }));
        pot.position.y = 0.05;
        const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.07), new THREE.MeshLambertMaterial({ color: 0x45291a }));
        trunk.position.y = 0.16;
        const leaves = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.22), new THREE.MeshLambertMaterial({ color: 0x4c8257 }));
        leaves.position.y = 0.28;
        grp.add(pot, trunk, leaves);
      } else if (itemId === 'desk-lantern') {
        const shade = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.24, 0.18),
          new THREE.MeshLambertMaterial({ color: 0xffb703, emissive: 0xf4a261, emissiveIntensity: 1 })
        );
        shade.position.y = 0.14;
        const l = new THREE.PointLight(0xffb703, 0.6, 3.2);
        l.position.y = 0.25;
        grp.add(shade, l);
      } else if (itemId === 'cs-books') {
        [0xd94f3d, 0x7ad7f0, 0xf4a261].forEach((c, i) => {
          const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.16), new THREE.MeshLambertMaterial({ color: c }));
          b.position.y = 0.03 + i * 0.06;
          grp.add(b);
        });
      } else if (itemId === 'koi-bowl') {
        const bowl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.12, 0.2, 8),
          new THREE.MeshPhongMaterial({ color: 0x7ad7f0, transparent: true, opacity: 0.72 })
        );
        bowl.position.y = 0.1;
        const fish = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.05), new THREE.MeshLambertMaterial({ color: 0xf47c2c }));
        fish.position.y = 0.1;
        grp.add(bowl, fish);
      } else if (itemId === 'lucky-cat') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.16), new THREE.MeshLambertMaterial({ color: 0xf5ebd6 }));
        body.position.y = 0.11;
        const bell = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), new THREE.MeshLambertMaterial({ color: 0xffb703 }));
        bell.position.set(0, 0.14, 0.09);
        grp.add(body, bell);
      }
      return grp;
    }

    syncDeskNotes(notes) {
      const signature = JSON.stringify(notes);
      if (this.notesKey === signature) return;
      this.notesKey = signature;
      this.deskNoteBadges.forEach((entry) => entry.el.remove());
      this.deskNoteBadges.clear();
      if (!Array.isArray(notes)) return;

      const counts = new Map();
      notes.forEach((n) => counts.set(n.deskName, (counts.get(n.deskName) || 0) + 1));

      this.desks.forEach((desk) => {
        const count = counts.get(desk.name);
        if (!count) return;
        const el = this.createWorldLabel(`📝 ${count}`, 'note-badge');
        this.deskNoteBadges.set(desk.name, {
          el,
          pos: new THREE.Vector3(desk.x + desk.w - 0.1, 1.35, desk.z + 0.5)
        });
      });
    }

    // -------------------------------------------------------------------------
    // Interactions: Movement, Sitting, Pond Ripples, Speech Bubbles, Kick 💥
    // -------------------------------------------------------------------------
    isWalkable(wx, wz) {
      const tx = Math.floor(wx);
      const tz = Math.floor(wz);
      if (tz < 0 || tx < 0 || tz >= this.collisionGrid.length || tx >= (this.collisionGrid[0]?.length || 0)) {
        return false;
      }
      return !this.collisionGrid[tz][tx];
    }

    // A single batch of brass indicators across every desk and sofa arm.
    buildSeatLights() {
      const spots = [];
      for (const d of this.desks) spots.push([d, d.x+0.12, 0.86, d.z+0.86]);
      for (const sofa of this.sofas) {
        this.cushions(sofa).forEach((seat,i) => {
          spots.push([seat, sofa.x+(i ? sofa.w-0.16 : 0.16), 0.72, sofa.z+0.74]);
        });
      }
      const lights = new THREE.InstancedMesh(new THREE.BoxGeometry(.145,.04,.145),
        new THREE.MeshBasicMaterial(), spots.length);
      const free = new THREE.Color(0x78e1be), busy = new THREE.Color(0xffab71);
      spots.forEach(([,x,y,z],i) => {
        lights.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,y,z));
        lights.setColorAt(i,free);
      });
      this.scene.add(lights);
      this.refreshSeats = () => {
        const me = this.localPlayer.position;
        spots.forEach(([seat],i) => {
          const taken = Math.hypot(me.x-seat.seatX,me.z-seat.seatZ)<1 ||
            this.playerBlocks(seat.seatX,seat.seatZ+0.06);
          if (spots[i].taken === taken) return;
          spots[i].taken = taken;
          lights.setColorAt(i,taken ? busy : free);
          lights.instanceColor.needsUpdate = true;
        });
      };
    }

    cushions(sofa) {
      return [-1,1].map(side => ({...sofa, seatX:sofa.seatX+side*cafeLayout.cushion}));
    }

    // Include both network destinations and interpolating models in contact tests.
    playerBlocks(x,z,fromX=x,fromZ=z) {
      for (const r of this.remotePlayers.values()) {
        const p = r.mesh.position;
        if (this.contact(fromX,fromZ,x,z,r.targetX,r.targetZ) ||
            this.contact(fromX,fromZ,x,z,p.x,p.z)) return true;
      }
      return false;
    }

    contact(ax,az,x,z,px,pz) {
      // Allow separating movement if interpolation or pixel rounding introduced contact.
      if ((x!==ax || z!==az) && (ax-px)*(x-ax)+(az-pz)*(z-az)>=0) return false;
      return cafeLayout.blocked(ax,az,x,z,px,pz);
    }

    chooseSeat(target, tapX) {
      const options = target.kind === 'sofa' ? this.cushions(target) : [target];
      if (tapX > target.seatX) options.reverse();
      const seat = options.find(s => !this.playerBlocks(s.seatX,s.seatZ+0.06));
      if (!seat) {
        window.CAFE_UI?.toast?.(target.kind === 'sofa' ? 'Both cushions are taken.' : 'That desk is occupied.');
        return;
      }
      this.standUpIfSitting();
      this.pendingSeat = seat;
      this.setMoveTarget(seat.seatX,seat.seatZ);
    }

    // Decorative friends yield to people. Never displace a real player for a buddy.
    arrangeBuddies() {
      const me = this.localPlayer.position;
      const busy = (x,z) => Math.hypot(me.x-x,me.z-z)<1 || this.playerBlocks(x,z);
      if (this.gauriNpc) {
        this.gauriNpc.visible = this.showGauri && !busy(this.spawnPos.x,this.spawnPos.z);
        if (this.gauriNpc.userData.labelEl.hidden === this.gauriNpc.visible) {
          this.gauriNpc.userData.labelEl.hidden = !this.gauriNpc.visible;
        }
      }
      const taken = new Set();
      let index = 0;
      for (const b of this.friendBuddies.values()) {
        const available = s => !taken.has(s) && !busy(s.seatX,s.seatZ+0.06);
        const group = this.groupSessionActive && this.groupSeats[index++];
        const seat = (group && available(group) && group) ||
          this.buddySeats.find(s => s.name===b.seatName && available(s)) ||
          this.buddySeats.find(available);
        b.mesh.visible = !!seat;
        if (b.labelEl.hidden === !!seat) b.labelEl.hidden = !seat;
        if (!seat) continue;
        taken.add(seat);
        if (b.displaySeat === seat) continue;
        b.displaySeat = seat;
        const sofa = seat.kind==='sofa';
        b.mesh.position.set(seat.seatX,0,seat.seatZ+0.06);
        b.mesh.rotation.y = seat.rotY ?? (sofa ? 0 : Math.PI);
        b.sitState = sofa ? 'sit-sofa' : 'sit-desk';
        b.hit.userData.label = b.name + ' · ' + seat.name;
      }
    }

    cabinLayer(mesh, seat) {
      const inside = seat === 'Meeting cabin';
      if (mesh.userData.inCabin === inside) return;
      mesh.userData.inCabin = inside;
      mesh.traverse(obj => inside ? obj.layers.enable(1) : obj.layers.disable(1));
    }

    restorePosition(player) {
      this.cabinLayer(this.localPlayer,player.activeDeskName);
      this.pendingSeat = this.moveTarget = null;
      this.targetRing.visible = false;
      this.localPlayer.position.set(player.x / TILE, 0, player.y / TILE);
      this.wasMoving = false;
      this.isSitting = player.isSitting;
      if (this.isSitting) this.localPlayer.rotation.y = player.facing === 'down' ? 0 : Math.PI;
      window.CAFE_UI?.seated?.(this.isSitting);
      this.sitMode = player.sitMode;
      this.activeDeskName = player.activeDeskName;
      this.facing = player.facing;
    }

    standUpIfSitting() {
      if (!this.isSitting) return;
      this.isSitting = false;
      window.CAFE_UI?.seated?.(false);
      this.sitMode = null;
      this.activeDeskName = null;
      this.emitMoveState(false, true);
    }

    sitAtSeat(seat) {
      if (this.playerBlocks(seat.seatX,seat.seatZ+0.06)) {
        window.CAFE_UI?.toast?.('Someone just took that seat.');
        return;
      }
      this.moveTarget = null;
      this.targetRing.visible = false;
      this.isSitting = true;
      window.CAFE_UI?.seated?.(true);
      this.activeDeskName = seat.name;

      if (seat.kind === 'sofa') {
        this.sitMode = 'sofa';
        this.facing = 'down';
        this.localPlayer.position.set(seat.seatX, 0, seat.seatZ + 0.08);
        this.localPlayer.rotation.y = 0; // face forward +Z
        this.showFloatingNote(seat.seatX, 2.0, seat.seatZ, 'Relaxing on sofa~', '#f29cb8');
      } else {
        this.sitMode = 'desk';
        this.facing = 'up';
        this.localPlayer.position.set(seat.seatX, 0, seat.seatZ + 0.06);
        this.localPlayer.rotation.y = Math.PI; // face monitor -Z
        this.showFloatingNote(seat.seatX, 2.0, seat.seatZ, 'Studying at desk...', '#7ad7f0');
      }
      this.emitMoveState(false, true);
    }

    walkToDesk(deskName) {
      const desk = this.desks.find((d) => d.name === deskName);
      if (!desk) return;
      this.chooseSeat(desk);
    }

    setMoveTarget(wx, wz) {
      const start = this.localPlayer.position;
      // A tap next to a wall should finish on the reachable side of the margin.
      wx = cafeLayout.slideX(Math.floor(wx) + 0.5, wx, wz);
      wz = cafeLayout.slideZ(Math.floor(wz) + 0.5, wz, wx);
      let grid = this.collisionGrid;
      if (this.remotePlayers.size) {
        grid = grid.map(row => row.slice());
        for (const {targetX:x,targetZ:z} of this.remotePlayers.values()) {
          for (let i=Math.floor(x)-1;i<=Math.floor(x)+1;i++)
            for (let j=Math.floor(z)-1;j<=Math.floor(z)+1;j++)
              // Keep a turning margin for interpolated positions near other guests.
              if (grid[j] && Math.hypot(i+0.5-x,j+0.5-z)<1.2) grid[j][i]=true;
        }
        grid[Math.floor(start.z)][Math.floor(start.x)] = false;
        if (this.isWalkable(wx,wz) && !this.playerBlocks(wx,wz)) grid[Math.floor(wz)][Math.floor(wx)] = false;
      }
      this.route = cafeRoute(grid, start, wx, wz);
      // In narrow aisles the extra turning margin may close the only passage.
      if (!this.route.length && grid !== this.collisionGrid && !this.playerBlocks(wx,wz)) {
        this.route = cafeRoute(this.collisionGrid, start, wx, wz);
      }
      this.moveTarget = this.route.shift();
      if (!this.moveTarget) {
        this.pendingSeat = null;
        this.targetRing.visible = false;
        window.CAFE_UI?.toast?.('No clear path. Try a nearby tile.');
        return;
      }
      this.targetRing.position.set(wx, 0.05, wz);
      this.targetRing.visible = true;
    }

    tossPebble() {
      if (!this.pondRect || !this.localPlayer || this.pebble) return;
      const { x, z, w, h } = this.pondRect;
      const end = new THREE.Vector3(x + w * 0.5, 0, z + h * 0.56);
      if (this.reducedMotion) {
        this.spawnWaterRipple(end.x, end.z);
        this.showSpeechBubble('Splash! 💦');
        return;
      }
      const start = this.localPlayer.position.clone();
      start.y = 1.1;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2),
        new THREE.MeshBasicMaterial({ color: 0xffcc85 }));
      mesh.position.copy(start);
      this.scene.add(mesh);
      this.pebble = { mesh, start, end, age: 0 };
    }

    updatePebble(dt) {
      const stone = this.pebble;
      stone.age += dt;
      const t = Math.min(1, stone.age / 1.3);
      stone.mesh.position.lerpVectors(stone.start, stone.end, t);
      stone.mesh.position.y += 13 * t * (1 - t);
      stone.mesh.rotation.x += dt * 8;
      if (t === 1 && stone.mesh.visible) {
        stone.mesh.visible = false;
        this.spawnWaterRipple(stone.end.x, stone.end.z);
        this.showFloatingNote(stone.end.x, 0.6, stone.end.z, 'Splash! 💦');
      }
      if (stone.age >= 2.25) {
        releaseCafeMesh(stone.mesh);
        this.pebble = null;
      }
    }

    spawnWaterRipple(wx, wz) {
      const geo = new THREE.RingGeometry(0.1, 0.2, 20);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0x7bd3d9, transparent: true, opacity: 0.95, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(wx, -0.03, wz);
      this.scene.add(mesh);
      this.ripples.push({ mesh, age: 0, maxAge: 0.85, boom: false });
    }

    spawnBoomEffect(wx, wz) {
      const geo = new THREE.RingGeometry(0.2, 0.45, 20);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0xd94f3d, transparent: true, opacity: 1, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(wx, 0.25, wz);
      this.scene.add(mesh);
      this.ripples.push({ mesh, age: 0, maxAge: 0.45, boom: true });
      this.showFloatingNote(wx, 2.2, wz, 'BOOM! 💥', '#ffb703');
    }

    showFloatingNote(wx, wy, wz, text, color = '#f5ebd6') {
      const el = document.createElement('div');
      el.className = 'world-float';
      el.style.color = color;
      el.textContent = text;
      this.labelsOverlay.appendChild(el);
      this.floatingLabels.push({ el, pos: new THREE.Vector3(wx, wy, wz), age: 0, maxAge: 1.2 });
    }

    showSpeechBubble(text, ownerId = 'local') {
      const key = ownerId || 'local';
      const prev = this.speechBubbles.get(key);
      if (prev) {
        prev.el.remove();
        clearTimeout(prev.timeout);
        this.speechBubbles.delete(key);
      }

      const el = document.createElement('div');
      el.className = 'world-bubble';
      el.textContent = text;
      this.labelsOverlay.appendChild(el);

      const timeout = setTimeout(() => {
        const cur = this.speechBubbles.get(key);
        if (cur) {
          cur.el.remove();
          this.speechBubbles.delete(key);
        }
      }, window.CAFE_CONFIG.AMBIENT_ANIMS.BUBBLE_DURATION_MS);

      this.speechBubbles.set(key, { el, ownerId: key, timeout });
    }

    celebrateCoffee(message = '+1 ☕ Coffee!') {
      if (this.localPlayer) {
        const p = this.localPlayer.position;
        this.showFloatingNote(p.x, 2.3, p.z, message, '#ffb703');
      }
      this.playCoffeeChime();
    }

    playCoffeeChime() {
      if (this.muted) return;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!this._audioCtx) this._audioCtx = new AudioCtx();
        const ctx = this._audioCtx;
        if (ctx.state === 'suspended') ctx.resume();
        const now = ctx.currentTime;
        [523.25, 659.25, 783.99].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + i * 0.08);
          gain.gain.setValueAtTime(0.06, now + i * 0.08);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.18);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + i * 0.08);
          osc.stop(now + i * 0.08 + 0.19);
        });
      } catch (_e) {
        // ignore
      }
    }

    playBoomSound() {
      if (this.muted) return;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!this._audioCtx) this._audioCtx = new AudioCtx();
        const ctx = this._audioCtx;
        if (ctx.state === 'suspended') ctx.resume();
        const now = ctx.currentTime;

        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.32);
        oscGain.gain.setValueAtTime(0.32, now);
        oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.connect(oscGain);
        oscGain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.35);

        const len = Math.floor(ctx.sampleRate * 0.28);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
        const noise = ctx.createBufferSource();
        noise.buffer = buf;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(520, now);
        filter.frequency.exponentialRampToValueAtTime(90, now + 0.26);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.24, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        noise.connect(filter);
        filter.connect(nGain);
        nGain.connect(ctx.destination);
        noise.start(now);
      } catch (_e) {
        // ignore
      }
    }

    triggerKickOnTarget(explicitTargetId = null) {
      if (!this.localPlayer || performance.now() - this.lastKickAt < 450) return;

      const p = this.localPlayer.position;
      let targetId = explicitTargetId;
      if (!targetId) {
        let best = 4.8;
        this.remotePlayers.forEach((r) => {
          const d = p.distanceTo(r.mesh.position);
          if (d <= best) {
            best = d;
            targetId = r.id;
          }
        });
      }

      if (targetId && window.CAFE_NET?.emitKick) {
        this.lastKickAt = performance.now();
        window.CAFE_NET.emitKick(targetId);
        return;
      }

      // Check nearby Friend Buddies (Divya, Yuri, Michael, JJ) or Gauri NPC
      for (const b of this.friendBuddies.values()) {
        if (b.mesh.visible && p.distanceTo(b.mesh.position) <= 4.8) {
          this.lastKickAt = performance.now();
          this.playBoomSound();
          this.spawnBoomEffect(b.mesh.position.x, b.mesh.position.z);
          this.showFloatingNote(b.mesh.position.x, 2.3, b.mesh.position.z, `${b.name}: Hey!! 😆💥`, '#f29cb8');
          return;
        }
      }

      if (this.gauriNpc && this.gauriNpc.visible && p.distanceTo(this.gauriNpc.position) <= 5.0) {
        this.lastKickAt = performance.now();
        this.playBoomSound();
        this.spawnBoomEffect(this.gauriNpc.position.x, this.gauriNpc.position.z);
        this.showFloatingNote(this.gauriNpc.position.x, 2.3, this.gauriNpc.position.z, 'No kicking the owner! ☕💥', '#f29cb8');
        return;
      }

      this.showFloatingNote(p.x, 2.1, p.z, 'Walk near a friend to kick!', '#bfb29c');
    }

    handleKickEvent(event, mySocketId) {
      if (!event) return;
      const isMe = event.targetId === mySocketId;
      const targetMesh = isMe ? this.localPlayer : this.remotePlayers.get(event.targetId)?.mesh;
      if (!targetMesh) return;

      this.playBoomSound();
      this.spawnBoomEffect(targetMesh.position.x, targetMesh.position.z);

      const stepX = (event.dx || 1) * 1.6;
      const stepZ = (event.dy || 0) * 1.6;
      const candX = targetMesh.position.x + stepX;
      const candZ = targetMesh.position.z + stepZ;

      if (isMe) {
        this.standUpIfSitting();
        this.moveTarget = null;
        this.targetRing.visible = false;
        if (this.isWalkable(candX, candZ) && !this.playerBlocks(candX,candZ,targetMesh.position.x,targetMesh.position.z)) {
          this.localPlayer.position.set(candX, 0, candZ);
        }
        this.emitMoveState(false, true);
      }
    }

    // -------------------------------------------------------------------------
    // Toolbar Toggles
    // -------------------------------------------------------------------------
    toggleOverviewMode() {
      this.overviewMode = !this.overviewMode;
      this.labelsOverlay.classList.toggle('overview', this.overviewMode);
      this.scene.fog.density = this.overviewMode ? .004 : .016;
      if (this.overviewMode) {
        this.followZoom = this.zoomGoal;
        this.followPitch = this.pitchGoal;
        this.zoomGoal = Math.min(149, Math.max(55, 72 / this.camera.aspect));
        this.pitchGoal = 1.28;
      } else {
        this.zoomGoal = this.followZoom;
        this.pitchGoal = this.followPitch;
      }
      return this.overviewMode;
    }

    toggleBoundsOverlay() {
      this.boundsVisible = !this.boundsVisible;
      this.boundBoxesGroup.visible = this.boundsVisible;
      return this.boundsVisible;
    }

    toggleNightMode() {
      this.nightMode = !this.nightMode;
      if (this.nightMode) {
        this.scene.fog.color.setHex(0x191638);
        this.ambientLight.intensity = 1.04;
        this.ambientLight.color.setHex(0xffd1b0);
        this.dirLight.intensity = 0.75;
        this.dirLight.color.setHex(0xc7d2fe);
      } else {
        this.scene.fog.color.setHex(0x3a4a6e);
        this.ambientLight.intensity = 1.2;
        this.ambientLight.color.setHex(0xfff1d6);
        this.dirLight.intensity = 1.35;
        this.dirLight.color.setHex(0xfff4d6);
      }
      this.deskLights.forEach((l) => (l.intensity = this.nightMode ? 2.4 : 0.25));
      this.lanternLights.forEach((l) => (l.baseIntensity = this.nightMode ? 3 : 0.35));
      this.fireflies.forEach((f) => (f.dot.visible = this.nightMode));
      this.atmosphere.lighting(this.nightMode);
      return this.nightMode;
    }

    emitMoveState(isMoving, force = false) {
      if (this.cabinView || !this.localPlayer || !window.CAFE_NET?.emitMove) return;
      const now = performance.now();
      if (!force && now - this.lastMoveEmit < 55) return;
      this.lastMoveEmit = now;

      window.CAFE_NET.emitMove({
        x: Math.floor(this.localPlayer.position.x * TILE * 16) / 16,
        y: Math.floor(this.localPlayer.position.z * TILE * 16) / 16,
        facing: this.facing,
        isMoving,
        isSitting: this.isSitting,
        sitMode: this.sitMode,
        activeDeskName: this.activeDeskName
      });
    }

    // -------------------------------------------------------------------------
    // Input & Camera Controls
    // -------------------------------------------------------------------------
    bindEvents() {
      const dom = this.renderer.domElement;
      dom.addEventListener('contextmenu', (e) => e.preventDefault());

      window.addEventListener('resize', () => {
        const w = this.container.clientWidth || window.innerWidth;
        const h = this.container.clientHeight || window.innerHeight;
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        if (this.overviewMode) this.zoomGoal = Math.min(149, Math.max(55, 72 / this.camera.aspect));
        this.renderer.setSize(w, h);
      });

      window.addEventListener('keydown', (e) => {
        if (window.CAFE_UI?.isTyping?.()) return;
        const code = e.code;
        this.keys[code] = true;

        if (code === 'KeyE') {
          if (this.isSitting) {
            this.standUpIfSitting();
          } else if (this.localPlayer) {
            const p = this.localPlayer.position;
            const allSeats = [...this.desks, ...this.sofas];
            const near = allSeats.find((s) => Math.hypot(p.x - s.seatX, p.z - s.seatZ) <= 2.4);
            if (near) this.chooseSeat(near,p.x);
            else if (Math.hypot(p.x-cafeLayout.cx,p.z-cafeLayout.cz)<3.7) window.CAFE_UI.openCabin();
          }
        } else if (code === 'KeyK') {
          this.triggerKickOnTarget();
        }
      });

      window.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
      });

      const hover = e => {
        const hit = this.raycastFromPointer(e);
        if (!hit) {
          this.hoverRing.visible = false;
          return;
        }

        const pt = hit.point;
        const tx = Math.floor(pt.x);
        const tz = Math.floor(pt.z);
        const walkable = this.isWalkable(pt.x, pt.z);
        let infoLabel = hit.object.userData?.label || (walkable ? 'Walkable Cafe Floor' : 'Obstacle');

        const {sofa,desk} = hit.object.userData;
        if (sofa) {
          const free = this.cushions(sofa).filter(s => !this.playerBlocks(s.seatX,s.seatZ+0.06)).length;
          infoLabel = sofa.name + (free ? ' · ' + free + (free===1 ? ' place free' : ' places free') : ' · Full');
        }
        if (desk && this.playerBlocks(desk.seatX,desk.seatZ+0.06)) infoLabel = desk.name + ' · Occupied';
        this.hoverRing.position.set(tx + 0.5, 0.04, tz + 0.5);
        this.hoverRing.material.color.setHex(walkable ? 0x52b788 : 0xf4a261);
        this.hoverRing.visible = true;

        if (window.CAFE_UI?.onHoverZone) {
          window.CAFE_UI.onHoverZone({ label: infoLabel, walkable, tx, ty: tz });
        }
      };
      bindCafeJoystick(document.getElementById('walk-pad'), this);
      bindCafePointers(dom, this, e => {
        const hit = this.raycastFromPointer(e);
        if (!hit) return;

        const ud = hit.object.userData || {};
        if (ud.kind === 'cabin') return window.CAFE_UI.openCabin();
        if (ud.kind === 'library') return window.CAFE_UI.openStudy('Library');
        if (ud.kind === 'gauri-npc') return window.CAFE_UI.openStudy('Gauri');
        if (ud.kind === 'pond') {
          this.spawnWaterRipple(hit.point.x, hit.point.z);
          return;
        }
        if (ud.kind === 'cat') {
          this.showFloatingNote(ud.cat.position.x, 1.3, ud.cat.position.z, 'meow~ ♪', '#ffd166');
          return;
        }
        if (ud.kind === 'lantern') {
          ud.light.intensity = 8;
          return;
        }
        if (ud.kind === 'counter') {
          if (window.CAFE_UI?.onCounterInteract) window.CAFE_UI.onCounterInteract();
          return;
        }
        if (ud.kind === 'group-table') {
          this.gatherGroupStudy();
          return;
        }
        if (ud.kind === 'big-screen') {
          if (window.CAFE_UI?.onBigScreenClick) window.CAFE_UI.onBigScreenClick();
          return;
        }
        if (ud.kind === 'buddy' && ud.buddy) {
          if (window.CAFE_UI?.onEditBuddy) window.CAFE_UI.onEditBuddy(ud.buddy.id);
          return;
        }
        if (ud.kind === 'remote') {
          const friend = this.remotePlayers.get(ud.id);
          if (friend?.isSitting) {
            if (friend.activeDeskName === 'Meeting cabin') return window.CAFE_UI.openCabin();
            const sofa = this.sofas.find(s => s.name === friend.activeDeskName);
            if (sofa) return this.chooseSeat(sofa, hit.point.x);
            return window.CAFE_UI.toast(friend.name + ' is studying here.');
          }
          const d = this.localPlayer.position.distanceTo(hit.object.parent.position);
          if (d <= 4.8) this.triggerKickOnTarget(ud.id);
          else {
            this.standUpIfSitting();
            this.setMoveTarget(hit.object.parent.position.x, hit.object.parent.position.z + 0.8);
          }
          return;
        }
        if (ud.kind === 'desk' && ud.desk) {
          this.chooseSeat(ud.desk,hit.point.x);
          if (window.CAFE_UI?.onDeskFocus) window.CAFE_UI.onDeskFocus(ud.desk.name);
          return;
        }
        if (ud.kind === 'sofa' && ud.sofa) {
          this.chooseSeat(ud.sofa,hit.point.x);
          return;
        }

        if (this.isWalkable(hit.point.x, hit.point.z)) {
          this.standUpIfSitting();
          this.pendingSeat = null;
          this.setMoveTarget(hit.point.x, hit.point.z);
        } else {
          this.showFloatingNote(hit.point.x, 1.0, hit.point.z, 'Blocked', '#d94f3d');
        }
      }, hover);
    }

    raycastFromPointer(e) {
      if (this.sideRoom || this.cabinView) return null;
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const hits = this.raycaster.intersectObjects(this.clickables.filter(o => o.parent?.visible !== false), false);
      return hits[0] || null;
    }

    updateCameraTransform() {
      const horiz = Math.cos(this.camPitch) * this.camDist;
      const vert = Math.sin(this.camPitch) * this.camDist;
      this.camera.position.set(
        this.camTarget.x + Math.sin(this.camYaw) * horiz,
        this.camTarget.y + vert,
        this.camTarget.z + Math.cos(this.camYaw) * horiz
      );
      this.camera.lookAt(this.camTarget);
    }

    // -------------------------------------------------------------------------
    // Main 3D Render & Animation Loop
    // -------------------------------------------------------------------------
    animate() {
      requestAnimationFrame(() => this.animate());
      const frameTime = Math.min(.25, this.clock.getDelta());
      const dt = Math.min(.05, frameTime);
      const elapsed = this.clock.elapsedTime;
      if (this.presentingClass || this.hostLoginOpen) return;
      if (this.sideRoom) return this.sideRoom.render(dt,elapsed);
      if (this.pebble) this.updatePebble(dt);
      this.atmosphere?.update(dt, this.raining && !this.reducedMotion);
      const animate = (mesh, state) => window.VoxelAvatar3D.animateAvatar(
        mesh, state, this.reducedMotion ? 0 : elapsed, dt, this.reducedMotion);


      // 1. Koi fish swimming in 3D pond
      this.koiList.forEach((k) => {
        const t = (this.reducedMotion ? 0 : elapsed) * k.speed + k.phase;
        const nx = k.cx + Math.cos(t) * k.rx;
        const nz = k.cz + Math.sin(t) * k.rz;
        const dx = -Math.sin(t) * k.rx * k.speed;
        const dz = Math.cos(t) * k.rz * k.speed;
        k.group.position.set(nx, -0.1, nz);
        k.group.rotation.y = Math.atan2(-dz, dx);
        k.tail.rotation.y = this.reducedMotion ? 0 : Math.sin(elapsed * 12 + k.phase) * 0.45;
      });

      // 2. Flickering lanterns & fireflies
      this.lanternLights.forEach((l) => {
        const target = l.baseIntensity + (this.reducedMotion ? 0 : Math.sin(elapsed * 3.2 + l.phase) * 0.18);
        l.light.intensity = THREE.MathUtils.lerp(l.light.intensity, target, 0.08);
      });

      if (this.nightMode && !this.reducedMotion) {
        this.fireflies.forEach((f) => {
          const t = elapsed * f.speed + f.phase;
          f.dot.position.set(f.bx + Math.cos(t) * 0.8, f.by + Math.sin(t * 1.4) * 0.35, f.bz + Math.sin(t) * 0.8);
          f.dot.material.opacity = 0.35 + 0.55 * Math.abs(Math.sin(t * 1.6));
        });
      }

      // 3. Ripples & Boom rings
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const r = this.ripples[i];
        r.age += dt;
        const p = r.age / r.maxAge;
        if (p >= 1) {
          this.scene.remove(r.mesh);
          r.mesh.geometry.dispose();
          r.mesh.material.dispose();
          this.ripples.splice(i, 1);
        } else {
          const s = 1 + p * (r.boom ? 5.5 : 4.0);
          r.mesh.scale.set(s, s, s);
          r.mesh.material.opacity = 1 - p;
        }
      }

      // 4. Local Player Movement & Sitting
      if (this.localPlayer && !window.CAFE_UI?.isTyping?.()) {
        let remaining = Infinity;
        let vx = this.stick?.x ?? 0;
        let vz = this.stick?.z ?? 0;
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) vx -= 1;
        if (this.keys['KeyD'] || this.keys['ArrowRight']) vx += 1;
        if (this.keys['KeyW'] || this.keys['ArrowUp']) vz -= 1;
        if (this.keys['KeyS'] || this.keys['ArrowDown']) vz += 1;

        // Rotate input relative to camera yaw so WASD always matches screen directions!
        if (vx !== 0 || vz !== 0) {
          this.moveTarget = null;
          this.targetRing.visible = false;
          this.pendingSeat = null;
          this.standUpIfSitting();

          const sinY = Math.sin(this.camYaw);
          const cosY = Math.cos(this.camYaw);
          const rx = vx * cosY + vz * sinY;
          const rz = -vx * sinY + vz * cosY;
          vx = rx;
          vz = rz;
        } else if (this.moveTarget) {
          while (this.route.length && Math.hypot(
            this.moveTarget.x - this.localPlayer.position.x,
            this.moveTarget.z - this.localPlayer.position.z
          ) < 0.01) this.moveTarget = this.route.shift();
          const dx = this.moveTarget.x - this.localPlayer.position.x;
          const dz = this.moveTarget.z - this.localPlayer.position.z;
          const dist = Math.hypot(dx, dz);
          remaining = dist;
          if (!this.route.length && dist < 0.18) {
            const seat = this.pendingSeat;
            this.pendingSeat = null;
            this.moveTarget = null;
            this.targetRing.visible = false;
            if (seat) this.sitAtSeat(seat);
          } else {
            vx = dx / dist;
            vz = dz / dist;
          }
        }

        let movingNow = false;
        if (!this.isSitting && (vx !== 0 || vz !== 0)) {
          const len = Math.hypot(vx, vz) || 1;
          const speed = Math.min(remaining, 6.2 * dt * Math.min(1, len));
          const stepX = (vx / len) * speed;
          const stepZ = (vz / len) * speed;

          const cur = this.localPlayer.position;
          const oldX = cur.x, oldZ = cur.z;
          const nextX = cafeLayout.slideX(oldX, oldX + stepX, oldZ);
          if (this.isWalkable(nextX, oldZ) && !this.playerBlocks(nextX, oldZ, oldX, oldZ)) cur.x = nextX;
          const nextZ = cafeLayout.slideZ(oldZ, oldZ + stepZ, cur.x);
          if (this.isWalkable(cur.x, nextZ) && !this.playerBlocks(cur.x, nextZ, oldX, oldZ)) cur.z = nextZ;

          const dx = cur.x - oldX, dz = cur.z - oldZ;
          movingNow = dx !== 0 || dz !== 0;
          if (movingNow) {
            const turn = Math.atan2(dx, dz) - this.localPlayer.rotation.y;
            this.localPlayer.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) *
              (this.reducedMotion ? 1 : 1 - Math.exp(-18 * dt));
            this.facing = Math.abs(dx) > Math.abs(dz)
              ? (dx < 0 ? 'left' : 'right')
              : (dz < 0 ? 'up' : 'down');
          }
          if (!movingNow && this.moveTarget) {
            this.pendingSeat = this.moveTarget = null;
            this.targetRing.visible = false;
          }
        }

        const animState = this.isSitting
          ? (this.sitMode === 'sofa' ? 'sit-sofa' : 'sit-desk')
          : (movingNow ? 'walk' : 'idle');
        animate(this.localPlayer, animState);

        if (movingNow) this.emitMoveState(true, false);
        else if (this.wasMoving) this.emitMoveState(false, true);
        this.wasMoving = movingNow;
      } else if (this.localPlayer) {
        const animState = this.isSitting ? (this.sitMode === 'sofa' ? 'sit-sofa' : 'sit-desk') : 'idle';
        animate(this.localPlayer, animState);
      }

      if (this.localPlayer && this.buddySeats) {
        this.arrangeBuddies();
        if (!this.cabinView && (!this.nextSeatCheck || elapsed >= this.nextSeatCheck)) {
          this.refreshSeats();
          this.nextSeatCheck = elapsed + 0.2;
        }
      }
      // 5. Animate Gauri NPC, Friend Buddies (Divya, Yuri, Michael, JJ), & Remote Friends
      if (this.gauriNpc && this.gauriNpc.visible) {
        animate(this.gauriNpc, 'idle');
      }

      this.friendBuddies.forEach((b) => {
        if (b.mesh.visible) animate(b.mesh, b.sitState);
      });

      this.remotePlayers.forEach((r) => {
        const dx = r.targetX - r.mesh.position.x;
        const dz = r.targetZ - r.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        r.mesh.position.x = THREE.MathUtils.lerp(r.mesh.position.x, r.targetX, 1 - Math.exp(-16 * dt));
        r.mesh.position.z = THREE.MathUtils.lerp(r.mesh.position.z, r.targetZ, 1 - Math.exp(-16 * dt));

        // Keep full animation close up. A distant standing classmate needs one draw call.
        if (this.remotePlayers.size >= 12 || r.distant) {
          const distance = r.mesh.position.distanceToSquared(this.localPlayer.position);
          const far = this.remotePlayers.size >= 12 && !r.isSitting &&
            (this.overviewMode || distance > (r.distant?.visible ? 25 : 36));
          if (far && !r.distant) {
            r.distant = window.VoxelAvatar3D.createDistantAvatar(r.avatar);
            r.mesh.add(r.distant);
          }
          if (r.distant) {
            r.distant.visible = far;
            r.mesh.userData.rig.bodyRoot.visible = !far;
            r.labelEl.hidden = far;
          }
          if (far) {
            if (dist > 0.04) r.mesh.rotation.y = Math.atan2(dx, dz);
            return;
          }
        }
        if (r.isSitting) {
          r.mesh.rotation.y = r.facing === 'down' ? 0 : Math.PI;
          animate(r.mesh, r.sitMode === 'sofa' ? 'sit-sofa' : 'sit-desk');
        } else if (r.isMoving || dist > 0.08) {
          if (dist > 0.04) r.mesh.rotation.y = Math.atan2(dx, dz);
          animate(r.mesh, 'walk');
        } else {
          animate(r.mesh, 'idle');
        }
      });

      // 6. Smooth Follow Camera
      if (this.cabinView) {
        const ease = this.reducedMotion ? 1 : 1 - Math.exp(-8 * frameTime);
        this.camTarget.lerp(this.cabin.focus, ease);
        this.camPitch += (0.58-this.camPitch)*ease;
        this.camDist += (Math.max(6.85,6.5/this.camera.aspect)-this.camDist)*ease;
        this.camYaw += Math.atan2(Math.sin(-this.camYaw),Math.cos(this.camYaw))*ease;
      } else if (this.pebble) {
        this.camTarget.lerp(this.pebble.mesh.position, 1 - Math.exp(-10 * frameTime));
      } else if (this.camTarget && this.localPlayer) {
        const ease = this.reducedMotion ? 1 : 1 - Math.exp(-9 * frameTime);
        const pos = this.localPlayer.position;
        this.camTarget.x += ((this.overviewMode ? 26 : pos.x) - this.camTarget.x) * ease;
        this.camTarget.z += ((this.overviewMode ? 19 : pos.z) - this.camTarget.z) * ease;
        this.camTarget.y += ((this.overviewMode ? 0 : 1.3) - this.camTarget.y) * ease;
        this.camDist += (this.zoomGoal - this.camDist) * ease;
        this.camPitch += (this.pitchGoal - this.camPitch) * ease;
      }
      this.updateCameraTransform();

      // 7. Render 3D Scene + Project Crisp 2D Nametags & Speech Bubbles
      this.renderer.render(this.scene, this.camera);
      this.updateProjectedOverlays(dt);
    }

    projectToScreen(worldVec3) {
      const v = worldVec3.clone().project(this.camera);
      if (v.z > 1) return null;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      return {
        x: (v.x * 0.5 + 0.5) * w,
        y: (-v.y * 0.5 + 0.5) * h
      };
    }

    placeDomEl(el, posVec3, yOffsetPx = 0) {
      if (!el) return;
      const pt = this.projectToScreen(posVec3);
      if (!pt) {
        el.style.opacity = '0';
        return;
      }
      el.style.opacity = '1';
      el.style.transform = `translate(${Math.round(pt.x)}px, ${Math.round(pt.y + yOffsetPx)}px) translate(-50%, -100%)`;
    }

    updateProjectedOverlays(dt) {
      if (this.localPlayer?.userData?.labelEl) {
        const p = this.localPlayer.position;
        this.placeDomEl(this.localPlayer.userData.labelEl, new THREE.Vector3(p.x, 1.98, p.z));
      }

      if (this.gauriNpc && this.gauriNpc.visible && this.gauriNpc.userData.labelEl) {
        const p = this.gauriNpc.position;
        this.placeDomEl(this.gauriNpc.userData.labelEl, new THREE.Vector3(p.x, 1.98, p.z));
      }

      this.friendBuddies.forEach((b) => {
        const p = b.mesh.position;
        this.placeDomEl(b.labelEl, new THREE.Vector3(p.x, 1.72, p.z));
      });

      this.remotePlayers.forEach((r) => {
        if (r.labelEl.hidden) return;
        const p = r.mesh.position;
        this.placeDomEl(r.labelEl, new THREE.Vector3(p.x, 1.98, p.z));
      });

      if (this.ownedDeskBadgeEl && this.ownedDeskPos) {
        this.placeDomEl(this.ownedDeskBadgeEl, this.ownedDeskPos);
      }

      if (this.cabin) this.placeDomEl(this.cabin.label, this.cabin.anchor);
      if (this.groupBadgeEl && this.groupBadgePos) {
        this.placeDomEl(this.groupBadgeEl, this.groupBadgePos);
      }

      this.deskNoteBadges.forEach((entry) => {
        this.placeDomEl(entry.el, entry.pos);
      });

      this.typingBubbles.forEach((entry) => {
        const target = this.remotePlayers.get(entry.ownerId)?.mesh;
        if (!target) return;
        const p = target.position;
        this.placeDomEl(entry.el, new THREE.Vector3(p.x, 2.75, p.z));
      });

      this.speechBubbles.forEach((entry) => {
        const target = entry.ownerId === 'local'
          ? this.localPlayer
          : this.remotePlayers.get(entry.ownerId)?.mesh;
        if (!target) return;
        const p = target.position;
        this.placeDomEl(entry.el, new THREE.Vector3(p.x, 2.38, p.z));
      });

      for (let i = this.floatingLabels.length - 1; i >= 0; i--) {
        const fl = this.floatingLabels[i];
        fl.age += dt;
        if (fl.age >= fl.maxAge) {
          fl.el.remove();
          this.floatingLabels.splice(i, 1);
          continue;
        }
        fl.pos.y += dt * 0.65;
        this.placeDomEl(fl.el, fl.pos);
        fl.el.style.opacity = String(1 - fl.age / fl.maxAge);
      }
    }
  }

  function mount(containerEl, labelsOverlayEl) {
    return new Cafe3DEngine(containerEl, labelsOverlayEl);
  }

  return { mount };
})();
