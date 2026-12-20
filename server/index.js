/**
 * 2 A.M. — Late-Night Study Cafe Server
 * --------------------------------------
 * Phase 5:
 *  - Serves static frontend files from /public via Express.
 *  - Exposes JSON-backed REST APIs for study tasks, coffee badges, tiers,
 *    personal desk ownership, and decoration shop.
 *  - Syncs multiplayer avatars, custom avatar looks, movement, sitting state,
 *    and chat messages in real time over Socket.IO.
 */

const path = require('path');
// This branch runs Café 2. Configure storage before store.js captures its path.
if (require.main === module) {
  process.env.CAFE_DATA_DIR = path.join(__dirname, 'second-data');
  process.env.CAFE_INIT = '1';
}
const http = require('http');
const { budget, sessions, visitor, actorFromCookie } = require('./access');
const express = require('express');
const { Server } = require('socket.io');
const store = require('./store');
const { tracker, spawn } = require('./movement');
const cafeDrinks = require('../public/cafe-menu');

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 65536, // Accommodate a capped JPEG frame, including polling overhead.
  allowRequest(req, done) {
    const origin = req.headers.origin;
    done(null, !origin || origin === 'https://' + req.headers.host || origin === 'http://' + req.headers.host);
  }
});

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// Private Owner / Host passcode (set HOST_KEY in Render/Railway environment variables!)
const HOST_KEY = process.env.HOST_KEY?.trim();
const hostSockets = new Map();
const hostSessions = sessions(token => {
  for (const [id, current] of hostSockets) {
    if (current !== token) continue;
    hostSockets.delete(id);
    const player = players.get(id);
    if (player) {
      player.isHost = false;
      io.emit('player:updated', publicPlayer(player));
    }
    io.to(id).emit('host:revoked');
  }
});
const isValidHostToken = hostSessions.valid;
const allowLogin = budget(5, 60000);
// A whole class can share one school gateway. Keep both a visitor budget
// and an aggregate ceiling, with the separate passcode limit still per IP.
const allowWrite = budget(90, 60000);
const allowNetwork = budget(1800, 60000);

function getHostTokenFromReq(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return req.headers['x-host-token'] || '';
}

// Active connected multiplayer avatars & recent cafe activity log (Owner-only!)
function publicPlayer(player) {
  const { id, name, avatar, isHost, x, y, facing, isMoving, isSitting,
    sitMode, activeDeskName } = player;
  return { id, name, avatar, isHost, x, y, facing, isMoving, isSitting,
    sitMode, activeDeskName };
}

const players = new Map();
const recentActivity = [];

function logActivity(text) {
  const entry = { text, timestamp: Date.now() };
  recentActivity.unshift(entry);
  if (recentActivity.length > 35) recentActivity.pop();
  hostSockets.forEach((token, sid) => {
    io.to(sid).emit('host:activity', entry);
  });
}

app.use(express.json({ limit: '16kb' }));
app.use('/api', visitor, store.withVisitor, (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.method === 'GET') return next();
  const origin = req.headers.origin;
  if (req.headers['sec-fetch-site'] === 'cross-site' ||
      (origin && origin !== 'https://' + req.headers.host && origin !== 'http://' + req.headers.host)) {
    return res.status(403).json({ error: 'Same-origin requests only.' });
  }
  if (!allowWrite(req.actor) || !allowNetwork(req.ip)) return res.status(429).json({ error: 'Please slow down.' });
  const json = res.json.bind(res);
  res.json = result => {
    if (result?.state) io.emit('state:revision', result.state.revision);
    return json(result);
  };
  next();
});

function requireEditor(req, res, next) {
  const id = req.params.id ?? req.body?.id;
  if (id == null || isValidHostToken(getHostTokenFromReq(req)) ||
      (typeof id === 'string' && store.canEdit(id, req.actor))) return next();
  res.status(403).json({ error: 'Only the creator or café host can edit this.' });
}

