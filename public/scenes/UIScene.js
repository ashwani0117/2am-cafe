/**
 * UIScene
 * -------
 * Minimal canvas scene stub — the crisp title badge and live hover zone
 * inspector are rendered as crisp DOM elements in index.html so fonts never
 * blur regardless of Phaser canvas scaling.
 */

class UIScene extends Phaser.Scene {
  constructor() {
    super({ key: 'UIScene' });
  }

  create() {
    this.registry.events.on('changedata-hoverInfo', (_parent, info) => {
      if (window.CAFE_UI && window.CAFE_UI.onHoverZone && info) {
        window.CAFE_UI.onHoverZone(info);
      }
    });
  }
}
