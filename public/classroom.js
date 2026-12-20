function mountClassroom({ socket, scene, toast, isHost, getPlayers, closeMenus, showHost }) {
  const byId = id => document.getElementById(id);
  const board = byId('class-board');
  const roster = byId('class-roster');
  const help = byId('class-help');
  const requests = byId('class-requests');
  const fullscreen = byId('class-full');
  const studentUrl = location.origin + '/';
  const tiles = new Map();
  let hands = new Set();
  let ready = false;
  let paint = 0;
  const students = () => getPlayers().filter(person => !person.isHost);

  for (const button of document.querySelectorAll('.copy-class')) {
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(studentUrl);
        button.textContent = 'Link copied ✓';
        setTimeout(() => button.textContent = 'Copy student link', 2200);
      } catch {
        window.prompt('Copy student link', studentUrl);
      }
    };
  }

  function drawRoster() {
    if (!board.open) return;
    const people = ready ? students() : [];
    byId('class-count').textContent = ready
      ? people.length + (people.length === 1 ? ' student' : ' students') + ' online'
      : 'Connecting…';
    const present = new Set(people.map(p => p.id));
    for (const [id, tile] of tiles) {
      if (!present.has(id)) {
        tile.remove();
        tiles.delete(id);
      }
    }
    for (const p of people) {
      let tile = tiles.get(p.id);
      if (!tile) {
        tile = document.createElement('li');
        tile.append(document.createElement('canvas'), document.createElement('span'));
        tiles.set(p.id, tile);
        roster.append(tile);
      }
      const look = JSON.stringify(p.avatar);
      if (tile.dataset.look !== look) {
        const canvas = document.createElement('canvas');
        AvatarBuilder.renderPreview(canvas, p.avatar, 1);
        tile.firstChild.replaceWith(canvas);
        tile.dataset.look = look;
      }
      tile.lastChild.textContent = p.name;
      tile.title = p.name;
    }
    // Fit a class of 78 into ten rows on a landscape display.
    const columns = Math.min(8, Math.max(2, Math.ceil(Math.sqrt(people.length * 0.8))));
    roster.style.setProperty('--columns', columns);
    roster.style.setProperty('--rows', Math.min(10, Math.max(4, Math.ceil(people.length / columns))));
    byId('class-arrival').textContent = !ready ? 'Waiting for the café…'
      : people.length ? 'Welcome, ' + people.at(-1).name + '!' : 'Waiting for classmates to join…';
  }

  function drawRequests() {
    requests.replaceChildren();
    for (const p of students()) {
      if (!hands.has(p.id)) continue;
      const done = document.createElement('button');
      done.type = 'button';
      done.className = 'btn-secondary';
      done.textContent = '🙋 ' + p.name + ' · Mark helped';
      done.onclick = () => socket.emit('class:resolve', p.id);
      requests.append(done);
    }
    byId('class-close').textContent = hands.size ? 'Back to café · 🙋 ' + hands.size : 'Back to café';
    byId('btn-host-toggle').textContent = hands.size ? 'Host · 🙋 ' + hands.size : 'Host 👑';
  }

  function refresh() {
    if (!isHost() || paint) return;
    paint = requestAnimationFrame(() => {
      paint = 0;
      drawRoster();
      drawRequests();
    });
  }

  function open() {
    if (!isHost() || board.open) return;
    if (!byId('class-qr').hasAttribute('src')) {
      byId('class-url').textContent = studentUrl;
      const sky = byId('class-sky');
      cafePanorama(sky.getContext('2d'), sky.width, sky.height, true);
      AvatarBuilder.renderPreview(byId('class-gauri'), {preset:'gauri'}, 2);
      const qr = qrcode(0, 'M');
      qr.addData(studentUrl);
      qr.make();
      byId('class-qr').src = qr.createDataURL(10);
    }
    scene.keys = {};
    scene.presentingClass = true;
    board.showModal();
    drawRoster();
  }
  byId('class-present').onclick = open;
  byId('class-shortcut').onclick = () => {
    closeMenus();
    open();
  };
  byId('class-close').onclick = () => board.close();
  board.addEventListener('close', () => {
    scene.presentingClass = false;
    if (isHost()) showHost();
  });
  fullscreen.hidden = !document.fullscreenEnabled;
  fullscreen.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { fullscreen.textContent = 'Try full screen again'; }
  };
  document.addEventListener('fullscreenchange', () => {
    fullscreen.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  });

  function setHand(up) {
    help.textContent = up ? 'Cancel help request' : 'Call Help 🙋';
    help.setAttribute('aria-pressed', String(up));
  }
  if (socket) {
    socket.on('players:snapshot', () => {
      ready = true;
      refresh();
    });
    socket.on('disconnect', () => {
      ready = false;
      hands.clear();
      setHand(false);
      refresh();
    });
    socket.on('class:hands', ids => {
      if (ids.some(id => !hands.has(id))) toast('A student needs help · Open Host');
      hands = new Set(ids);
      refresh();
    });
    socket.on('class:resolved', () => {
      setHand(false);
      toast('Gauri marked your request as helped.');
    });
    help.onclick = () => {
      if (!ready) return toast('Waiting for a connection…');
      const raised = help.getAttribute('aria-pressed') !== 'true';
      help.disabled = true;
      socket.timeout(5000).emit('class:help', raised, (error, result) => {
        help.disabled = false;
        if (error) return toast('Please retry your request.');
        if (result.error) return toast(result.error);
        setHand(result.raised);
        toast(result.raised ? 'Gauri received your request.' : 'Request cancelled.');
      });
    };
  } else {
    help.onclick = () => { closeMenus(); window.CAFE_UI.openStudy('Gauri'); };
    byId('class-login').hidden = true;
  }
  return { open, refresh };
}