const fontDir = path.dirname(require.resolve('@fontsource/pixelify-sans'));
for (const weight of [400,700]) {
  app.get('/vendor/pixel-' + weight + '.woff2', (req,res) =>
    res.sendFile(path.join(fontDir, 'files', 'pixelify-sans-latin-' + weight + '-normal.woff2')));
}
app.get('/vendor/pixel-LICENSE', (req,res) => res.sendFile(path.join(fontDir, 'LICENSE')));
const threeDir = path.dirname(require.resolve('three'));
app.get('/vendor/three-r160.min.js', (req, res) => res.sendFile(path.join(threeDir, 'three.min.js')));
app.get('/vendor/qrcode.js', (req, res) => res.sendFile(require.resolve('qrcode-generator')));
app.get('/vendor/three-LICENSE', (req, res) => res.sendFile(path.join(threeDir, '..', 'LICENSE')));
app.get(['/', '/index.html'], visitor);
app.use(express.static(PUBLIC_DIR));

app.get('/health', (_req, res) => {
  store.getState();
  res.json({ status: 'ok', app: '2am-cafe', phase: 10, online: players.size });
});

// ---------------------------------------------------------------------------
// Phase 3 & 4 REST API: Tasks, Coffee Badges, Tiers, Desk & Shop
// ---------------------------------------------------------------------------
function refreshStudy(key, revision) {
  if (revision) io.emit('state:revision', revision);
  (key ? io.to('visitor:' + key) : io).emit('study:refresh');
}

const sessionStarts = [];
function flushSessionStarts() {
  const requests = sessionStarts.splice(0);
  let results;
  try {
    results = store.startSessions(requests, refreshStudy);
  } catch (error) {
    for (const { next } of requests) next(error);
    return;
  }
  requests.forEach(({ res }, i) => {
    const result = results[i];
    res.status(result.error ? 409 : 200).json(result);
  });
}

function studyRequest(req, res, next) {
  const input = req.method === 'POST' ? { ...req.body } : null;
  if (input?.action === 'save') {
    input.name = sanitizeName(input.name);
    input.avatar = sanitizeAvatar(input.avatar);
  }
  if (input?.action === 'save' || input?.action === 'start') {
    sessionStarts.push({ actor: req.actor, input, res, next });
    if (sessionStarts.length === 1) setTimeout(flushSessionStarts, 25);
    return;
  }
  try {
    res.json(store.studyAction(req.actor, input, refreshStudy));
  } catch (error) {
    if (!error.studyError) throw error;
    res.status(409).json({error:error.message});
  }
}
app.get('/api/study',studyRequest);
app.post('/api/study',studyRequest);

app.get('/api/state', (_req, res) => {
  res.json(store.getState());
});

app.post('/api/tasks', (req, res) => {
  const { title, topic } = req.body || {};
  const result = store.addTask(title, topic, req.actor);
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
  return res.status(201).json(result);
});

app.patch('/api/tasks/:id/complete', requireEditor, (req, res) => {
  const result = store.completeTask(req.params.id, req.body?.studentName);
  if (result.error) {
    return res.status(404).json({ error: result.error });
  }
  io.emit('leaderboards:updated', result.state.leaderboards);
  return res.json(result);
});

app.delete('/api/tasks/:id', requireEditor, (req, res) => {
  const result = store.deleteTask(req.params.id);
  if (result.error) {
    return res.status(404).json({ error: result.error });
  }
  io.emit('leaderboards:updated', result.state.leaderboards);
  return res.json(result);
});

app.post('/api/welcome-coffee', (req, res) => {
  const result = store.claimWelcomeCoffee(req.body?.studentName);
  io.emit('leaderboards:updated', result.state.leaderboards);
  return res.json(result);
});

app.post('/api/desk/claim', (req, res) => {
  const { deskName } = req.body || {};
  const result = store.claimDesk(deskName);
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
  return res.json(result);
});

app.post('/api/shop/buy', (req, res) => {
  const { itemId } = req.body || {};
  const result = store.buyDecor(itemId);
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
  return res.json(result);
});

