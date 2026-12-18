/**
 * CafeScene
 * ---------
 * Phase 5:
 *  - Loads the Tiled JSON map (`assets/cafe-map.json`) with Ground, PondDecor,
 *    Furniture, Collisions, and interactive Objects.
 *  - Renders the local player using either Gauri's sprite or a custom-built
 *    friend avatar from AvatarBuilder.
 *  - Keeps Gauri behind the counter as an interactive NPC greeter whenever
 *    you join as a custom friend avatar.
 *  - Syncs remote friends in real time over Socket.IO (spawn, custom look,
 *    smooth movement interpolation, sitting at desks, and per-avatar chat bubbles).
 */

class CafeScene extends Phaser.Scene {
  constructor() {
    super({ key: 'CafeScene' });
    this.facing = 'down';
    this.idleFrames = { down: 0, up: 3, left: 6, right: 9 };

    this.moveTarget = null;
    this.pendingSeat = null;
    this.isSitting = false;
    this.sitMode = null; // 'desk' | 'sofa'
    this.activeDeskName = null;

    this.isPanning = false;
    this.overviewMode = false;
    this.boundsVisible = false;

    this.desks = [];
    this.sofas = [];
    this.lanternGlows = [];
    this.koiSprites = [];
    this.deskDecorObjects = [];
    this.deskNoteBadges = [];
    this.ownedDeskName = null;

    this.remotePlayers = new Map();
    this.friendBuddies = new Map();
    this.speechBubbles = new Map();
    this.fireflies = [];
    this.nightMode = true;
    this.nightOverlay = null;
    this.deskLampHalos = [];
    this.lastMoveEmit = 0;
    this.lastKickAt = 0;
    this.wasMovingLastFrame = false;

    this.localTexKey = 'gauri';
    this.localAnimPrefix = 'walk';
    this.counterSpawn = { x: 120, y: 88 };
  }