function mountCounter({ socket, scene, closeMenus, toast }) {
  const drinks = document.getElementById('drinks');
  const status = document.getElementById('drinks-status');
  const grid = document.getElementById('drinks-grid');
  const serve = (index, owner) => {
    const name = cafeDrinks[index].name;
    scene.showSpeechBubble('☕ ' + name, owner);
    if (owner === 'local') {
      drinks.close();
      toast(name + ' is ready ☕');
    }
  };
  socket?.on('cafe:served', ({ id, index }) => serve(index, id === socket.id ? 'local' : id));
  document.getElementById('drinks-open').onclick = () => {
    closeMenus();
    status.textContent = 'On the house · Keep your study coffees.';
    drinks.showModal();
  };
  drinks.querySelector('header button').onclick = () => drinks.close();
  cafeDrinks.forEach((item, index) => {
    const card = document.createElement('article');
    const icon = document.createElement('canvas');
    icon.width = icon.height = 20;
    const ctx = icon.getContext('2d');
    const rect = (color, x, y, w, h) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };
    rect('#0e0b23', 3, 17, 14, 2);
    if (item.iced) {
      rect(item.cup, 5, 3, 10, 14);
      rect(item.drink, 6, 6, 8, 10);
      if (item.foam) {
        rect(item.foam, 5, 3, 10, 5);
        rect(item.foam, 7, 2, 6, 2);
      } else {
        rect('#edfdff', 7, 6, 3, 3);
        rect('#e6fdff', 11, 9, 2, 2);
        rect('#ff988c', 12, 1, 1, 6);
      }
    } else {
      rect(item.cup, 14, 8, 5, 6);
      rect('#211936', 14, 9, 3, 3);
      rect(item.cup, 2, 6, 13, 9);
      rect(item.cup, 4, 15, 9, 2);
      rect(item.drink, 3, 7, 11, 2);
      rect(item.foam, 6, 7, 5, 1);
      rect('#cab9cd', 6, 2, 1, 3);
      rect('#cab9cd', 9, 1, 1, 3);
    }
    const name = document.createElement('h3');
    name.textContent = item.name;
    const order = document.createElement('button');
    order.type = 'button';
    order.textContent = 'Order ☕';
    order.setAttribute('aria-label', 'Order ' + item.name);
    order.onclick = () => {
      if (!socket) return serve(index, 'local');
      if (!socket.connected) {
        status.textContent = 'Offline · Waiting for the café…';
        return;
      }
      socket.timeout(5000).emit('cafe:order', index, (error, ok) => {
        if (error || !ok) status.textContent = 'Give the barista a moment, then try again.';
      });
    };
    card.append(icon, name, order);
    grid.append(card);
  });
}