app.post('/api/desk/equip', (req, res) => {
  const { itemId, slot } = req.body || {};
  const result = store.equipDecor(itemId ?? null, slot);
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
  return res.json(result);
});

// ---------------------------------------------------------------------------
// Phase 7 REST API: Desk Note Sharing (broadcasts live over Socket.IO)
// ---------------------------------------------------------------------------
app.post('/api/notes', (req, res) => {
  const result = store.addNote(req.body || {}, req.actor);
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
  io.emit('notes:updated', result.state.notes);
  io.emit('leaderboards:updated', result.state.leaderboards);
  return res.status(201).json(result);
});

app.delete('/api/notes/:id', requireEditor, (req, res) => {
  const result = store.deleteNote(req.params.id);
  if (result.error) {
    return res.status(404).json({ error: result.error });
  }
  io.emit('notes:updated', result.state.notes);
  io.emit('leaderboards:updated', result.state.leaderboards);
  return res.json(result);
});

// ---------------------------------------------------------------------------
// Phase 8 REST API: Leaderboards (Students, Topics, Mentors/YT, Projects)
// ---------------------------------------------------------------------------
app.get('/api/leaderboards', (_req, res) => {
  res.json(store.getState().leaderboards);
});

app.post('/api/mentors', (req, res) => {
  const result = store.addMentor(req.body || {});
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
  io.emit('leaderboards:updated', result.state.leaderboards);
  return res.status(201).json(result);
});

app.post('/api/mentors/:id/upvote', (req, res) => {
  const result = store.upvoteMentor(req.params.id, req.actor);
  if (result.error) {
    return res.status(404).json({ error: result.error });
  }
  io.emit('leaderboards:updated', result.state.leaderboards);
  return res.json(result);
});

app.post('/api/projects', (req, res) => {
  const result = store.addProject(req.body || {});
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
  io.emit('leaderboards:updated', result.state.leaderboards);
  return res.status(201).json(result);
});

app.post('/api/projects/:id/upvote', (req, res) => {
  const result = store.upvoteProject(req.params.id, req.actor);
  if (result.error) {
    return res.status(404).json({ error: result.error });
  }
  io.emit('leaderboards:updated', result.state.leaderboards);
  return res.json(result);
});

// ---------------------------------------------------------------------------
// Custom Friend Avatars (Study Buddies persisted in Cafe + Live Sync)
// ---------------------------------------------------------------------------
app.post('/api/friends', requireEditor, (req, res) => {
  const result = store.saveFriendAvatar(req.body || {}, req.actor);
  io.emit('friends:updated', result.state.friendAvatars);
  return res.status(201).json(result);
});

app.delete('/api/friends/:id', requireEditor, (req, res) => {
  const result = store.deleteFriendAvatar(req.params.id);
  if (result.error) {
    return res.status(404).json({ error: result.error });
  }
  io.emit('friends:updated', result.state.friendAvatars);
  return res.json(result);
});

// Owner / Host Authentication (ONLY Gauri can verify & unlock Owner mode)
app.post('/api/host/login', (req, res) => {
  if (!HOST_KEY) return res.status(503).json({ error: 'Host login is disabled.' });
  if (!allowLogin(req.ip)) return res.status(429).json({ error: 'Try again in a minute.' });
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (!passcode || passcode !== HOST_KEY) {
    return res.status(401).json({ error: 'Invalid owner passcode.' });
  }
  res.json({ ok: true, token: hostSessions.issue() });
});

app.post('/api/host/logout', (req, res) => {
  hostSessions.revoke(getHostTokenFromReq(req));
  res.sendStatus(204);
});

app.get('/api/host/verify', (req, res) => {
  const token = getHostTokenFromReq(req);
  if (!isValidHostToken(token)) {
    return res.status(401).json({ ok: false });
  }
  return res.json({ ok: true });
});

