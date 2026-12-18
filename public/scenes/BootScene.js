/**
 * BootScene
 * ---------
 * Preloads the Tiled cafe map, pixel-art tileset, ambient koi/cat sprites,
 * and Gauri's 4-direction character spritesheet.
 */

class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload() {
    const { GAME_WIDTH, GAME_HEIGHT, SPRITE, PALETTE } = window.CAFE_CONFIG;

    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;

    this.add
      .text(cx, cy - 18, '2 A.M. — Setting up the cafe...', {
        fontFamily: '"Pixelify Sans", monospace',
        fontSize: '14px',
        color: PALETTE.CREAM
      })
      .setOrigin(0.5);

    const barBg = this.add.rectangle(cx, cy + 4, 164, 10, 0x262147).setStrokeStyle(1, 0xf4a261);
    const barFill = this.add.rectangle(cx - 80, cy + 4, 0, 6, 0xf4a261).setOrigin(0, 0.5);

    this.load.on('progress', (value) => {
      barFill.width = Math.round(160 * value);
    });

    // 1. Gauri & Friend Preset 5x3 spritesheets (32x64 per frame)
    this.load.spritesheet(SPRITE.KEY, SPRITE.SHEET_PATH, {
      frameWidth: SPRITE.FRAME_WIDTH,
      frameHeight: SPRITE.FRAME_HEIGHT
    });
    ['avatar2', 'avatar3', 'avatar4', 'avatar5'].forEach((key) => {
      this.load.spritesheet(key, `assets/${key}-sheet.png`, {
        frameWidth: SPRITE.FRAME_WIDTH,
        frameHeight: SPRITE.FRAME_HEIGHT
      });
    });

    // 2. Tiled cafe map & tileset (editable in Tiled Map Editor!)
    this.load.image('cafe-tileset', 'assets/cafe-tileset.png');
    this.load.tilemapTiledJSON('cafe-map', 'assets/cafe-map.json');

    // 3. Ambient & desk decoration sprites
    this.load.spritesheet('koi', 'assets/koi-sheet.png', {
      frameWidth: 16,
      frameHeight: 16
    });
    this.load.spritesheet('cat', 'assets/cat-sheet.png', {
      frameWidth: 16,
      frameHeight: 16
    });
    this.load.spritesheet('decor', 'assets/decor-sheet.png', {
      frameWidth: 16,
      frameHeight: 16
    });

    this.load.once('complete', () => {
      barBg.destroy();
      barFill.destroy();
    });
  }

  create() {
    this.scene.start('CafeScene');
    this.scene.launch('UIScene');
  }
}
