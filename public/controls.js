function bindCafePointers(dom, camera, tap, hover) {
  const fingers = new Map();
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const distance = () => {
    const [a, b] = fingers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  dom.addEventListener('pointerdown', (e) => {
    if (document.activeElement?.matches('input,textarea,select')) document.activeElement.blur();
    dom.setPointerCapture(e.pointerId);
    const orbit = e.button !== 0 || camera.keys.Space;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, orbit, tap: !orbit });
    if (fingers.size > 1)
      fingers.forEach((p) => {
        p.tap = false;
      });
  });
  dom.addEventListener('pointermove', (e) => {
    const p = fingers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse') hover(e);
      return;
    }
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    if (p.tap && Math.hypot(dx, dy) < 8) return;
    p.tap = false;
    const pinch = fingers.size === 2;
    const previous = pinch ? distance() : 0;
    p.x = e.clientX;
    p.y = e.clientY;
    if (pinch) {
      camera.zoomGoal = clamp(
        (camera.zoomGoal * previous) / Math.max(1, distance()),
        5.5,
        camera.overviewMode ? 149 : 44,
      );
    } else if (p.orbit || e.pointerType !== 'mouse') {
      camera.camYaw -= dx * 0.008;
      camera.pitchGoal = clamp(camera.pitchGoal + dy * 0.007, 0.24, 1.38);
    }
  });
  dom.addEventListener('pointerup', (e) => {
    const p = fingers.get(e.pointerId);
    fingers.delete(e.pointerId);
    if (p?.tap && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 8) tap(e);
  });
  for (const event of ['lostpointercapture', 'pointercancel']) {
    dom.addEventListener(event, (e) => fingers.delete(e.pointerId));
  }
  window.addEventListener('blur', () => {
    fingers.clear();
    camera.keys = {};
  });
  dom.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      camera.zoomGoal = clamp(camera.zoomGoal + e.deltaY * 0.015, 5.5, camera.overviewMode ? 149 : 44);
    },
    { passive: false },
  );
}

// Capture just the steering finger. Other fingers remain available for orbit and zoom.
function bindCafeJoystick(pad, player) {
  const stick = player.stick = { x: 0, z: 0 };
  const knob = pad.firstElementChild;
  let owner = null;
  function reset() {
    owner = null;
    stick.x = stick.z = 0;
    knob.style.transform = '';
    pad.classList.remove('steering');
  }
  function update(e) {
    if (owner !== e.pointerId) return;
    const rect = pad.getBoundingClientRect();
    const radius = (rect.width - knob.offsetWidth) / 2;
    if (radius <= 0 || window.CAFE_UI?.isTyping()) return reset();
    const dx = e.clientX - rect.left - rect.width / 2;
    const dz = e.clientY - rect.top - rect.height / 2;
    const distance = Math.hypot(dx, dz);
    const travel = Math.min(distance, radius);
    const gain = Math.max(0, (travel / radius - 0.15) / 0.85);
    const x = dx / (distance || 1);
    const z = dz / (distance || 1);
    stick.x = x * gain;
    stick.z = z * gain;
    knob.style.transform = `translate(${x * travel}px, ${z * travel}px)`;
  }
  pad.addEventListener('pointerdown', e => {
    if (owner !== null || e.button !== 0) return;
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    owner = e.pointerId;
    pad.classList.add('steering');
    update(e);
  });
  pad.addEventListener('pointermove', update);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    pad.addEventListener(type, e => { if (owner === e.pointerId) reset(); });
  }
  for (const type of ['blur', 'resize', 'pagehide']) window.addEventListener(type, reset);
  document.addEventListener('visibilitychange', reset);
  document.addEventListener('focusin', () => { if (window.CAFE_UI?.isTyping()) reset(); });
}