// Big 3D Screen above the Cafe Owner (ONLY verified owner can update!)
app.post('/api/screen', (req, res) => {
  const token = getHostTokenFromReq(req);
  if (!isValidHostToken(token)) {
    return res.status(403).json({ error: 'Owner login required to update the Big Screen.' });
  }
  const result = store.updateBigScreen(req.body || {});
  io.emit('screen:updated', result.bigScreen);
  logActivity(`Big Screen updated → ${result.bigScreen.mode === 'leaderboard' ? `Leaderboard (${result.bigScreen.leaderboardTab})` : result.bigScreen.message}`);
  return res.json(result);
});

app.get('/api/host/overview', (req, res) => {
  const token = getHostTokenFromReq(req);
  if (!isValidHostToken(token)) {
    return res.status(403).json({ error: 'Owner login required.' });
  }
  res.json({
    online: players.size,
    players: Array.from(players.values(), publicPlayer),
    activity: recentActivity,
    bigScreen: store.getState().bigScreen
  });
});

// ---------------------------------------------------------------------------
// Phase 5 Socket.IO: Multiplayer Avatars & Live Chat
// ---------------------------------------------------------------------------
app.use((error, req, res, next) => {
  if (error.status && error.status < 500) return res.status(error.status).json({ error: 'Invalid request.' });
  console.error('Café storage unavailable:', error.code || error.name);
  res.status(503).json({ error: 'Café data unavailable. No reset performed.' });
});

function sanitizeName(name) {
  const clean = typeof name === 'string' ? name.trim().slice(0, 18) : '';
  return clean || 'Student';
}

function sanitizeAvatar(raw) {
  if (!raw || typeof raw !== 'object') {
    return { preset: 'gauri', outfitVibe: 'original', accessory: 'none' };
  }
  const allowedPresets = ['gauri', 'avatar2', 'avatar3', 'avatar4', 'avatar5', 'custom'];
  const preset = allowedPresets.includes(raw.preset) ? raw.preset : 'gauri';

  if (preset !== 'custom') {
    return {
      preset,
      outfitVibe: String(raw.outfitVibe || 'original').slice(0, 20),
      accessory: String(raw.accessory || 'none').slice(0, 20)
    };
  }
  return {
    preset: 'custom',
    hairStyle: String(raw.hairStyle || 'short').slice(0, 20),
    hairColor: String(raw.hairColor || 'midnight').slice(0, 20),
    skinTone: String(raw.skinTone || 'warm').slice(0, 20),
    topColor: String(raw.topColor || 'indigo-hoodie').slice(0, 24),
    pantsColor: String(raw.pantsColor || 'denim').slice(0, 20),
    accessory: String(raw.accessory || 'none').slice(0, 20)
  };
}

