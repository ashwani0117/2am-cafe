// Each pair negotiates once. Empty audio/video senders let guests join muted
// and later swap in an explicitly chosen microphone or display without glare.
function cabinPeer({ caller, send, refresh, playBlocked }) {
  const pc = new RTCPeerConnection({
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    bundlePolicy: 'max-bundle',
  });
  const audio = new Audio();
  audio.autoplay = true;
  let closed = false,
    pending = [],
    senders = {},
    desired = {},
    chain = Promise.resolve();
  let fallbackTimer;
  function fallback(remote = false) {
    if (closed) return;
    if (!remote) send({ relay: true });
    peer.close();
    peer.relay = true;
    refresh();
  }
  function fail() {
    fallback();
  }
  function run(work) {
    chain = chain
      .then(() => {
        if (!closed) return work();
      })
      .catch(fail);
  }
  function bind() {
    for (const t of pc.getTransceivers()) {
      const kind = t.receiver.track.kind;
      t.direction = 'sendrecv';
      senders[kind] = t.sender;
      if (desired[kind]) t.sender.replaceTrack(desired[kind]).catch(fail);
    }
  }
  async function describe() {
    await pc.setLocalDescription();
    if (!closed) send({ description: pc.localDescription.toJSON() });
  }
  const peer = {
    video: null,
    status: () => (peer.relay ? 'relay' : pc.connectionState),
    play: () => {
      if (!closed && audio.srcObject && !audio.muted)
        audio.play().catch(() => {
          if (!closed) playBlocked();
        });
    },
    listen(on) {
      audio.muted = !on;
      if (on) peer.play();
    },
    track(kind, track) {
      if (closed) return;
      desired[kind] = track;
      if (senders[kind]) senders[kind].replaceTrack(track).catch(fail);
    },
    receive({ description, ice, relay }) {
      if (relay) return fallback(true);
      run(async () => {
        if (ice) {
          if (!pc.remoteDescription) pending.push(ice);
          else await pc.addIceCandidate(ice);
        } else if (description?.type === (caller ? 'answer' : 'offer') && !pc.remoteDescription) {
          await pc.setRemoteDescription(description);
          if (closed) return;
          if (!caller) {
            bind();
            await describe();
          }
          for (const candidate of pending) await pc.addIceCandidate(candidate);
          pending = [];
        }
      });
    },
    close() {
      clearTimeout(fallbackTimer);
      closed = true;
      pc.ontrack = pc.onicecandidate = pc.onconnectionstatechange = null;
      pc.close();
      audio.pause();
      audio.srcObject = null;
      peer.video = null;
    },
  };
  pc.onicecandidate = ({ candidate }) => {
    if (candidate) send({ ice: candidate.toJSON() });
  };
  fallbackTimer = setTimeout(fail, 6500);
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'connected') clearTimeout(fallbackTimer);
    if (pc.connectionState === 'disconnected') {
      clearTimeout(fallbackTimer);
      fallbackTimer = setTimeout(fail, 4500);
    }
    if (pc.connectionState === 'failed') fail();
    refresh();
  };
  pc.ontrack = ({ track }) => {
    if (closed) return;
    if (track.kind === 'audio') {
      audio.srcObject = new MediaStream([track]);
      peer.play();
    } else {
      peer.video = new MediaStream([track]);
      refresh();
    }
  };
  if (caller)
    run(async () => {
      pc.addTransceiver('audio');
      pc.addTransceiver('video');
      bind();
      await describe();
    });
  return peer;
}

