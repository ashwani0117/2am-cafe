/**
 * Global Configuration for "2 A.M." Study Cafe
 * --------------------------------------------
 * Uses a sharp 960x540 canvas with camera zoom (1.75x default) so pixel-art
 * sprites stay crisp while in-world labels, speech bubbles, and UI text
 * render sharp and never look blurry!
 */

window.CAFE_CONFIG = {
  // High-clarity 16:9 canvas so fonts and speech bubbles render razor-sharp
  GAME_WIDTH: 960,
  GAME_HEIGHT: 540,

  // Matches our Tiled map (52 x 38 tiles at 16x16 px)
  TILE_SIZE: 16,
  WORLD_WIDTH: 832,
  WORLD_HEIGHT: 608,

  // Character movement & camera settings
  PLAYER_SPEED: 120,
  CAMERA: {
    DEFAULT_ZOOM: 1.75,
    OVERVIEW_ZOOM: 1.05,
    MIN_ZOOM: 0.9,
    MAX_ZOOM: 3.2,
    FOLLOW_LERP: 0.16
  },

  // ============================================================================
  // SPRITE & ANIMATION CONFIGURATION
  // 5-row x 3-frame spritesheet (96x320):
  //   Row 0: Walk Down | Row 1: Walk Up | Row 2: Walk Left | Row 3: Walk Right
  //   Row 4: Seated Study (frames 12-13) & Seated Sofa Lounge (frame 14)
  // ============================================================================
  SPRITE: {
    KEY: 'gauri',
    SHEET_PATH: 'assets/gauri-sheet.png',
    SINGLE_POSE_PATH: 'assets/gauri.png',
    FRAME_WIDTH: 32,
    FRAME_HEIGHT: 64,
    ANIM_FPS: 8
  },

  AMBIENT_ANIMS: {
    KOI_FPS: 5,
    CAT_FPS: 1.5,
    LANTERN_PULSE_MS: 1800,
    BUBBLE_DURATION_MS: 4500
  },

  PALETTE: {
    INDIGO_DARK: '#0e0c1d',
    INDIGO_NIGHT: '#17142e',
    INDIGO_TRIM: '#262147',
    WOOD_DARK: '#3d271e',
    WOOD_MID: '#54372b',
    WOOD_LIGHT: '#6b4738',
    LANTERN_ORANGE: '#f4a261',
    LANTERN_GLOW: '#ffb703',
    LOTUS_PINK: '#f29cb8',
    KOI_RED: '#d94f3d',
    CREAM: '#f5ebd6',
    MUTED_CREAM: '#bfb29c'
  }
};
