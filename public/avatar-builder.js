/**
 * AvatarBuilder — Procedural Pixel-Art 4x3 Sprite Sheet Generator
 * ---------------------------------------------------------------
 * Generates custom 32x64 (96x256 total, 4 directions x 3 frames) student
 * avatars in the browser so every friend joining over Socket.IO can design
 * their own pixel-art character with zero server uploads.
 */

window.AvatarBuilder = (function () {
  const FRAME_W = 32;
  const FRAME_H = 64;

  const HAIR_STYLES = [
    { id: 'long', label: 'Long Wavy' },
    { id: 'short', label: 'Short Fluffy' },
    { id: 'bob', label: 'Cozy Bob' },
    { id: 'bun', label: 'Messy Bun' }
  ];

  const HAIR_COLORS = [
    { id: 'espresso', label: 'Espresso', main: '#4a2c22', dark: '#241410', hi: '#784c3b' },
    { id: 'midnight', label: 'Midnight', main: '#252736', dark: '#11121c', hi: '#464b66' },
    { id: 'chestnut', label: 'Chestnut', main: '#7a4228', dark: '#472214', hi: '#ab633f' },
    { id: 'silver', label: 'Silver', main: '#9aa7b8', dark: '#596373', hi: '#d4dde8' },
    { id: 'sakura', label: 'Sakura', main: '#d47493', dark: '#853c56', hi: '#f2adc4' }
  ];

  const SKIN_TONES = [
    { id: 'fair', label: 'Fair', main: '#e5cfbc', shade: '#b5947d' },
    { id: 'warm', label: 'Warm', main: '#ddb692', shade: '#ad825e' },
    { id: 'tan', label: 'Tan', main: '#c48f66', shade: '#8f603d' },
    { id: 'deep', label: 'Deep', main: '#8c5a3c', shade: '#5e3823' }
  ];

  const TOP_COLORS = [
    { id: 'black-jacket', label: 'Black Jacket', outer: '#1d1e24', inner: '#d9dde0', shade: '#101014' },
    { id: 'indigo-hoodie', label: 'Indigo Hoodie', outer: '#322b5c', inner: '#f4a261', shade: '#1e193b' },
    { id: 'matcha-knit', label: 'Matcha Cardigan', outer: '#387858', inner: '#f5ebd6', shade: '#224f38' },
    { id: 'crimson-flannel', label: 'Crimson Flannel', outer: '#b83f35', inner: '#262133', shade: '#78241e' },
    { id: 'cream-sweater', label: 'Cream Sweater', outer: '#e3d5be', inner: '#5f7184', shade: '#b3a38c' }
  ];

  const PANTS_COLORS = [
    { id: 'denim', label: 'Baggy Denim', main: '#697f96', light: '#9cb0c4', shade: '#3c4a59' },
    { id: 'charcoal', label: 'Charcoal Cargo', main: '#383a45', light: '#545866', shade: '#1f2026' },
    { id: 'khaki', label: 'Warm Khaki', main: '#a68967', light: '#c9ae8c', shade: '#735c42' }
  ];

  const ACCESSORIES = [
    { id: 'none', label: 'Default / None' },
    { id: 'glasses', label: 'Round Glasses' },
    { id: 'headphones', label: 'Headphones' },
    { id: 'lotus-pin', label: 'Lotus Pin' }
  ];

  const PRESETS = [
    { id: 'gauri', label: 'Gauri (Owner)', path: 'assets/gauri-sheet.png' },
    { id: 'avatar3', label: 'Divya (Floral Frock)', path: 'assets/avatar3-sheet.png' },
    { id: 'avatar2', label: 'Yuri (Blue Shirt)', path: 'assets/avatar2-sheet.png' },
    { id: 'avatar4', label: 'Michael (Backpack)', path: 'assets/avatar4-sheet.png' },
    { id: 'avatar5', label: 'JJ (Black Tee)', path: 'assets/avatar5-sheet.png' },
    { id: 'custom', label: 'Custom Builder', path: null }
  ];

  const OUTFIT_VIBES = [
    { id: 'original', label: 'Original Look', hue: 0, tint: null },
    { id: 'indigo', label: 'Indigo Night', hue: 215, tint: '#7986cb' },
    { id: 'lantern', label: 'Lantern Amber', hue: 28, tint: '#f4a261' },
    { id: 'matcha', label: 'Matcha Green', hue: 145, tint: '#52b788' },
    { id: 'lotus', label: 'Lotus Pink', hue: 335, tint: '#f29cb8' },
    { id: 'crimson', label: 'Koi Crimson', hue: 5, tint: '#e05a47' }
  ];

  function defaultCustomConfig() {
    return {
      preset: 'custom',
      hairStyle: 'short',
      hairColor: 'midnight',
      skinTone: 'warm',
      topColor: 'indigo-hoodie',
      pantsColor: 'denim',
      accessory: 'headphones'
    };
  }

  function randomFrom(arr) {
    return arr[Math.floor(Math.random() * arr.length)].id;
  }

  function randomConfig() {
    return {
      preset: 'custom',
      hairStyle: randomFrom(HAIR_STYLES),
      hairColor: randomFrom(HAIR_COLORS),
      skinTone: randomFrom(SKIN_TONES),
      topColor: randomFrom(TOP_COLORS),
      pantsColor: randomFrom(PANTS_COLORS),
      accessory: randomFrom(ACCESSORIES)
    };
  }

  function findOption(list, id) {
    return list.find((item) => item.id === id) || list[0];
  }

  function px(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  /**
   * Draws a single 32x64 character frame at origin (ox, oy).
   * dir: 'down' | 'up' | 'left' | 'right'
   * step: 0 (idle) | 1 (left step) | 2 (right step)
   */
  function drawFrame(ctx, ox, oy, cfg, dir, step) {
    const hair = findOption(HAIR_COLORS, cfg.hairColor);
    const skin = findOption(SKIN_TONES, cfg.skinTone);
    const top = findOption(TOP_COLORS, cfg.topColor);
    const pants = findOption(PANTS_COLORS, cfg.pantsColor);

    const OUTLINE = '#171115';
    const SHOE = '#1a1a20';
    const SHOE_SOLE = '#cbbcb3';

    const bob = step === 0 ? 0 : -1;
    const uY = oy + bob; // upper body Y offset

    const leftLegLift = step === 1 ? -2 : 0;
    const rightLegLift = step === 2 ? -2 : 0;

    // -------------------------------------------------------------------------
    // 1. LEGS & SHOES (Y: 41..61)
    // -------------------------------------------------------------------------
    if (dir === 'left' || dir === 'right') {
      const strideA = step === 1 ? -2 : step === 2 ? 2 : 0;
      const strideB = -strideA;

      // Back leg
      px(ctx, ox + 12 + strideB, oy + 41, 7, 17 + (step === 2 ? -1 : 0), OUTLINE);
      px(ctx, ox + 13 + strideB, oy + 41, 5, 16 + (step === 2 ? -1 : 0), pants.shade);
      px(ctx, ox + 12 + strideB, oy + 57 + (step === 2 ? -1 : 0), 7, 4, SHOE);
      px(ctx, ox + 12 + strideB, oy + 60 + (step === 2 ? -1 : 0), 7, 1, SHOE_SOLE);

      // Front leg
      px(ctx, ox + 12 + strideA, oy + 41, 7, 17 + (step === 1 ? -1 : 0), OUTLINE);
      px(ctx, ox + 13 + strideA, oy + 41, 5, 16 + (step === 1 ? -1 : 0), pants.main);
      px(ctx, ox + 14 + strideA, oy + 43, 2, 11, pants.light);
      px(ctx, ox + 12 + strideA, oy + 57 + (step === 1 ? -1 : 0), 7, 4, SHOE);
      px(ctx, ox + 12 + strideA, oy + 60 + (step === 1 ? -1 : 0), 7, 1, SHOE_SOLE);
    } else {
      // Left leg
      px(ctx, ox + 9, oy + 41 + leftLegLift, 7, 17, OUTLINE);
      px(ctx, ox + 10, oy + 41 + leftLegLift, 5, 16, pants.main);
      px(ctx, ox + 11, oy + 44 + leftLegLift, 2, 10, pants.light);
      px(ctx, ox + 9, oy + 57 + leftLegLift, 7, 4, SHOE);
      px(ctx, ox + 9, oy + 60 + leftLegLift, 7, 1, SHOE_SOLE);

      // Right leg
      px(ctx, ox + 16, oy + 41 + rightLegLift, 7, 17, OUTLINE);
      px(ctx, ox + 17, oy + 41 + rightLegLift, 5, 16, pants.main);
      px(ctx, ox + 19, oy + 44 + rightLegLift, 2, 10, pants.light);
      px(ctx, ox + 16, oy + 57 + rightLegLift, 7, 4, SHOE);
      px(ctx, ox + 16, oy + 60 + rightLegLift, 7, 1, SHOE_SOLE);
    }

    // -------------------------------------------------------------------------
    // 2. TORSO & ARMS (Y: 23..42)
    // -------------------------------------------------------------------------
    const armSwing = step === 1 ? 1 : step === 2 ? -1 : 0;

    if (dir === 'left' || dir === 'right') {
      // Side torso
      px(ctx, ox + 10, uY + 23, 12, 19, OUTLINE);
      px(ctx, ox + 11, uY + 24, 10, 17, top.outer);
      px(ctx, ox + 12, uY + 25, 4, 14, top.shade);

      // Side arm swinging
      const armX = dir === 'left' ? 14 : 13;
      px(ctx, ox + armX + armSwing, uY + 25, 5, 13, OUTLINE);
      px(ctx, ox + armX + 1 + armSwing, uY + 26, 3, 10, top.outer);
      px(ctx, ox + armX + 1 + armSwing, uY + 36, 3, 3, skin.main);
    } else {
      // Left & right arms
      px(ctx, ox + 6, uY + 24 + armSwing, 4, 14, OUTLINE);
      px(ctx, ox + 7, uY + 25 + armSwing, 2, 11, top.outer);
      px(ctx, ox + 7, uY + 36 + armSwing, 2, 2, skin.main);

      px(ctx, ox + 22, uY + 24 - armSwing, 4, 14, OUTLINE);
      px(ctx, ox + 23, uY + 25 - armSwing, 2, 11, top.outer);
      px(ctx, ox + 23, uY + 36 - armSwing, 2, 2, skin.main);

      // Main torso
      px(ctx, ox + 9, uY + 23, 14, 19, OUTLINE);
      px(ctx, ox + 10, uY + 24, 12, 17, top.outer);
      if (dir === 'down') {
        px(ctx, ox + 13, uY + 24, 6, 15, top.inner);
        px(ctx, ox + 13, uY + 39, 6, 2, top.shade);
      } else {
        px(ctx, ox + 11, uY + 25, 10, 15, top.shade);
      }
    }

    // -------------------------------------------------------------------------
    // 3. LONG HAIR BACK LAYER (behind head/torso)
    // -------------------------------------------------------------------------
    if (cfg.hairStyle === 'long') {
      px(ctx, ox + 6, uY + 9, 20, 22, OUTLINE);
      px(ctx, ox + 7, uY + 10, 18, 20, hair.main);
      px(ctx, ox + 8, uY + 12, 16, 16, hair.dark);
    } else if (cfg.hairStyle === 'bob') {
      px(ctx, ox + 7, uY + 9, 18, 15, OUTLINE);
      px(ctx, ox + 8, uY + 10, 16, 13, hair.main);
    } else if (cfg.hairStyle === 'bun') {
      px(ctx, ox + 12, uY + 1, 8, 6, OUTLINE);
      px(ctx, ox + 13, uY + 2, 6, 4, hair.main);
      px(ctx, ox + 14, uY + 2, 3, 2, hair.hi);
    }

    // -------------------------------------------------------------------------
    // 4. HEAD, FACE & HAIR FRONT
    // -------------------------------------------------------------------------
    // Head base
    px(ctx, ox + 8, uY + 5, 16, 18, OUTLINE);
    px(ctx, ox + 9, uY + 6, 14, 16, skin.main);
    px(ctx, ox + 9, uY + 19, 14, 3, skin.shade);

    if (dir === 'up') {
      // Back of head covered completely in hair
      px(ctx, ox + 8, uY + 5, 16, 17, OUTLINE);
      px(ctx, ox + 9, uY + 6, 14, 15, hair.main);
      px(ctx, ox + 10, uY + 8, 12, 3, hair.hi);
      px(ctx, ox + 10, uY + 15, 12, 5, hair.dark);
    } else if (dir === 'left') {
      // Left-facing head
      px(ctx, ox + 9, uY + 5, 14, 6, hair.main);
      px(ctx, ox + 16, uY + 9, 7, 12, hair.main);
      px(ctx, ox + 11, uY + 7, 6, 2, hair.hi);
      // Eye on left side
      px(ctx, ox + 11, uY + 13, 2, 3, '#141218');
      px(ctx, ox + 11, uY + 13, 1, 1, '#ffffff');
    } else if (dir === 'right') {
      // Right-facing head
      px(ctx, ox + 9, uY + 5, 14, 6, hair.main);
      px(ctx, ox + 9, uY + 9, 7, 12, hair.main);
      px(ctx, ox + 14, uY + 7, 6, 2, hair.hi);
      // Eye on right side
      px(ctx, ox + 19, uY + 13, 2, 3, '#141218');
      px(ctx, ox + 20, uY + 13, 1, 1, '#ffffff');
    } else {
      // Front-facing bangs & eyes
      px(ctx, ox + 9, uY + 5, 14, 6, hair.main);
      px(ctx, ox + 11, uY + 7, 9, 2, hair.hi);
      px(ctx, ox + 9, uY + 9, 2, 5, hair.dark);
      px(ctx, ox + 21, uY + 9, 2, 5, hair.dark);

      if (cfg.hairStyle === 'short') {
        px(ctx, ox + 12, uY + 10, 3, 2, hair.main);
        px(ctx, ox + 17, uY + 10, 3, 2, hair.main);
      }

      // Eyes
      px(ctx, ox + 11, uY + 13, 2, 3, '#141218');
      px(ctx, ox + 19, uY + 13, 2, 3, '#141218');
      px(ctx, ox + 11, uY + 13, 1, 1, '#ffffff');
      px(ctx, ox + 19, uY + 13, 1, 1, '#ffffff');

      // Subtle cozy blush
      px(ctx, ox + 10, uY + 16, 2, 1, '#e6958e');
      px(ctx, ox + 20, uY + 16, 2, 1, '#e6958e');
    }

    // -------------------------------------------------------------------------
    // 5. ACCESSORIES
    // -------------------------------------------------------------------------
    if (cfg.accessory === 'glasses' && dir !== 'up') {
      if (dir === 'down') {
        px(ctx, ox + 10, uY + 12, 5, 4, '#242038');
        px(ctx, ox + 17, uY + 12, 5, 4, '#242038');
        px(ctx, ox + 11, uY + 13, 3, 2, 'rgba(122, 215, 240, 0.45)');
        px(ctx, ox + 18, uY + 13, 3, 2, 'rgba(122, 215, 240, 0.45)');
        px(ctx, ox + 15, uY + 13, 2, 1, '#242038');
      } else {
        const gx = dir === 'left' ? 10 : 17;
        px(ctx, ox + gx, uY + 12, 5, 4, '#242038');
        px(ctx, ox + gx + 1, uY + 13, 3, 2, 'rgba(122, 215, 240, 0.45)');
      }
    } else if (cfg.accessory === 'headphones') {
      // Headband over hair
      px(ctx, ox + 8, uY + 4, 16, 2, '#f4a261');
      if (dir === 'down' || dir === 'up') {
        px(ctx, ox + 6, uY + 11, 3, 6, '#262147');
        px(ctx, ox + 7, uY + 12, 2, 4, '#f4a261');
        px(ctx, ox + 23, uY + 11, 3, 6, '#262147');
        px(ctx, ox + 23, uY + 12, 2, 4, '#f4a261');
      } else {
        px(ctx, ox + 14, uY + 11, 4, 6, '#262147');
        px(ctx, ox + 15, uY + 12, 2, 4, '#f4a261');
      }
    } else if (cfg.accessory === 'lotus-pin') {
      const lx = dir === 'right' ? 11 : 19;
      px(ctx, ox + lx, uY + 8, 4, 3, '#f29cb8');
      px(ctx, ox + lx + 1, uY + 9, 2, 1, '#ffd166');
    }
  }

  /**
   * Draws a seated 32x64 frame (row 4) for studying at desks or lounging on sofas.
   * mode: 'sit-up-a' | 'sit-up-b' | 'sit-down'
   */
  function drawSeatedFrame(ctx, ox, oy, cfg, mode) {
    const hair = findOption(HAIR_COLORS, cfg.hairColor);
    const skin = findOption(SKIN_TONES, cfg.skinTone);
    const top = findOption(TOP_COLORS, cfg.topColor);
    const pants = findOption(PANTS_COLORS, cfg.pantsColor);

    const OUTLINE = '#171115';
    const SHOE = '#1a1a20';
    const SHOE_SOLE = '#cbbcb3';
    const isUp = mode !== 'sit-down';
    const bob = mode === 'sit-up-b' ? 1 : 0;
    const uY = oy + 10 + bob;

    // 1. Seated lap & shoes
    px(ctx, ox + 9, oy + 50, 14, 6, OUTLINE);
    px(ctx, ox + 10, oy + 51, 12, 4, isUp ? pants.shade : pants.main);
    if (!isUp) {
      px(ctx, ox + 11, oy + 51, 4, 2, pants.light);
      px(ctx, ox + 17, oy + 51, 4, 2, pants.light);
    }
    px(ctx, ox + 10, oy + 56, 5, 4, SHOE);
    px(ctx, ox + 17, oy + 56, 5, 4, SHOE);
    px(ctx, ox + 10, oy + 59, 5, 1, SHOE_SOLE);
    px(ctx, ox + 17, oy + 59, 5, 1, SHOE_SOLE);

    // 2. Torso lowered onto seat
    px(ctx, ox + 9, uY + 23, 14, 18, OUTLINE);
    px(ctx, ox + 10, uY + 24, 12, 16, top.outer);
    if (isUp) {
      px(ctx, ox + 11, uY + 25, 10, 14, top.shade);
      // Arms reaching forward onto the desk
      const armReach = mode === 'sit-up-b' ? -1 : 0;
      px(ctx, ox + 6, uY + 24 + armReach, 4, 10, OUTLINE);
      px(ctx, ox + 7, uY + 25 + armReach, 2, 8, top.outer);
      px(ctx, ox + 22, uY + 24 - armReach, 4, 10, OUTLINE);
      px(ctx, ox + 23, uY + 25 - armReach, 2, 8, top.outer);
    } else {
      px(ctx, ox + 13, uY + 24, 6, 14, top.inner);
      px(ctx, ox + 6, uY + 25, 4, 12, OUTLINE);
      px(ctx, ox + 7, uY + 26, 2, 9, top.outer);
      px(ctx, ox + 7, uY + 35, 2, 2, skin.main);
      px(ctx, ox + 22, uY + 25, 4, 12, OUTLINE);
      px(ctx, ox + 23, uY + 26, 2, 9, top.outer);
      px(ctx, ox + 23, uY + 35, 2, 2, skin.main);
    }

    // 3. Long hair back
    if (cfg.hairStyle === 'long') {
      px(ctx, ox + 6, uY + 9, 20, 20, OUTLINE);
      px(ctx, ox + 7, uY + 10, 18, 18, hair.main);
    } else if (cfg.hairStyle === 'bob') {
      px(ctx, ox + 7, uY + 9, 18, 14, OUTLINE);
      px(ctx, ox + 8, uY + 10, 16, 12, hair.main);
    } else if (cfg.hairStyle === 'bun') {
      px(ctx, ox + 12, uY + 1, 8, 6, OUTLINE);
      px(ctx, ox + 13, uY + 2, 6, 4, hair.main);
    }

    // 4. Head
    px(ctx, ox + 8, uY + 5, 16, 18, OUTLINE);
    if (isUp) {
      px(ctx, ox + 9, uY + 6, 14, 15, hair.main);
      px(ctx, ox + 10, uY + 8, 12, 3, hair.hi);
      px(ctx, ox + 10, uY + 15, 12, 5, hair.dark);
    } else {
      px(ctx, ox + 9, uY + 6, 14, 16, skin.main);
      px(ctx, ox + 9, uY + 5, 14, 6, hair.main);
      px(ctx, ox + 11, uY + 7, 9, 2, hair.hi);
      px(ctx, ox + 11, uY + 13, 2, 3, '#141218');
      px(ctx, ox + 19, uY + 13, 2, 3, '#141218');
      px(ctx, ox + 11, uY + 13, 1, 1, '#ffffff');
      px(ctx, ox + 19, uY + 13, 1, 1, '#ffffff');
      px(ctx, ox + 10, uY + 16, 2, 1, '#e6958e');
      px(ctx, ox + 20, uY + 16, 2, 1, '#e6958e');
    }

    if (cfg.accessory === 'headphones') {
      px(ctx, ox + 8, uY + 4, 16, 2, '#f4a261');
      px(ctx, ox + 6, uY + 11, 3, 6, '#262147');
      px(ctx, ox + 23, uY + 11, 3, 6, '#262147');
    } else if (cfg.accessory === 'glasses' && !isUp) {
      px(ctx, ox + 10, uY + 12, 5, 4, '#242038');
      px(ctx, ox + 17, uY + 12, 5, 4, '#242038');
    } else if (cfg.accessory === 'lotus-pin') {
      px(ctx, ox + 19, uY + 8, 4, 3, '#f29cb8');
    }
  }

  /**
   * Builds a 96x320 (3 cols x 5 rows of 32x64) spritesheet canvas.
   */
  function buildSpriteSheetCanvas(cfg) {
    const canvas = document.createElement('canvas');
    canvas.width = FRAME_W * 3;
    canvas.height = FRAME_H * 5;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    const dirs = ['down', 'up', 'left', 'right'];
    dirs.forEach((dir, row) => {
      for (let col = 0; col < 3; col++) {
        drawFrame(ctx, col * FRAME_W, row * FRAME_H, cfg, dir, col);
      }
    });

    // Row 4: Seated frames (sit-up-a, sit-up-b, sit-down)
    drawSeatedFrame(ctx, 0, 4 * FRAME_H, cfg, 'sit-up-a');
    drawSeatedFrame(ctx, FRAME_W, 4 * FRAME_H, cfg, 'sit-up-b');
    drawSeatedFrame(ctx, FRAME_W * 2, 4 * FRAME_H, cfg, 'sit-down');
    return canvas;
  }

  const presetImgCache = new Map();

  function getPresetMeta(presetId) {
    return PRESETS.find((p) => p.id === presetId) || PRESETS[0];
  }

  function isSkinPixel(r, g, b) {
    return r > 155 && g > 105 && b > 75 && r >= g && (r - b) > 16;
  }

  function isDarkOutline(r, g, b) {
    return r + g + b < 115;
  }

  function applyPresetCustomization(sourceImg, cfg) {
    const canvas = document.createElement('canvas');
    canvas.width = FRAME_W * 3;
    canvas.height = FRAME_H * 5;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sourceImg, 0, 0);

    const vibe = findOption(OUTFIT_VIBES, cfg.outfitVibe || 'original');
    if (vibe.tint) {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imgData.data;
      const tr = parseInt(vibe.tint.slice(1, 3), 16);
      const tg = parseInt(vibe.tint.slice(3, 5), 16);
      const tb = parseInt(vibe.tint.slice(5, 7), 16);

      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 20) continue;
        const localY = Math.floor((i / 4) / canvas.width) % FRAME_H;
        // Recolor torso/outfit region (y: 23..52) while preserving skin & dark outlines
        if (localY >= 23 && localY <= 52) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          if (!isDarkOutline(r, g, b) && !isSkinPixel(r, g, b)) {
            d[i] = Math.round(r * 0.48 + tr * 0.52);
            d[i + 1] = Math.round(g * 0.48 + tg * 0.52);
            d[i + 2] = Math.round(b * 0.48 + tb * 0.52);
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }

    // Optional accessory overlay on all 15 frames of the preset sheet
    if (cfg.accessory && cfg.accessory !== 'none') {
      const dirs = ['down', 'up', 'left', 'right'];
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 3; col++) {
          const ox = col * FRAME_W;
          const oy = row * FRAME_H;
          const isSit = row === 4;
          const bob = !isSit && col > 0 ? -1 : isSit && col === 1 ? 1 : 0;
          const uY = oy + (isSit ? 10 : 0) + bob;
          const dir = isSit ? (col === 2 ? 'down' : 'up') : dirs[row];

          if (cfg.accessory === 'headphones') {
            px(ctx, ox + 8, uY + 4, 16, 2, '#f4a261');
            if (dir === 'down' || dir === 'up') {
              px(ctx, ox + 6, uY + 11, 3, 6, '#262147');
              px(ctx, ox + 7, uY + 12, 2, 4, '#f4a261');
              px(ctx, ox + 23, uY + 11, 3, 6, '#262147');
              px(ctx, ox + 23, uY + 12, 2, 4, '#f4a261');
            }
          } else if (cfg.accessory === 'glasses' && dir !== 'up') {
            px(ctx, ox + 10, uY + 12, 5, 4, '#242038');
            px(ctx, ox + 17, uY + 12, 5, 4, '#242038');
            px(ctx, ox + 11, uY + 13, 3, 2, 'rgba(122, 215, 240, 0.45)');
            px(ctx, ox + 18, uY + 13, 3, 2, 'rgba(122, 215, 240, 0.45)');
            px(ctx, ox + 15, uY + 13, 2, 1, '#242038');
          } else if (cfg.accessory === 'lotus-pin') {
            px(ctx, ox + 19, uY + 8, 4, 3, '#f29cb8');
            px(ctx, ox + 20, uY + 9, 2, 1, '#ffd166');
          }
        }
      }
    }

    return canvas;
  }

  /**
   * Renders a scaled preview of the chosen avatar onto a UI <canvas>.
   */
  function renderPreview(canvasEl, cfg, scale = 2) {
    canvasEl.width = FRAME_W * scale;
    canvasEl.height = FRAME_H * scale;
    const ctx = canvasEl.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);

    if (cfg.preset && cfg.preset !== 'custom') {
      const meta = getPresetMeta(cfg.preset);
      const drawPreset = (img) => {
        const customized = applyPresetCustomization(img, cfg);
        ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
        ctx.drawImage(customized, 0, 0, FRAME_W, FRAME_H, 0, 0, FRAME_W * scale, FRAME_H * scale);
      };

      if (presetImgCache.has(meta.path)) {
        drawPreset(presetImgCache.get(meta.path));
        return;
      }

      const img = new Image();
      img.onload = () => {
        presetImgCache.set(meta.path, img);
        drawPreset(img);
      };
      img.src = meta.path;
      return;
    }

    const temp = document.createElement('canvas');
    temp.width = FRAME_W;
    temp.height = FRAME_H;
    drawFrame(temp.getContext('2d'), 0, 0, cfg, 'down', 0);
    ctx.drawImage(temp, 0, 0, FRAME_W * scale, FRAME_H * scale);
  }

  /**
   * Registers (or refreshes) a Phaser spritesheet + 4 walk animations + sit animation.
   */
  function registerPhaserAvatar(scene, texKey, cfg) {
    const preset = cfg?.preset || 'gauri';
    const hasCustomTintOrAcc =
      (cfg?.outfitVibe && cfg.outfitVibe !== 'original') ||
      (cfg?.accessory && cfg.accessory !== 'none');

    // Unmodified preset uses the preloaded base spritesheet directly
    if (preset !== 'custom' && !hasCustomTintOrAcc) {
      return preset;
    }

    const safeKey = `avatar-${texKey}`;
    const animPrefix = `walk-${safeKey}`;

    ['down', 'up', 'left', 'right', 'sit'].forEach((dir) => {
      const animKey = `${animPrefix}-${dir}`;
      if (scene.anims.exists(animKey)) {
        scene.anims.remove(animKey);
      }
    });

    if (scene.textures.exists(safeKey)) {
      scene.textures.remove(safeKey);
    }

    let canvas = null;
    if (preset !== 'custom') {
      const baseTex = scene.textures.get(preset);
      const sourceImg = baseTex && baseTex.getSourceImage ? baseTex.getSourceImage() : null;
      if (!sourceImg) return preset;
      canvas = applyPresetCustomization(sourceImg, cfg);
    } else {
      canvas = buildSpriteSheetCanvas(cfg);
    }

    scene.textures.addSpriteSheet(safeKey, canvas, {
      frameWidth: FRAME_W,
      frameHeight: FRAME_H
    });

    const fps = window.CAFE_CONFIG.SPRITE.ANIM_FPS;
    const dirs = [
      { name: 'down', start: 0, end: 2 },
      { name: 'up', start: 3, end: 5 },
      { name: 'left', start: 6, end: 8 },
      { name: 'right', start: 9, end: 11 }
    ];

    dirs.forEach(({ name, start, end }) => {
      scene.anims.create({
        key: `${animPrefix}-${name}`,
        frames: [
          { key: safeKey, frame: start + 1 },
          { key: safeKey, frame: start },
          { key: safeKey, frame: end },
          { key: safeKey, frame: start }
        ],
        frameRate: fps,
        repeat: -1
      });
    });

    scene.anims.create({
      key: `${animPrefix}-sit`,
      frames: [
        { key: safeKey, frame: 12 },
        { key: safeKey, frame: 13 }
      ],
      frameRate: 2.5,
      repeat: -1
    });

    return safeKey;
  }

  return {
    PRESETS,
    OUTFIT_VIBES,
    HAIR_STYLES,
    HAIR_COLORS,
    SKIN_TONES,
    TOP_COLORS,
    PANTS_COLORS,
    ACCESSORIES,
    defaultCustomConfig,
    randomConfig,
    buildSpriteSheetCanvas,
    renderPreview,
    registerPhaserAvatar
  };
})();