function mountCabin({ scene, socket, closeMenus, toast }) {
  const dialog = document.getElementById('cabin');
  const el = (name) => document.getElementById('cabin-' + name);
  const peers = new Map();
  let relay;
  let members = [],
    self,
    presenter,
    count = 0,
    mic = null,
    screen = null;
  let started, clock;
  let joining = false,
    generation = 0,
    timer,
    oldYaw,
    origin,
    busyMic = false,
    busyShare = false;
  const report = (text) => {
    el('note').textContent = text;
  };
  const setTrack = (kind, track) => peers.forEach((peer) => peer.track(kind, track));
  const countText = () => count + ' / 4';
  function updateCount() {
    el('count').textContent = countText();
    const label = 'Meeting cabin' + (socket?.connected ? ' · ' + countText() : '');
    el('open').textContent = label;
    if (scene.cabin) scene.cabin.label.textContent = label;
    el('join').disabled =
      joining ||
      !scene.cabin ||
      (socket && (!socket.connected || count >= 4 || !window.RTCPeerConnection));
  }

  function render() {
    if (!dialog.open) return;
    updateCount();
    el('lobby').hidden = !!self;
    el('live').hidden = el('people').hidden = el('actions').hidden = !self;
    el('join').hidden = !!self;
    el('exit').textContent = self ? 'Leave cabin' : 'Back to café';
    el('join').textContent = window.soloRequest
      ? 'Open multiplayer café'
      : joining
        ? 'Joining…'
        : count >= 4
          ? 'Cabin full'
          : 'Join muted';
    if (!self) return;
    el('people').replaceChildren(
      ...members.map((m) => {
        const item = document.createElement('li'),
          name = document.createElement('span'),
          state = document.createElement('span');
        name.textContent = m.name + (m === self ? ' · you' : '');
        const status = peers.get(m.id)?.status();
        item.classList.toggle('live', m.mic);
        state.textContent =
          (m.id === presenter ? 'Screen · ' : status === 'relay' ? 'Relay · ' : '') +
          (status && status !== 'connected' && status !== 'relay'
            ? ['new', 'connecting'].includes(status)
              ? 'Connecting…'
              : 'No link'
            : m.mic
              ? 'Mic on'
              : 'Muted');
        item.append(name, state);
        return item;
      }),
    );
    el('live').classList.toggle('on', !!mic);
    el('live').firstElementChild.textContent = mic ? 'Your mic is live' : 'Your mic is off';
    el('mic').textContent = mic ? 'Mute mic' : 'Turn mic on';
    el('mic').setAttribute('aria-pressed', String(!!mic));
    el('mic').disabled = busyMic || !navigator.mediaDevices?.getUserMedia;
    el('share').textContent = screen ? 'Stop sharing' : 'Share screen';
    el('share').disabled =
      busyShare || !!(presenter && presenter !== self.id) || !navigator.mediaDevices?.getDisplayMedia;
    relay?.update(
      Array.from(peers.values()).some((p) => p.relay),
      mic,
      screen,
      peers.get(presenter)?.relay ? presenter : null,
    );
    const sharing = members.find((m) => m.id === presenter);
    const stream = sharing === self ? screen : peers.get(presenter)?.video;
    el('stage').hidden = !sharing;
    if (!sharing) expand(false);
    if (el('video').srcObject !== (stream || null)) el('video').srcObject = stream || null;
    el('speaker').textContent =
      sharing === self
        ? 'You’re presenting to the cabin'
        : sharing
          ? sharing.name + ' is presenting'
          : '';
  }

  function expand(on) {
    el('stage').classList.toggle('expanded', on);
    el('expand').textContent = on ? 'Shrink' : 'Expand';
  }
  el('expand').onclick = () => expand(!el('stage').classList.contains('expanded'));
  el('play').onclick = () => {
    el('play').hidden = true;
    relay?.play();
    peers.forEach((peer) => peer.play());
  };
  function sync({ people, presenter: owner }) {
    if (!dialog.open || (!joining && !self)) return;
    const me = people.find((m) => m.id === socket.id);
    if (!me) return;
    clearTimeout(timer);
    if (!self) {
      started = performance.now();
      const tick = () => {
        const secs = Math.floor((performance.now() - started) / 1000);
        el('live').lastElementChild.textContent =
          String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0');
      };
      tick();
      clock = setInterval(tick, 1000);
      report(
        !navigator.mediaDevices?.getUserMedia
          ? 'Listening only. Use HTTPS and allow microphone access.'
          : !navigator.mediaDevices?.getDisplayMedia
            ? 'You can watch presentations. Sharing needs a supported desktop browser.'
            : '',
      );
    }
    joining = false;
    self = me;
    members = people;
    presenter = owner;
    for (const [id, peer] of peers) {
      if (!people.some((p) => p.id === id && p.key === peer.key)) {
        peer.close();
        peers.delete(id);
      }
    }
    for (const m of people) {
      if (m === self) continue;
      if (!peers.has(m.id)) {
        const peer = cabinPeer({
          caller: people.indexOf(me) < people.indexOf(m),
          send: (packet) => {
            if (socket.connected && self?.key === me.key)
              socket.emit('cabin:signal', { ...packet, to: m.id, key: m.key, fromKey: me.key });
          },
          refresh: render,
          playBlocked: () => {
            el('play').hidden = false;
          },
        });
        peer.key = m.key;
        peers.set(m.id, peer);
        peer.track('audio', mic);
        peer.track('video', screen?.getVideoTracks()[0] || null);
      }
      peers.get(m.id).listen(m.mic);
    }
    render();
  }

  function stopMic() {
    if (mic) mic.stop();
    mic = null;
    setTrack('audio', null);
    if (socket?.connected && self) socket.emit('cabin:mic', false);
    render();
  }
  el('mic').onclick = async () => {
    if (!self || busyMic) return;
    if (mic) return stopMic();
    const token = generation;
    busyMic = true;
    report('');
    render();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      if (token !== generation) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mic = stream.getAudioTracks()[0];
      mic.onended = stopMic;
      setTrack('audio', mic);
      socket.emit('cabin:mic', true);
    } catch {
      if (token === generation) report('Microphone unavailable. Check site permissions and try again.');
    } finally {
      if (token === generation) {
        busyMic = false;
        render();
      }
    }
  };
  function stopScreen() {
    screen?.getTracks().forEach((t) => t.stop());
    screen = null;
    setTrack('video', null);
    if (socket?.connected && self) socket.emit('cabin:share', false);
    render();
  }
  let pendingScreen = null;
  el('share').onclick = async () => {
    if (!self || busyShare) return;
    if (screen) return stopScreen();
    const token = generation;
    busyShare = true;
    report('');
    render();
    let chosen;
    try {
      chosen = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 15, max: 30 } },
        audio: false,
      });
      if (token !== generation) return;
      pendingScreen = chosen;
      const granted = await socket.timeout(5000).emitWithAck('cabin:share', true);
      if (token !== generation) return;
      if (!granted) {
        report('Another guest is already presenting.');
        return;
      }
      const track = chosen.getVideoTracks()[0];
      if (track.readyState !== 'live') {
        stopScreen();
        return;
      }
      screen = chosen;
      track.onended = stopScreen;
      setTrack('video', track);
    } catch {
      if (token === generation) {
        if (chosen) socket.emit('cabin:share', false);
        report('Screen sharing did not start. Choose a window and allow sharing to try again.');
      }
    } finally {
      if (chosen !== screen) chosen?.getTracks().forEach((t) => t.stop());
      if (token === generation) {
        busyShare = false;
        pendingScreen = null;
        render();
      }
    }
  };

  function close() {
    if (!scene.cabinView) return;
    generation++;
    clearInterval(clock);
    clearTimeout(timer);
    if ((self || joining) && socket?.connected) socket.emit('cabin:leave');
    mic?.stop();
    for (const stream of [screen, pendingScreen]) stream?.getTracks().forEach((t) => t.stop());
    mic = screen = pendingScreen = self = presenter = null;
    busyMic = busyShare = joining = false;
    peers.forEach((peer) => peer.close());
    peers.clear();
    relay?.close();
    relay = null;
    members = [];
    el('video').srcObject = null;
    el('stage').hidden = el('play').hidden = true;
    el('people').replaceChildren();
    expand(false);
    scene.cabinView = false;
    scene.camYaw = oldYaw;
    scene.camera.layers.set(0);
    if (scene.activeDeskName === 'Meeting cabin') scene.restorePosition(origin);
    document.body.classList.remove('in-cabin');
    dialog.close();
    window.dispatchEvent(new Event('resize'));
  }
  el('exit').onclick = close;
  dialog.oncancel = (e) => {
    e.preventDefault();
    if (el('stage').classList.contains('expanded')) expand(false);
    else close();
  };
  window.addEventListener('pagehide', close);
  el('join').onclick = () => {
    if (window.soloRequest) {
      const live = document.getElementById('invite-cafe').dataset.server;
      if (live) location.assign(live);
      else report('Open the multiplayer café to join.');
      return;
    }
    if (!socket?.connected || self || joining) return;
    relay = cabinRelay(
      (kind, bytes) => {
        if (socket.connected && self && socket.io.engine.transport.writable)
          socket.emit('cabin:media', kind, self.key, bytes);
      },
      report,
      () => {
        el('play').hidden = false;
      },
    );
    relay.play();
    joining = true;
    render();
    socket.emit('cabin:join');
    timer = setTimeout(() => {
      if (!joining) return;
      close();
      toast('Cabin unavailable. Please reconnect and retry.');
    }, 7000);
  };
  function open() {
    if (!scene.localPlayer || !scene.cabin || dialog.open) return;
    closeMenus();
    scene.keys = {};
    scene.hoverRing.visible = false;
    scene.moveTarget = scene.pendingSeat = null;
    scene.targetRing.visible = false;
    scene.emitMoveState(false, true);
    origin = {
      x: scene.localPlayer.position.x * 16,
      y: scene.localPlayer.position.z * 16,
      facing: scene.facing,
      isSitting: false,
      activeDeskName: null,
    };
    oldYaw = scene.camYaw;
    scene.cabinView = true;
    scene.camera.layers.set(1);
    document.body.classList.add('in-cabin');
    dialog.showModal();
    window.dispatchEvent(new Event('resize'));
    report(
      window.soloRequest
        ? 'You’re in solo mode. Join from the live café to talk.'
        : !socket?.connected
          ? 'Waiting for the café server…'
          : !window.RTCPeerConnection
            ? 'Voice requires a browser with WebRTC support.'
            : '',
    );
    render();
  }
  el('open').onclick = open;
  socket?.on('cabin:state', sync);
  socket?.on('cabin:count', (value) => {
    count = value;
    updateCount();
    if (dialog.open) render();
  });
  socket?.on('cabin:full', () => {
    relay?.close();
    relay = null;
    joining = false;
    report('All four chairs are taken. A seat will open when someone leaves.');
    render();
  });
  socket?.on('cabin:media', (id, key, kind, bytes) => {
    const sender = members.find((m) => m.id === id && m.key === key);
    if (sender && peers.get(id)?.relay && (kind === 'voice' ? sender.mic : presenter === id))
      relay?.receive(id, kind, bytes);
  });
  socket?.on('cabin:signal', (packet) => {
    const peer = peers.get(packet.from);
    if (peer && packet.key === peer.key && self?.key === packet.toKey) peer.receive(packet);
  });
  socket?.on('disconnect', () => {
    if (dialog.open) {
      close();
      toast('Connection lost. Your microphone and screen are off.');
    }
    count = 0;
    updateCount();
  });
  scene.updateCabinCount = updateCount;
  return open;
}