const rooftop = require('./roof')(io, players);
const cabin = require('./cabin')(io, players, publicPlayer);
const broadcastMove = require('./presence')(io, players);
const raisedHands = new Set();
function sendHands() {
  for (const id of hostSockets.keys()) io.to(id).emit('class:hands', [...raisedHands]);
}
const departures = new Map();
io.on('connection', (socket) => {
  socket.join(socket.handshake.auth?.movement === 'frames' ? 'frames' : 'individual');
  rooftop(socket);
  cabin.attach(socket);
  const actor = actorFromCookie(socket.request);
  if (actor) {
    const room = 'visitor:' + actor;
    socket.join(room);
    clearTimeout(departures.get(actor));
    departures.delete(actor);
    socket.on('disconnect', () => {
      if (io.sockets.adapter.rooms.has(room)) return;
      const timer = setTimeout(() => {
        departures.delete(actor);
        try {
          store.leaveTable(actor, () => io.emit('study:refresh'));
        } catch {
          console.error('Could not release study seat.');
        }
      },60000);
      timer.unref();
      departures.set(actor,timer);
    });
  }
  const validMove = tracker(players);
  const media = budget(28, 1000);
  const signals = budget(90, 3000);
  const allowed = budget(40, 1000);
  const social = budget(8, 3000);
  const kick = budget(1, 3000);
  let typingTimer;
  function typing(active) {
    clearTimeout(typingTimer);
    for (const id of hostSockets.keys()) {
      io.to(id).emit('player:typing', { id: socket.id, active });
    }
    if (active) typingTimer = setTimeout(() => typing(false), 3000);
  }
  socket.use(([event], next) => {
    if (event === 'cabin:leave') return next();
    if (event === 'cabin:media') return media('all') ? next() : undefined;
    if (event === 'cabin:signal') return signals('all') ? next() : undefined;
    if (!allowed('all')) return;
    if (event === 'player:move' || social(event)) next();
  });

  socket.on('host:auth', (payload, cb) => {
    const token = typeof payload?.token === 'string' ? payload.token : '';
    if (!isValidHostToken(token)) {
      if (typeof cb === 'function') cb({ ok: false });
      return;
    }
    hostSockets.set(socket.id, token);
    const player = players.get(socket.id);
    if (player) {
      player.isHost = true;
      player.name = 'Gauri';
      player.avatar = sanitizeAvatar({ preset: 'gauri' });
      io.emit('player:updated', publicPlayer(player));
    }
    socket.emit('host:activity:snapshot', recentActivity);
    socket.emit('class:hands', [...raisedHands]);
    socket.emit('players:snapshot', Array.from(players.values(), publicPlayer));
    if (typeof cb === 'function') cb({ ok: true });
  });

  socket.on('player:join', (payload) => {
    if (players.has(socket.id)) return;
    const avatar = sanitizeAvatar(payload?.avatar);
    const name = sanitizeName(payload?.name);
    const verifiedHost = isValidHostToken(payload?.hostToken);
    if (payload?.hostToken && !verifiedHost) socket.emit('host:revoked');
    if (verifiedHost) {
      hostSockets.set(socket.id, payload.hostToken);
    }

    const player = {
      id: socket.id,
      name: verifiedHost ? 'Gauri' : name,
      avatar: verifiedHost ? { preset: 'gauri', outfitVibe: 'original', accessory: 'none' } : avatar,
      isHost: verifiedHost,
      x: verifiedHost ? 120 : 184,
      y: verifiedHost ? 88 : 136,
      facing: 'down',
      isMoving: false,
      isSitting: false,
      activeDeskName: null
    };

    const position = spawn(players, player, player.x, player.y);
    if (!position) return socket.emit('cafe:full');
    Object.assign(player, position);
    players.set(socket.id, player);
    socket.emit('player:position', publicPlayer(player));

    // Only send public presence fields, including to the dashboard.
    socket.emit('players:snapshot', Array.from(players.values(), publicPlayer));
    if (verifiedHost) {
      socket.emit('host:activity:snapshot', recentActivity);
      socket.emit('class:hands', [...raisedHands]);
    }
    // Notify existing players of the new friend (never leak typing drafts)
    socket.broadcast.emit('player:joined', publicPlayer(player));
    io.emit('players:count', players.size);
    logActivity(`${player.name}${player.isHost ? ' (Owner/Host)' : ''} entered the cafe.`);
  });

  socket.on('player:update', (payload) => {
    const targetId = payload?.targetId || socket.id;
    if (!players.has(socket.id) || (targetId !== socket.id &&
        !isValidHostToken(hostSockets.get(socket.id)))) return;
    const existing = players.get(targetId);
    if (!existing) return;

    existing.name = sanitizeName(payload?.name);
    existing.avatar = sanitizeAvatar(payload?.avatar);
    io.emit('player:updated', publicPlayer(existing));
    if (cabin.has(existing.id)) cabin.publish();
  });

  socket.on('player:move', (payload) => {
    const existing = players.get(socket.id);
    if (!existing || !payload || cabin.has(socket.id)) return;

    if (!validMove(existing, payload)) {
      if (existing.isMoving) {
        existing.isMoving = false;
        broadcastMove(socket, existing);
      }
      socket.emit('player:position', publicPlayer(existing), payload.isSitting ? 'seat' : 'blocked');
      return;
    }
    existing.x = payload.x;
    existing.y = payload.y;
    existing.facing = payload.facing;
    existing.isMoving = Boolean(payload.isMoving);
    existing.isSitting = Boolean(payload.isSitting);
    existing.sitMode = payload.sitMode === 'sofa' ? 'sofa' : 'desk';
    existing.activeDeskName = existing.isSitting
      ? payload.activeDeskName
      : null;

    broadcastMove(socket, existing);
  });

  socket.on('class:help', (raised, reply) => {
    const player = players.get(socket.id);
    if (!player || typeof raised !== 'boolean') return;
    if (raised && !hostSockets.size) {
      if (typeof reply === 'function') reply({ error: 'Gauri is offline. Try again when she joins.' });
      return;
    }
    if (raised) raisedHands.add(socket.id);
    else raisedHands.delete(socket.id);
    sendHands();
    if (typeof reply === 'function') reply({ raised });
  });

  socket.on('class:resolve', id => {
    if (!isValidHostToken(hostSockets.get(socket.id)) || !raisedHands.delete(id)) return;
    io.to(id).emit('class:resolved');
    sendHands();
  });

  const order = budget(1, 2500);
  socket.on('cafe:order', (index, reply) => {
    const player = players.get(socket.id);
    if (!player || !Number.isInteger(index) || !cafeDrinks[index]) return;
    if (!order('drink')) {
      if (typeof reply === 'function') reply(false);
      return;
    }
    io.emit('cafe:served', { id: socket.id, index });
    logActivity(player.name + ' ordered ' + cafeDrinks[index].name);
    if (typeof reply === 'function') reply(true);
  });

  // Only a short-lived boolean leaves this handler.
  socket.on('player:typing', payload => {
    if (players.has(socket.id)) typing(payload?.active === true);
  });

  socket.on('player:kick', (payload) => {
    const kicker = players.get(socket.id);
    const target = players.get(payload?.targetId);
    if (!kick(socket.id) || !kicker || !target || kicker.id === target.id) return;

    if (cabin.has(kicker.id) || cabin.has(target.id)) return;
    const rawDx = target.x - kicker.x;
    const rawDy = target.y - kicker.y;
    const dist = Math.hypot(rawDx, rawDy) || 1;

    // Ignore kicks from across the entire cafe (generous 96px range)
    if (dist > 96) return;

    io.emit('player:kicked', {
      fromId: kicker.id,
      fromName: kicker.name,
      targetId: target.id,
      targetName: target.name,
      dx: rawDx / dist,
      dy: rawDy / dist
    });
  });

  socket.on('chat:message', (payload) => {
    const rawText = typeof payload?.text === 'string' ? payload.text.trim() : '';
    if (!rawText) return;

    const activePlayer = players.get(socket.id);
    if (!activePlayer) return;
    const cleanMessage = {
      id: socket.id,
      sender: activePlayer?.name || sanitizeName(payload?.sender),
      text: rawText.slice(0, 140),
      timestamp: Date.now()
    };

    typing(false);
    io.emit('chat:message', cleanMessage);
    logActivity(`${cleanMessage.sender}: "${cleanMessage.text}"`);
  });

  socket.on('disconnect', (reason) => {
    console.log(`[Socket.IO] Client disconnected: ${socket.id} (${reason})`);
    clearTimeout(typingTimer);
    hostSockets.delete(socket.id);
    if (raisedHands.delete(socket.id)) sendHands();
    const leaving = players.get(socket.id);
    if (players.delete(socket.id)) {
      io.emit('player:left', { id: socket.id });
      io.emit('players:count', players.size);
      if (leaving) logActivity(`${leaving.name} left the cafe.`);
    }
  });
});

if (require.main === module) server.listen(PORT, '0.0.0.0', () => {
  console.log(`Café 2 (temporary storage) running at http://localhost:${server.address().port}`);
});

module.exports = { server, io };