  create() {
    const { TILE_SIZE, SPRITE, CAMERA, AMBIENT_ANIMS } = window.CAFE_CONFIG;

    // 1. Build Tiled Map & Layers
    this.map = this.make.tilemap({ key: 'cafe-map' });
    const tileset = this.map.addTilesetImage('cafe-tileset', 'cafe-tileset');

    this.groundLayer = this.map.createLayer('Ground', tileset, 0, 0);
    this.pondDecorLayer = this.map.createLayer('PondDecor', tileset, 0, 0);
    this.furnitureLayer = this.map.createLayer('Furniture', tileset, 0, 0);
    this.collisionsLayer = this.map.createLayer('Collisions', tileset, 0, 0);

    this.collisionsLayer.setVisible(false);
    this.collisionsLayer.setDepth(500);
    this.collisionsLayer.setCollisionByExclusion([-1, 0]);

    const worldW = this.map.widthInPixels;
    const worldH = this.map.heightInPixels;
    this.physics.world.setBounds(0, 0, worldW, worldH);

    // 2. Parse Interactive Objects from Tiled Object Layer
    let spawnX = 120;
    let spawnY = 88;
    this.pondRect = new Phaser.Geom.Rectangle(544, 160, 208, 272);
    this.counterRect = null;
    this.desks = [];
    this.sofas = [];
    const lanternSpots = [];
    let catSpot = null;

    const objectLayer = this.map.getObjectLayer('Objects');
    if (objectLayer && Array.isArray(objectLayer.objects)) {
      objectLayer.objects.forEach((obj) => {
        if (obj.type === 'spawn') {
          spawnX = obj.x;
          spawnY = obj.y;
        } else if (obj.type === 'pond') {
          this.pondRect = new Phaser.Geom.Rectangle(obj.x, obj.y, obj.width, obj.height);
        } else if (obj.type === 'counter') {
          this.counterRect = new Phaser.Geom.Rectangle(obj.x, obj.y, obj.width, obj.height);
        } else if (obj.type === 'desk') {
          const props = {};
          (obj.properties || []).forEach((p) => {
            props[p.name] = p.value;
          });
          this.desks.push({
            kind: 'desk',
            name: obj.name || 'Study Desk',
            rect: new Phaser.Geom.Rectangle(obj.x, obj.y, obj.width, obj.height + TILE_SIZE),
            seatX: props.seatX ?? obj.x + 8,
            seatY: props.seatY ?? obj.y + 24
          });
        } else if (obj.type === 'sofa') {
          const props = {};
          (obj.properties || []).forEach((p) => {
            props[p.name] = p.value;
          });
          this.sofas.push({
            kind: 'sofa',
            name: obj.name || 'Waiting Sofa',
            rect: new Phaser.Geom.Rectangle(obj.x, obj.y, obj.width, obj.height),
            seatX: props.seatX ?? obj.x + 24,
            seatY: props.seatY ?? obj.y + 8
          });
        } else if (obj.type === 'lantern') {
          lanternSpots.push({ x: obj.x, y: obj.y });
        } else if (obj.type === 'cat') {
          catSpot = { x: obj.x, y: obj.y };
        }
      });
    }
    this.counterSpawn = { x: spawnX, y: spawnY };

    // 3. Ambient Koi Fish, Dock Cat, Flickering Lanterns, Fireflies & Base Preset Walk Anims
    this.createAmbientAnimations(AMBIENT_ANIMS);
    this.createWalkAnimations(SPRITE.KEY, 'walk', SPRITE.ANIM_FPS);
    ['avatar2', 'avatar3', 'avatar4', 'avatar5'].forEach((key) => {
      this.createWalkAnimations(key, `walk-${key}`, SPRITE.ANIM_FPS);
    });
    this.spawnKoiFish();
    if (catSpot) this.spawnDockCat(catSpot.x, catSpot.y);
    this.spawnLanternGlows(lanternSpots, AMBIENT_ANIMS.LANTERN_PULSE_MS);
    this.spawnDeskLampGlows();
    this.createNightOverlay(worldW, worldH);
    this.spawnFireflies();

    // 4. Spawn Gauri NPC behind the counter (visible when playing as a custom friend)
    this.spawnGauriNpc(spawnX, spawnY);

    // 5. Spawn Local Player Avatar (from saved profile or default Gauri)
    const profile = window.CAFE_PROFILE || { name: 'Gauri', avatar: { preset: 'gauri' } };
    const isOwner = profile.avatar?.preset === 'gauri';
    const startX = isOwner ? spawnX : 196;
    const startY = isOwner ? spawnY : 138;

    this.playerShadow = this.add.ellipse(startX, startY + 29, 20, 7, 0x0e0c1d, 0.45);
    this.player = this.physics.add.sprite(startX, startY, SPRITE.KEY, this.idleFrames.down);
    this.player.setCollideWorldBounds(true);
    this.player.body.setSize(14, 12);
    this.player.body.setOffset(9, SPRITE.FRAME_HEIGHT - 14);

    this.playerLabel = this.add
      .text(startX, startY + 38, profile.name || 'Gauri', {
        fontFamily: '"Pixelify Sans", monospace',
        fontSize: '10px',
        color: '#ffb703',
        backgroundColor: '#17142e',
        padding: { x: 4, y: 1 }
      })
      .setResolution(2)
      .setOrigin(0.5)
      .setDepth(430);

    this.applyLocalProfile(profile);

    this.physics.add.collider(this.player, this.collisionsLayer, () => {
      if (this.moveTarget && this.player.body.velocity.length() < 8) {
        this.clearMoveTarget();
      }
    });

    // 6. Visual Cursor Hover Selector & Click-to-Walk Target Marker
    this.hoverBox = this.add
      .rectangle(0, 0, TILE_SIZE, TILE_SIZE)
      .setOrigin(0, 0)
      .setStrokeStyle(1, 0xf4a261, 0.85)
      .setFillStyle(0xf4a261, 0.12)
      .setDepth(450)
      .setVisible(false);

    this.targetMarker = this.add
      .circle(0, 0, 5)
      .setStrokeStyle(1.5, 0xffb703, 0.9)
      .setFillStyle(0xf4a261, 0.25)
      .setDepth(440)
      .setVisible(false);

    // 7. Keyboard & Mouse Inputs
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
      interact: Phaser.Input.Keyboard.KeyCodes.E,
      kick: Phaser.Input.Keyboard.KeyCodes.K,
      space: Phaser.Input.Keyboard.KeyCodes.SPACE
    });

    this.input.mouse.disableContextMenu();
    this.setupMouseControls();

    // 8. Camera Follow + Zoom Setup
    const cam = this.cameras.main;
    cam.setBounds(0, 0, worldW, worldH);
    cam.setZoom(CAMERA.DEFAULT_ZOOM);
    cam.startFollow(this.player, true, CAMERA.FOLLOW_LERP, CAMERA.FOLLOW_LERP);
    cam.setRoundPixels(true);

    window.CAFE_SCENE = this;
    if (window.CAFE_STATE) {
      this.syncDeskVisuals(window.CAFE_STATE);
      this.syncDeskNotes(window.CAFE_STATE.notes || []);
      this.syncFriendBuddies(window.CAFE_STATE.friendAvatars || []);
    }
    if (window.CAFE_NET && window.CAFE_NET.onSceneReady) {
      window.CAFE_NET.onSceneReady(this);
    }
  }

  spawnGauriNpc(x, y) {
    this.gauriNpcShadow = this.add.ellipse(x, y + 29, 20, 7, 0x0e0c1d, 0.45);
    this.gauriNpc = this.add
      .sprite(x, y, window.CAFE_CONFIG.SPRITE.KEY, 0)
      .setDepth(100 + y)
      .setInteractive({ useHandCursor: true });

    this.gauriNpcLabel = this.add
      .text(x, y + 38, '★ Gauri (Owner)', {
        fontFamily: '"Pixelify Sans", monospace',
        fontSize: '10px',
        color: '#f29cb8',
        backgroundColor: '#17142e',
        padding: { x: 4, y: 1 }
      })
      .setResolution(2)
      .setOrigin(0.5)
      .setDepth(425);

    this.gauriNpc.on('pointerdown', (pointer) => {
      if (pointer.leftButtonDown() && window.CAFE_UI?.onCounterInteract) {
        window.CAFE_UI.onCounterInteract();
      }
    });
  }

  /**
   * Updates the local player's sprite texture, animation prefix, and nametag.
   */
  applyLocalProfile(profile) {
    if (!this.player || !profile) return;

    const texKey = window.AvatarBuilder.registerPhaserAvatar(this, 'local', profile.avatar);
    this.localTexKey = texKey;
    this.localAnimPrefix = texKey === window.CAFE_CONFIG.SPRITE.KEY ? 'walk' : `walk-${texKey}`;

    this.player.setTexture(this.localTexKey, this.idleFrames[this.facing]);
    if (this.playerLabel) {
      this.playerLabel.setText(profile.name || 'Student');
    }

    // Show Gauri NPC behind the counter whenever the user is playing as a friend
    const isOwnerGauri = profile.avatar?.preset === 'gauri';
    const showNpc = !isOwnerGauri;
    if (this.gauriNpc) this.gauriNpc.setVisible(showNpc);
    if (this.gauriNpcShadow) this.gauriNpcShadow.setVisible(showNpc);
    if (this.gauriNpcLabel) this.gauriNpcLabel.setVisible(showNpc);
  }

  // ---------------------------------------------------------------------------
  // Phase 5: Multiplayer Remote Friends
  // ---------------------------------------------------------------------------
  syncPlayersSnapshot(list, mySocketId) {
    const incomingIds = new Set();
    (list || []).forEach((p) => {
      if (!p || p.id === mySocketId) return;
      incomingIds.add(p.id);
      this.addOrUpdateRemotePlayer(p);
    });

    for (const id of Array.from(this.remotePlayers.keys())) {
      if (!incomingIds.has(id)) {
        this.removeRemotePlayer(id);
      }
    }
  }

  addOrUpdateRemotePlayer(p) {
    if (!p || !p.id) return;

    const texKey = window.AvatarBuilder.registerPhaserAvatar(this, p.id, p.avatar);
    const animPrefix = texKey === window.CAFE_CONFIG.SPRITE.KEY ? 'walk' : `walk-${texKey}`;

    const existing = this.remotePlayers.get(p.id);
    if (existing) {
      existing.name = p.name || 'Friend';
      existing.texKey = texKey;
      existing.animPrefix = animPrefix;
      existing.sprite.setTexture(texKey, this.idleFrames[existing.facing] || 0);
      existing.label.setText(existing.name);
      return;
    }

    const x = Number.isFinite(p.x) ? p.x : 196;
    const y = Number.isFinite(p.y) ? p.y : 138;
    const facing = p.facing || 'down';

    const shadow = this.add.ellipse(x, y + 29, 20, 7, 0x0e0c1d, 0.45);
    const sprite = this.add
      .sprite(x, y, texKey, this.idleFrames[facing] || 0)
      .setDepth(100 + y)
      .setInteractive({ useHandCursor: true });
    sprite.on('pointerdown', (pointer) => {
      if (!pointer.leftButtonDown()) return;
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, sprite.x, sprite.y);
      if (dist <= 78) {
        this.triggerKickOnTarget(p.id);
      } else {
        this.standUpIfSitting();
        this.pendingSitDesk = null;
        this.setMoveTarget(sprite.x, sprite.y + 12);
        this.showFloatingNote(sprite.x, sprite.y - 30, 'Walk closer to kick!', '#f4a261');
      }
    });
    const label = this.add
      .text(x, y + 38, p.name || 'Friend', {
        fontFamily: '"Pixelify Sans", monospace',
        fontSize: '10px',
        color: '#f5ebd6',
        backgroundColor: '#17142e',
        padding: { x: 4, y: 1 }
      })
      .setResolution(2)
      .setOrigin(0.5)
      .setDepth(428);

    this.remotePlayers.set(p.id, {
      id: p.id,
      name: p.name || 'Friend',
      texKey,
      animPrefix,
      sprite,
      shadow,
      label,
      targetX: x,
      targetY: y,
      facing,
      isMoving: Boolean(p.isMoving),
      isSitting: Boolean(p.isSitting),
      sitMode: p.sitMode || 'desk'
    });
  }

  moveRemotePlayer(data) {
    const remote = this.remotePlayers.get(data?.id);
    if (!remote) return;
    if (Number.isFinite(data.x)) remote.targetX = data.x;
    if (Number.isFinite(data.y)) remote.targetY = data.y;
    if (typeof data.facing === 'string') remote.facing = data.facing;
    remote.isMoving = Boolean(data.isMoving);
    remote.isSitting = Boolean(data.isSitting);
    remote.sitMode = data.sitMode || 'desk';
  }

  removeRemotePlayer(id) {
    const remote = this.remotePlayers.get(id);
    if (!remote) return;
    remote.sprite.destroy();
    remote.shadow.destroy();
    remote.label.destroy();
    this.remotePlayers.delete(id);

    const bubble = this.speechBubbles.get(id);
    if (bubble) {
      bubble.container.destroy();
      if (bubble.timer) bubble.timer.remove(false);
      this.speechBubbles.delete(id);
    }
  }

  // ---------------------------------------------------------------------------
  // Ambient Animations & Environment
  // ---------------------------------------------------------------------------
  createAmbientAnimations(animCfg) {
    if (!this.anims.exists('koi-swim-0')) {
      for (let v = 0; v < 3; v++) {
        this.anims.create({
          key: `koi-swim-${v}`,
          frames: [
            { key: 'koi', frame: v * 2 },
            { key: 'koi', frame: v * 2 + 1 }
          ],
          frameRate: animCfg.KOI_FPS,
          repeat: -1
        });
      }
    }

    if (!this.anims.exists('cat-idle')) {
      this.anims.create({
        key: 'cat-idle',
        frames: [
          { key: 'cat', frame: 0 },
          { key: 'cat', frame: 0 },
          { key: 'cat', frame: 1 }
        ],
        frameRate: animCfg.CAT_FPS,
        repeat: -1
      });
    }
  }

  spawnKoiFish() {
    const koiPaths = [
      { cx: 645, cy: 318, rx: 52, ry: 36, speed: 0.55, phase: 0.0, variant: 0 },
      { cx: 675, cy: 268, rx: 40, ry: 24, speed: -0.45, phase: 1.7, variant: 1 },
      { cx: 615, cy: 350, rx: 42, ry: 24, speed: 0.38, phase: 3.1, variant: 2 },
      { cx: 665, cy: 360, rx: 32, ry: 20, speed: -0.62, phase: 4.4, variant: 0 }
    ];

    this.koiSprites = koiPaths.map((p) => {
      const sprite = this.add.sprite(p.cx, p.cy, 'koi', p.variant * 2).setDepth(5);
      sprite.play(`koi-swim-${p.variant}`);
      return { sprite, ...p };
    });
  }

  spawnDockCat(x, y) {
    this.dockCat = this.add.sprite(x, y, 'cat', 0).setDepth(y + 10).setInteractive({ useHandCursor: true });
    this.dockCat.play('cat-idle');
    this.dockCat.on('pointerdown', (pointer) => {
      if (pointer.leftButtonDown()) {
        this.showFloatingNote(this.dockCat.x, this.dockCat.y - 14, 'meow~ ♪', '#ffd166');
      }
    });
  }

  spawnLanternGlows(spots, pulseMs) {
    this.lanternGlows = spots.map((spot, idx) => {
      const halo = this.add
        .circle(spot.x, spot.y, 34, 0xf4a261, 0.22)
        .setDepth(520)
        .setBlendMode(Phaser.BlendModes.ADD);

      this.tweens.add({
        targets: halo,
        scale: { from: 0.92, to: 1.15 },
        alpha: { from: 0.16, to: 0.3 },
        duration: pulseMs + idx * 110,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });

      return { ...spot, halo };
    });
  }

  spawnDeskLampGlows() {
    this.deskLampHalos = this.desks.map((d) => {
      const lx = d.rect.x + d.rect.width - 4;
      const ly = d.rect.y + 4;
      return this.add
        .circle(lx, ly, 26, 0xffb703, 0.14)
        .setDepth(518)
        .setBlendMode(Phaser.BlendModes.ADD);
    });
  }

  createNightOverlay(worldW, worldH) {
    // Deep indigo 2 A.M. atmospheric overlay (toggled smoothly by Night/Day button)
    this.nightOverlay = this.add
      .rectangle(0, 0, worldW, worldH, 0x0b0824, 0.32)
      .setOrigin(0, 0)
      .setDepth(510);
  }

  spawnFireflies() {
    for (let i = 0; i < 14; i++) {
      const bx = Phaser.Math.Between(510, 790);
      const by = Phaser.Math.Between(100, 490);
      const dot = this.add
        .circle(bx, by, 1.5, 0xffd166, 0.75)
        .setDepth(530)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.fireflies.push({
        dot,
        bx,
        by,
        rx: Phaser.Math.Between(6, 18),
        ry: Phaser.Math.Between(6, 14),
        speed: Phaser.Math.FloatBetween(0.6, 1.3),
        phase: Phaser.Math.FloatBetween(0, Math.PI * 2)
      });
    }
  }

  toggleNightMode() {
    this.nightMode = !this.nightMode;
    if (this.nightOverlay) {
      this.tweens.add({
        targets: this.nightOverlay,
        alpha: this.nightMode ? 0.32 : 0.0,
        duration: 420
      });
    }
    this.deskLampHalos.forEach((h) => h.setVisible(this.nightMode));
    this.lanternGlows.forEach((l) => l.halo.setAlpha(this.nightMode ? 0.24 : 0.08));
    this.fireflies.forEach((f) => f.dot.setVisible(this.nightMode));
    return this.nightMode;
  }

  /**
   * Renders persistent custom Friend Avatars (Study Buddies) seated in the cafe.
   */
  syncFriendBuddies(list) {
    this.friendBuddies.forEach((b) => {
      b.sprite.destroy();
      b.shadow.destroy();
      b.label.destroy();
    });
    this.friendBuddies.clear();

    if (!Array.isArray(list)) return;

    const allSeats = [...this.desks, ...this.sofas];
    list.forEach((buddy, idx) => {
      if (!buddy || !buddy.id) return;
      const seat = allSeats.find((s) => s.name === buddy.seatName) || allSeats[idx % allSeats.length];
      if (!seat) return;

      const isSofa = seat.kind === 'sofa';
      const x = seat.seatX;
      const y = isSofa ? seat.seatY - 12 : seat.seatY - 14;
      const texKey = window.AvatarBuilder.registerPhaserAvatar(this, `buddy-${buddy.id}`, buddy.avatar);
      const animPrefix = texKey === window.CAFE_CONFIG.SPRITE.KEY ? 'walk' : `walk-${texKey}`;

      const shadow = this.add.ellipse(x, y + 29, 20, 7, 0x0e0c1d, 0.45);
      const sprite = this.add
        .sprite(x, y, texKey, isSofa ? 14 : 12)
        .setDepth(100 + y)
        .setInteractive({ useHandCursor: true });

      if (!isSofa) {
        sprite.anims.play(`${animPrefix}-sit`, true);
      }

      const label = this.add
        .text(x, y + 38, buddy.name || 'Friend', {
          fontFamily: '"Pixelify Sans", monospace',
          fontSize: '10px',
          color: '#7ad7f0',
          backgroundColor: '#17142e',
          padding: { x: 4, y: 1 }
        })
        .setResolution(2)
        .setOrigin(0.5)
        .setDepth(426);

      sprite.on('pointerdown', (pointer) => {
        if (!pointer.leftButtonDown()) return;
        const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, sprite.x, sprite.y);
        if (dist <= 78 && this.wasd.kick.isDown) {
          this.spawnBoomEffect(sprite.x, sprite.y);
          this.playBoomSound();
          return;
        }
        if (window.CAFE_UI?.onEditBuddy) {
          window.CAFE_UI.onEditBuddy(buddy.id);
        }
      });

      this.friendBuddies.set(buddy.id, { ...buddy, sprite, shadow, label });
    });
  }

  createWalkAnimations(key, prefix, frameRate) {
    if (this.anims.exists(`${prefix}-down`)) return;

    const dirs = [
      { name: `${prefix}-down`, start: 0, end: 2 },
      { name: `${prefix}-up`, start: 3, end: 5 },
      { name: `${prefix}-left`, start: 6, end: 8 },
      { name: `${prefix}-right`, start: 9, end: 11 }
    ];

    dirs.forEach(({ name, start, end }) => {
      this.anims.create({
        key: name,
        frames: [
          { key, frame: start + 1 },
          { key, frame: start },
          { key, frame: end },
          { key, frame: start }
        ],
        frameRate,
        repeat: -1
      });
    });

    // Seated studying animation (Row 4 frames 12 & 13)
    if (!this.anims.exists(`${prefix}-sit`)) {
      this.anims.create({
        key: `${prefix}-sit`,
        frames: [
          { key, frame: 12 },
          { key, frame: 13 }
        ],
        frameRate: 2.5,
        repeat: -1
      });
    }
  }

  setupMouseControls() {
    const { TILE_SIZE, CAMERA } = window.CAFE_CONFIG;
    let dragStartX = 0;
    let dragStartY = 0;
    let camStartX = 0;
    let camStartY = 0;

    this.input.on('pointermove', (pointer) => {
      if (this.isPanning) {
        const cam = this.cameras.main;
        cam.scrollX = camStartX - (pointer.x - dragStartX) / cam.zoom;
        cam.scrollY = camStartY - (pointer.y - dragStartY) / cam.zoom;
        return;
      }

      const worldPt = pointer.positionToCamera(this.cameras.main);
      const tx = Math.floor(worldPt.x / TILE_SIZE);
      const ty = Math.floor(worldPt.y / TILE_SIZE);

      if (tx < 0 || ty < 0 || tx >= this.map.width || ty >= this.map.height) {
        this.hoverBox.setVisible(false);
        return;
      }

      this.hoverBox.setPosition(tx * TILE_SIZE, ty * TILE_SIZE).setVisible(true);

      const zone = this.describePoint(worldPt.x, worldPt.y, tx, ty);
      this.hoverBox.setStrokeStyle(1, zone.walkable ? 0x52b788 : 0xf4a261, 0.9);
      this.hoverBox.setFillStyle(zone.walkable ? 0x52b788 : 0xd94f3d, 0.12);
      this.registry.set('hoverInfo', { ...zone, tx, ty });
    });

    this.input.on('pointerdown', (pointer) => {
      if (document.activeElement && ['chat-input', 'task-title'].includes(document.activeElement.id)) {
        document.activeElement.blur();
      }

      const spacePan = this.wasd.space.isDown && pointer.leftButtonDown();
      if (pointer.rightButtonDown() || pointer.middleButtonDown() || spacePan) {
        const cam = this.cameras.main;
        cam.stopFollow();
        this.overviewMode = false;
        this.isPanning = true;
        dragStartX = pointer.x;
        dragStartY = pointer.y;
        camStartX = cam.scrollX;
        camStartY = cam.scrollY;
        this.registry.set('cameraMode', 'panning');
        return;
      }

      if (!pointer.leftButtonDown()) return;

      const worldPt = pointer.positionToCamera(this.cameras.main);
      const tx = Math.floor(worldPt.x / TILE_SIZE);
      const ty = Math.floor(worldPt.y / TILE_SIZE);
      if (tx < 0 || ty < 0 || tx >= this.map.width || ty >= this.map.height) return;

      if (this.pondRect.contains(worldPt.x, worldPt.y) && !this.isTileWalkable(tx, ty)) {
        this.spawnWaterRipple(worldPt.x, worldPt.y);
        return;
      }

      if (this.counterRect && this.counterRect.contains(worldPt.x, worldPt.y)) {
        if (window.CAFE_UI?.onCounterInteract) {
          window.CAFE_UI.onCounterInteract();
        }
        return;
      }

      const clickedLantern = this.lanternGlows.find(
        (l) => Phaser.Math.Distance.Between(worldPt.x, worldPt.y, l.x, l.y) <= 14
      );
      if (clickedLantern) {
        this.tweens.add({
          targets: clickedLantern.halo,
          scale: 1.65,
          alpha: 0.48,
          duration: 240,
          yoyo: true
        });
        return;
      }

      const clickedDesk = this.desks.find((d) => d.rect.contains(worldPt.x, worldPt.y));
      if (clickedDesk) {
        this.standUpIfSitting();
        this.pendingSeat = clickedDesk;
        this.setMoveTarget(clickedDesk.seatX, clickedDesk.seatY);
        this.resumeFollowIfPanning();
        if (window.CAFE_UI?.onDeskFocus) {
          window.CAFE_UI.onDeskFocus(clickedDesk.name);
        }
        return;
      }

      const clickedSofa = this.sofas.find((s) => s.rect.contains(worldPt.x, worldPt.y));
      if (clickedSofa) {
        this.standUpIfSitting();
        this.pendingSeat = clickedSofa;
        this.setMoveTarget(clickedSofa.seatX, clickedSofa.seatY + 12);
        this.resumeFollowIfPanning();
        return;
      }

      if (this.isTileWalkable(tx, ty)) {
        this.standUpIfSitting();
        this.pendingSeat = null;
        this.setMoveTarget(tx * TILE_SIZE + TILE_SIZE / 2, ty * TILE_SIZE + TILE_SIZE / 2);
        this.resumeFollowIfPanning();
      } else {
        this.showFloatingNote(worldPt.x, worldPt.y - 6, 'Blocked', '#d94f3d');
      }
    });

    this.input.on('pointerup', () => {
      this.isPanning = false;
    });

    this.input.on('wheel', (_pointer, _objs, _dx, deltaY) => {
      const cam = this.cameras.main;
      const nextZoom = Phaser.Math.Clamp(
        cam.zoom - deltaY * 0.001,
        CAMERA.MIN_ZOOM,
        CAMERA.MAX_ZOOM
      );
      cam.setZoom(Number(nextZoom.toFixed(2)));
      this.overviewMode = nextZoom <= CAMERA.OVERVIEW_ZOOM + 0.05;
      this.registry.set('cameraZoom', cam.zoom);
    });
  }

  isTileWalkable(tx, ty) {
    const tile = this.collisionsLayer.getTileAt(tx, ty);
    return !tile || tile.index <= 0;
  }

  describePoint(wx, wy, tx, ty) {
    for (const remote of this.remotePlayers.values()) {
      if (Phaser.Math.Distance.Between(wx, wy, remote.sprite.x, remote.sprite.y) <= 22) {
        return { label: `${remote.name} (Click or K to joke-kick 💥)`, walkable: true };
      }
    }
    if (this.dockCat && Phaser.Math.Distance.Between(wx, wy, this.dockCat.x, this.dockCat.y) <= 14) {
      return { label: 'Dock Cat (Click to pet)', walkable: true };
    }
    const sofa = this.sofas.find((s) => s.rect.contains(wx, wy));
    if (sofa) {
      return { label: `${sofa.name} (Click to sit & relax)`, walkable: true };
    }
    const desk = this.desks.find((d) => d.rect.contains(wx, wy));
    if (desk) {
      const prefix = desk.name === this.ownedDeskName ? '★ Your Desk: ' : '';
      return { label: `${prefix}${desk.name} (Click to sit & share notes)`, walkable: false };
    }
    if (this.counterRect && this.counterRect.contains(wx, wy)) {
      const claimed = this.registry.get('welcomeCoffeeClaimed');
      return {
        label: claimed ? 'Cafe Counter (Espresso Bar)' : 'Cafe Counter (Click for 1st Coffee!)',
        walkable: false
      };
    }
    if (this.pondRect.contains(wx, wy)) {
      if (this.isTileWalkable(tx, ty)) {
        return { label: 'Wooden Pond Dock (Walkable)', walkable: true };
      }
      return { label: 'Koi Pond (Click for ripple)', walkable: false };
    }
    if (!this.isTileWalkable(tx, ty)) {
      return { label: 'Wall / Obstacle', walkable: false };
    }
    const groundTile = this.groundLayer.getTileAt(tx, ty);
    if (groundTile?.index === 8) return { label: 'Tatami Lounge (Walkable)', walkable: true };
    if (groundTile?.index === 7) return { label: 'Wooden Dock (Walkable)', walkable: true };
    if (groundTile?.index === 5 || groundTile?.index === 6) {
      return { label: 'Cafe Wood Floor (Walkable)', walkable: true };
    }
    return { label: 'Garden Path (Walkable)', walkable: true };
  }

  setMoveTarget(x, y) {
    this.moveTarget = { x, y, startedAt: this.time.now };
    this.targetMarker.setPosition(x, y + 20).setVisible(true);
  }

  clearMoveTarget() {
    this.moveTarget = null;
    this.targetMarker.setVisible(false);
  }

  standUpIfSitting() {
    if (!this.isSitting) return;
    this.isSitting = false;
    this.sitMode = null;
    this.activeDeskName = null;
    this.player.anims.stop();
    this.player.setFrame(this.idleFrames[this.facing]);
    this.emitMoveState(false, true);
  }

  sitAtSeat(seat) {
    this.clearMoveTarget();
    this.isSitting = true;
    this.activeDeskName = seat.name;

    if (seat.kind === 'sofa') {
      this.sitMode = 'sofa';
      this.facing = 'down';
      this.player.anims.stop();
      this.player.setFrame(14); // Seated forward lounging pose
      this.player.setVelocity(0, 0);
      this.player.setPosition(seat.seatX, seat.seatY - 12);
      this.showFloatingNote(this.player.x, this.player.y - 34, 'Relaxing on sofa~', '#f29cb8');
    } else {
      this.sitMode = 'desk';
      this.facing = 'up';
      this.player.setVelocity(0, 0);
      this.player.setPosition(seat.seatX, seat.seatY - 14);
      this.player.anims.play(`${this.localAnimPrefix}-sit`, true);
      this.showFloatingNote(this.player.x, this.player.y - 34, 'Studying at desk...', '#7ad7f0');
    }
    this.emitMoveState(false, true);
  }

  /**
   * Draws tiny sticky-note badges on desks that have shared engineering notes.
   */
  syncDeskNotes(notes) {
    this.deskNoteBadges.forEach((b) => b.destroy());
    this.deskNoteBadges = [];
    if (!Array.isArray(notes) || !this.desks.length) return;

    const counts = new Map();
    notes.forEach((n) => {
      counts.set(n.deskName, (counts.get(n.deskName) || 0) + 1);
    });

    this.desks.forEach((desk) => {
      const count = counts.get(desk.name);
      if (!count) return;
      const badge = this.add
        .text(desk.rect.x + desk.rect.width - 2, desk.rect.y - 4, `📝${count}`, {
          fontFamily: '"Pixelify Sans", monospace',
          fontSize: '9px',
          color: '#17142e',
          backgroundColor: '#f29cb8',
          padding: { x: 2, y: 0 }
        })
        .setResolution(2)
        .setOrigin(0.5)
        .setDepth(422);
      this.deskNoteBadges.push(badge);
    });
  }

  syncDeskVisuals(state) {
    if (!state || !this.desks) return;

    this.deskDecorObjects.forEach((obj) => obj.destroy());
    this.deskDecorObjects = [];
    this.ownedDeskName = state.ownedDesk || null;

    const desk = this.desks.find((d) => d.name === state.ownedDesk);
    if (!desk) return;

    const highlight = this.add
      .rectangle(desk.rect.x, desk.rect.y, desk.rect.width, 16)
      .setOrigin(0, 0)
      .setStrokeStyle(1, 0xffb703, 0.8)
      .setFillStyle(0xffb703, 0.08)
      .setDepth(180);
    this.deskDecorObjects.push(highlight);

    const badge = this.add
      .text(desk.rect.x + desk.rect.width / 2, desk.rect.y - 10, '★ My Desk', {
        fontFamily: '"Pixelify Sans", monospace',
        fontSize: '9px',
        color: '#ffb703',
        backgroundColor: '#17142e',
        padding: { x: 3, y: 1 }
      })
      .setOrigin(0.5)
      .setDepth(420);
    this.deskDecorObjects.push(badge);

    const slotPositions = [
      { x: desk.rect.x + 6, y: desk.rect.y + 3 },
      { x: desk.rect.x + 16, y: desk.rect.y + 1 },
      { x: desk.rect.x + 26, y: desk.rect.y + 3 }
    ];

    const catalog = state.decorCatalog || [];
    (state.placedDecor || []).forEach((itemId, slotIdx) => {
      if (!itemId || !slotPositions[slotIdx]) return;
      const item = catalog.find((d) => d.id === itemId);
      if (!item) return;

      const pos = slotPositions[slotIdx];
      const sprite = this.add.sprite(pos.x, pos.y, 'decor', item.frame).setDepth(190 + slotIdx);
      this.deskDecorObjects.push(sprite);

      if (item.id === 'desk-lantern') {
        const glow = this.add
          .circle(pos.x, pos.y, 18, 0xffb703, 0.22)
          .setDepth(185)
          .setBlendMode(Phaser.BlendModes.ADD);
        this.deskDecorObjects.push(glow);
      }
    });
  }

  walkToDesk(deskName) {
    const desk = this.desks.find((d) => d.name === deskName);
    if (!desk) return;
    this.standUpIfSitting();
    this.pendingSeat = desk;
    this.setMoveTarget(desk.seatX, desk.seatY);
    this.resumeFollowIfPanning();
  }

  spawnWaterRipple(x, y) {
    const ring = this.add.circle(x, y, 2).setStrokeStyle(1, 0x76cfd4, 0.9).setDepth(20);
    this.tweens.add({
      targets: ring,
      radius: 14,
      alpha: 0,
      duration: 650,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy()
    });
  }

  showFloatingNote(x, y, message, color = '#f5ebd6') {
    const note = this.add
      .text(Math.round(x), Math.round(y), message, {
        fontFamily: '"Pixelify Sans", monospace',
        fontSize: '10px',
        color,
        backgroundColor: '#17142e',
        padding: { x: 4, y: 2 }
      })
      .setResolution(2)
      .setOrigin(0.5)
      .setDepth(600);

    this.tweens.add({
      targets: note,
      y: note.y - 12,
      alpha: 0,
      duration: 1100,
      ease: 'Sine.easeOut',
      onComplete: () => note.destroy()
    });
  }

  celebrateCoffee(message = '+1 ☕ Coffee!') {
    if (!this.player) return;
    this.showFloatingNote(this.player.x, this.player.y - 36, message, '#ffb703');
    this.playCoffeeChime();
  }

  playCoffeeChime() {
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
    } catch (_err) {
      // Ignore if browser blocks audio before user gesture
    }
  }

  /**
   * Phase 6: Synthesizes a punchy arcade "BOOM!" sound using Web Audio API.
   */
  playBoomSound() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this._audioCtx) this._audioCtx = new AudioCtx();
      const ctx = this._audioCtx;
      if (ctx.state === 'suspended') ctx.resume();

      const now = ctx.currentTime;

      // Low-end thump (150Hz -> 34Hz)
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

      // Filtered white-noise boom burst
      const sampleCount = Math.floor(ctx.sampleRate * 0.28);
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        channel[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / sampleCount, 1.8);
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, now);
      filter.frequency.exponentialRampToValueAtTime(90, now + 0.26);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.24, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(now);
    } catch (_err) {
      // Ignore if audio is blocked
    }
  }

  /**
   * Attempts to joke-kick a specific friend or the nearest friend / NPC.
   */
  triggerKickOnTarget(explicitTargetId = null) {
    if (!this.player || this.time.now - this.lastKickAt < 450) return;

    let targetId = explicitTargetId;
    if (!targetId) {
      let bestDist = 78;
      this.remotePlayers.forEach((remote) => {
        const d = Phaser.Math.Distance.Between(
          this.player.x,
          this.player.y,
          remote.sprite.x,
          remote.sprite.y
        );
        if (d <= bestDist) {
          bestDist = d;
          targetId = remote.id;
        }
      });
    }

    if (targetId) {
      this.lastKickAt = this.time.now;
      if (window.CAFE_NET?.emitKick) {
        window.CAFE_NET.emitKick(targetId);
      }
      return;
    }

    // Playful fallback when near Gauri NPC solo
    if (this.gauriNpc && this.gauriNpc.visible) {
      const distNpc = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        this.gauriNpc.x,
        this.gauriNpc.y
      );
      if (distNpc <= 82) {
        this.lastKickAt = this.time.now;
        this.spawnBoomEffect(this.gauriNpc.x, this.gauriNpc.y);
        this.playBoomSound();
        this.cameras.main.shake(110, 0.006);
        this.showFloatingNote(this.gauriNpc.x, this.gauriNpc.y - 36, 'Hey! No kicking the owner! ☕💥', '#f29cb8');
        return;
      }
    }

    this.showFloatingNote(this.player.x, this.player.y - 34, 'Stand near a friend to kick!', '#bfb29c');
  }

  spawnBoomEffect(x, y) {
    const outer = this.add.circle(x, y + 6, 4).setStrokeStyle(2, 0xd94f3d, 0.95).setDepth(620);
    const inner = this.add.circle(x, y + 6, 2, 0xffb703, 0.6).setDepth(619);

    this.tweens.add({
      targets: outer,
      radius: 28,
      alpha: 0,
      duration: 380,
      ease: 'Cubic.easeOut',
      onComplete: () => outer.destroy()
    });
    this.tweens.add({
      targets: inner,
      radius: 18,
      alpha: 0,
      duration: 280,
      ease: 'Cubic.easeOut',
      onComplete: () => inner.destroy()
    });
    this.showFloatingNote(x, y - 24, 'BOOM! 💥', '#ffb703');
  }

  handleKickEvent(event, mySocketId) {
    if (!event) return;
    const isMeTarget = event.targetId === mySocketId;
    const targetSprite = isMeTarget
      ? this.player
      : this.remotePlayers.get(event.targetId)?.sprite;

    if (!targetSprite) return;

    this.playBoomSound();
    this.spawnBoomEffect(targetSprite.x, targetSprite.y);
    this.cameras.main.shake(130, 0.007);

    targetSprite.setTint(0xff9b85);
    this.time.delayedCall(220, () => {
      if (targetSprite && targetSprite.scene) targetSprite.clearTint();
    });

    // Safe knockback inside walkable tiles
    const stepX = (event.dx || 1) * 28;
    const stepY = (event.dy || 0) * 28;
    const { TILE_SIZE } = window.CAFE_CONFIG;

    if (isMeTarget) {
      this.standUpIfSitting();
      this.clearMoveTarget();
      const candX = targetSprite.x + stepX;
      const candY = targetSprite.y + stepY;
      const tx = Math.floor(candX / TILE_SIZE);
      const ty = Math.floor((candY + 22) / TILE_SIZE);
      if (this.isTileWalkable(tx, ty)) {
        this.player.setPosition(candX, candY);
      }
      this.emitMoveState(false, true);
    } else {
      const remote = this.remotePlayers.get(event.targetId);
      if (remote) {
        const candX = remote.targetX + stepX;
        const candY = remote.targetY + stepY;
        const tx = Math.floor(candX / TILE_SIZE);
        const ty = Math.floor((candY + 22) / TILE_SIZE);
        if (this.isTileWalkable(tx, ty)) {
          remote.targetX = candX;
          remote.targetY = candY;
        }
      }
    }
  }

  /**
   * Displays an overhead pixel-art speech bubble for either the local player
   * or a remote friend (by socket ID).
   */
  showSpeechBubble(text, ownerId = 'local') {
    let targetSprite = this.player;
    if (ownerId && ownerId !== 'local' && this.remotePlayers.has(ownerId)) {
      targetSprite = this.remotePlayers.get(ownerId).sprite;
    }
    if (!targetSprite) return;

    const key = ownerId || 'local';
    const prev = this.speechBubbles.get(key);
    if (prev) {
      prev.container.destroy();
      if (prev.timer) prev.timer.remove(false);
      this.speechBubbles.delete(key);
    }

    const label = this.add
      .text(0, 0, text, {
        fontFamily: '"Pixelify Sans", monospace',
        fontSize: '10px',
        color: '#17142e',
        wordWrap: { width: 150, useAdvancedWrap: true },
        align: 'center'
      })
      .setResolution(2)
      .setOrigin(0.5);

    const w = Math.max(28, Math.ceil(label.width + 12));
    const h = Math.max(18, Math.ceil(label.height + 8));

    const bg = this.add.graphics();
    bg.fillStyle(0xf5ebd6, 0.96);
    bg.lineStyle(1.5, 0x17142e, 1);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 4);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 4);
    bg.fillTriangle(-4, h / 2 - 1, 4, h / 2 - 1, 0, h / 2 + 5);
    bg.lineBetween(-4, h / 2, 0, h / 2 + 5);
    bg.lineBetween(4, h / 2, 0, h / 2 + 5);

    const container = this.add
      .container(Math.round(targetSprite.x), Math.round(targetSprite.y - 44), [bg, label])
      .setDepth(650);

    const duration = window.CAFE_CONFIG.AMBIENT_ANIMS.BUBBLE_DURATION_MS;
    const timer = this.time.delayedCall(duration, () => {
      const entry = this.speechBubbles.get(key);
      if (!entry) return;
      this.tweens.add({
        targets: entry.container,
        alpha: 0,
        duration: 300,
        onComplete: () => {
          entry.container.destroy();
          this.speechBubbles.delete(key);
        }
      });
    });

    this.speechBubbles.set(key, { container, targetSprite, timer });
  }

  emitMoveState(isMoving, force = false) {
    if (!this.player || !window.CAFE_NET?.emitMove) return;
    const now = this.time.now;
    if (!force && now - this.lastMoveEmit < 55) return;
    this.lastMoveEmit = now;

    window.CAFE_NET.emitMove({
      x: Math.round(this.player.x),
      y: Math.round(this.player.y),
      facing: this.facing,
      isMoving,
      isSitting: this.isSitting,
      sitMode: this.sitMode,
      activeDeskName: this.activeDeskName
    });
  }

  resumeFollowIfPanning() {
    if (this.overviewMode) return;
    const cam = this.cameras.main;
    const { CAMERA } = window.CAFE_CONFIG;
    cam.startFollow(this.player, true, CAMERA.FOLLOW_LERP, CAMERA.FOLLOW_LERP);
    this.registry.set('cameraMode', 'follow');
  }

  toggleOverviewMode() {
    const cam = this.cameras.main;
    const { CAMERA } = window.CAFE_CONFIG;
    this.overviewMode = !this.overviewMode;

    if (this.overviewMode) {
      cam.stopFollow();
      cam.setZoom(CAMERA.OVERVIEW_ZOOM);
      cam.centerOn(this.map.widthInPixels / 2, this.map.heightInPixels / 2);
      this.registry.set('cameraMode', 'overview');
    } else {
      cam.setZoom(CAMERA.DEFAULT_ZOOM);
      cam.startFollow(this.player, true, CAMERA.FOLLOW_LERP, CAMERA.FOLLOW_LERP);
      this.registry.set('cameraMode', 'follow');
    }
    this.registry.set('cameraZoom', cam.zoom);
    return this.overviewMode;
  }

  toggleBoundsOverlay() {
    this.boundsVisible = !this.boundsVisible;
    this.collisionsLayer.setVisible(this.boundsVisible);
    return this.boundsVisible;
  }

  update(time) {
    // 1. Animate swimming koi fish
    this.koiSprites.forEach((k) => {
      const t = time * 0.001 * k.speed + k.phase;
      const nx = k.cx + Math.cos(t) * k.rx;
      const ny = k.cy + Math.sin(t) * k.ry;
      const dx = -Math.sin(t) * k.rx * k.speed;
      k.sprite.setPosition(Math.round(nx), Math.round(ny));
      k.sprite.setFlipX(dx < 0);
    });

    // 1b. Animate 2 A.M. garden fireflies
    if (this.nightMode) {
      this.fireflies.forEach((f) => {
        const t = time * 0.001 * f.speed + f.phase;
        f.dot.setPosition(
          f.bx + Math.cos(t) * f.rx,
          f.by + Math.sin(t * 1.3) * f.ry
        );
        f.dot.setAlpha(0.35 + 0.55 * Math.abs(Math.sin(t * 1.7)));
      });
    }

    // 2. Smoothly interpolate remote multiplayer friends
    this.remotePlayers.forEach((remote) => {
      const nx = Phaser.Math.Linear(remote.sprite.x, remote.targetX, 0.28);
      const ny = Phaser.Math.Linear(remote.sprite.y, remote.targetY, 0.28);
      remote.sprite.setPosition(nx, ny);
      remote.sprite.setDepth(100 + ny);
      remote.shadow.setPosition(Math.round(nx), Math.round(ny + 29));
      remote.label.setPosition(Math.round(nx), Math.round(ny + 38));

      const stillGliding = Phaser.Math.Distance.Between(nx, ny, remote.targetX, remote.targetY) > 1.2;
      if (remote.isSitting) {
        if (remote.sitMode === 'sofa') {
          remote.sprite.anims.stop();
          remote.sprite.setFrame(14);
        } else {
          remote.sprite.anims.play(`${remote.animPrefix}-sit`, true);
        }
      } else if (remote.isMoving || stillGliding) {
        remote.sprite.anims.play(`${remote.animPrefix}-${remote.facing}`, true);
      } else {
        remote.sprite.anims.stop();
        remote.sprite.setFrame(this.idleFrames[remote.facing] || 0);
      }
    });

    if (!this.player) return;

    // 3. Local player movement (paused while typing or customizing avatar)
    const isTyping = Boolean(window.CAFE_UI && window.CAFE_UI.isTyping());
    const speed = window.CAFE_CONFIG.PLAYER_SPEED;

    let vx = 0;
    let vy = 0;

    if (!isTyping) {
      const left = this.cursors.left.isDown || this.wasd.left.isDown;
      const right = this.cursors.right.isDown || this.wasd.right.isDown;
      const up = this.cursors.up.isDown || this.wasd.up.isDown;
      const down = this.cursors.down.isDown || this.wasd.down.isDown;

      if (left) vx -= 1;
      if (right) vx += 1;
      if (up) vy -= 1;
      if (down) vy += 1;

      if (vx !== 0 || vy !== 0) {
        this.clearMoveTarget();
        this.pendingSeat = null;
        this.standUpIfSitting();
        this.resumeFollowIfPanning();
      }

      if (Phaser.Input.Keyboard.JustDown(this.wasd.interact)) {
        if (this.isSitting) {
          this.standUpIfSitting();
        } else {
          const allSeats = [...this.desks, ...this.sofas];
          const nearbySeat = allSeats.find(
            (s) => Phaser.Math.Distance.Between(this.player.x, this.player.y + 18, s.seatX, s.seatY) <= 36
          );
          if (nearbySeat) {
            this.sitAtSeat(nearbySeat);
          }
        }
      }

      if (Phaser.Input.Keyboard.JustDown(this.wasd.kick)) {
        this.triggerKickOnTarget();
      }
    }

    if (vx === 0 && vy === 0 && this.moveTarget) {
      const feetY = this.player.y + 22;
      const dx = this.moveTarget.x - this.player.x;
      const dy = this.moveTarget.y - feetY;
      const dist = Math.hypot(dx, dy);

      if (dist <= 5) {
        const seatToUse = this.pendingSeat;
        this.pendingSeat = null;
        this.clearMoveTarget();
        if (seatToUse) {
          this.sitAtSeat(seatToUse);
        }
      } else if (time - this.moveTarget.startedAt > 5500) {
        this.pendingSeat = null;
        this.clearMoveTarget();
      } else {
        vx = dx / dist;
        vy = dy / dist;
      }
    }

    let isMovingNow = false;
    if (!this.isSitting) {
      this.player.setVelocity(vx, vy);

      if (vx !== 0 || vy !== 0) {
        isMovingNow = true;
        this.player.body.velocity.normalize().scale(speed);
        if (Math.abs(vx) > Math.abs(vy)) {
          this.facing = vx < 0 ? 'left' : 'right';
        } else {
          this.facing = vy < 0 ? 'up' : 'down';
        }
        this.player.anims.play(`${this.localAnimPrefix}-${this.facing}`, true);
      } else {
        this.player.anims.stop();
        this.player.setFrame(this.idleFrames[this.facing]);
      }
    } else {
      this.player.setVelocity(0, 0);
    }

    if (isMovingNow) {
      this.emitMoveState(true, false);
    } else if (this.wasMovingLastFrame) {
      this.emitMoveState(false, true);
    }
    this.wasMovingLastFrame = isMovingNow;

    // 4. Keep shadow, nametag & all active speech bubbles locked to sprites
    this.playerShadow.setPosition(Math.round(this.player.x), Math.round(this.player.y + 29));
    this.player.setDepth(100 + this.player.y);
    if (this.playerLabel) {
      this.playerLabel.setPosition(Math.round(this.player.x), Math.round(this.player.y + 38));
    }

    this.speechBubbles.forEach((entry) => {
      if (entry.targetSprite && entry.targetSprite.scene) {
        entry.container.setPosition(
          Math.round(entry.targetSprite.x),
          Math.round(entry.targetSprite.y - 44)
        );
      }
    });
  }
}
