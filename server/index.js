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
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const store = require('./store');

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// Private Owner / Host passcode (set HOST_KEY in Render/Railway environment variables!)
const HOST_KEY = process.env.HOST_KEY || 'gauri-2am-owner';
const hostSessions = new Set(); // active verified host bearer tokens
const hostSockets = new Set();  // verified host socket IDs

function isValidHostToken(token) {
  return typeof token === 'string' && hostSessions.has(token);
}

function getHostTokenFromReq(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return req.headers['x-host-token'] || '';
}

// Active connected multiplayer avatars & recent cafe activity log (Owner-only!)
const players = new Map();
const recentActivity = [];

function logActivity(text) {
  const entry = { text, timestamp: Date.now() };
  recentActivity.unshift(entry);
  if (recentActivity.length > 35) recentActivity.pop();
  hostSockets.forEach((sid) => {
    io.to(sid).emit('host:activity', entry);
  });
}

app.use(express.json());
app.use(express.static(PUBLIC_DIR));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', app: '2am-cafe', phase: 10, online: players.size });
});

// ---------------------------------------------------------------------------
// Phase 3 & 4 REST API: Tasks, Coffee Badges, Tiers, Desk & Shop
// ---------------------------------------------------------------------------
app.get('/api/state', (_req, res) => {
  res.json(store.getState());
});

app.post('/api/tasks', (req, res) => {
  const { title, topic } = req.body || {};
  const result = store.addTask(title, topic);
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
  return res.status(201).json(result);
});

app.patch('/api/tasks/:id/complete', (req, res) => {
  const result = store.completeTask(req.params.id, req.body?.studentName);
  if (result.error) {
    return res.status(404).json({ error: result.error });
  }
  io.emit('leaderboards:updated', result.state.leaderboards);
  return res.json(result);
});

app.delete('/api/tasks/:id', (req, res) => {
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
  const result = store.addNote(req.body || {});
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
  io.emit('notes:updated', result.state.notes);
  io.emit('leaderboards:updated', result.state.leaderboards);
  return res.status(201).json(result);
});

app.delete('/api/notes/:id', (req, res) => {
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
  const result = store.upvoteMentor(req.params.id);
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
  const result = store.upvoteProject(req.params.id);
  if (result.error) {
    return res.status(404).json({ error: result.error });
  }
  io.emit('leaderboards:updated', result.state.leaderboards);
  return res.json(result);
});

// ---------------------------------------------------------------------------
// Custom Friend Avatars (Study Buddies persisted in Cafe + Live Sync)
// ---------------------------------------------------------------------------
app.post('/api/friends', (req, res) => {
  const result = store.saveFriendAvatar(req.body || {});
  io.emit('friends:updated', result.state.friendAvatars);
  return res.status(201).json(result);
});

app.delete('/api/friends/:id', (req, res) => {
  const result = store.deleteFriendAvatar(req.params.id);
  if (result.error) {
    return res.status(404).json({ error: result.error });
  }
  io.emit('friends:updated', result.state.friendAvatars);
  return res.json(result);
});

// Owner / Host Authentication (ONLY Gauri can verify & unlock Owner mode)
app.post('/api/host/login', (req, res) => {
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (!passcode || passcode !== HOST_KEY) {
    return res.status(401).json({ error: 'Invalid owner passcode.' });
  }
  const token = crypto.randomBytes(24).toString('hex');
  hostSessions.add(token);
  return res.json({ ok: true, token });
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
    players: Array.from(players.values()),
    activity: recentActivity,
    bigScreen: store.getState().bigScreen
  });
});

// ---------------------------------------------------------------------------
// Phase 5 Socket.IO: Multiplayer Avatars & Live Chat
// ---------------------------------------------------------------------------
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

io.on('connection', (socket) => {
  console.log(`[Socket.IO] Client connected: ${socket.id}`);

  socket.on('host:auth', (payload, cb) => {
    const token = typeof payload?.token === 'string' ? payload.token : '';
    if (!isValidHostToken(token)) {
      if (typeof cb === 'function') cb({ ok: false });
      return;
    }
    hostSockets.add(socket.id);
    const player = players.get(socket.id);
    if (player) player.isHost = true;
    socket.emit('host:activity:snapshot', recentActivity);
    socket.emit('players:snapshot', Array.from(players.values()));
    if (typeof cb === 'function') cb({ ok: true });
  });

  socket.on('player:join', (payload) => {
    const avatar = sanitizeAvatar(payload?.avatar);
    const name = sanitizeName(payload?.name);
    const verifiedHost = isValidHostToken(payload?.hostToken);
    if (verifiedHost) {
      hostSockets.add(socket.id);
    }

    const player = {
      id: socket.id,
      name: verifiedHost ? 'Gauri' : name,
      avatar: verifiedHost ? { preset: 'gauri', outfitVibe: 'original', accessory: 'none' } : avatar,
      isHost: verifiedHost,
      x: verifiedHost ? 120 : 196,
      y: verifiedHost ? 88 : 138,
      facing: 'down',
      isMoving: false,
      isSitting: false,
      activeDeskName: null,
      typingDraft: ''
    };

    players.set(socket.id, player);

    // Strip private typing drafts from snapshots sent to regular guests
    const safeList = Array.from(players.values()).map((p) => (
      verifiedHost ? p : { ...p, typingDraft: '' }
    ));
    socket.emit('players:snapshot', safeList);
    if (verifiedHost) {
      socket.emit('host:activity:snapshot', recentActivity);
    }
    // Notify existing players of the new friend (never leak typing drafts)
    socket.broadcast.emit('player:joined', { ...player, typingDraft: '' });
    io.emit('players:count', players.size);
    logActivity(`${player.name}${player.isHost ? ' (Owner/Host)' : ''} entered the cafe.`);
  });

  socket.on('player:update', (payload) => {
    const targetId = payload?.targetId && players.has(payload.targetId)
      ? payload.targetId
      : socket.id;
    const existing = players.get(targetId);
    if (!existing) return;

    existing.name = sanitizeName(payload?.name);
    existing.avatar = sanitizeAvatar(payload?.avatar);
    io.emit('player:updated', existing);
  });

  socket.on('player:move', (payload) => {
    const existing = players.get(socket.id);
    if (!existing || !payload) return;

    if (Number.isFinite(payload.x)) existing.x = payload.x;
    if (Number.isFinite(payload.y)) existing.y = payload.y;
    if (typeof payload.facing === 'string') existing.facing = payload.facing;
    existing.isMoving = Boolean(payload.isMoving);
    existing.isSitting = Boolean(payload.isSitting);
    existing.sitMode = payload.sitMode === 'sofa' ? 'sofa' : 'desk';
    existing.activeDeskName = typeof payload.activeDeskName === 'string'
      ? payload.activeDeskName
      : null;

    socket.broadcast.emit('player:moved', {
      id: socket.id,
      x: existing.x,
      y: existing.y,
      facing: existing.facing,
      isMoving: existing.isMoving,
      isSitting: existing.isSitting,
      sitMode: existing.sitMode,
      activeDeskName: existing.activeDeskName
    });
  });

  // Live typing preview sent ONLY to verified Owner/Host sockets!
  socket.on('player:typing', (payload) => {
    const existing = players.get(socket.id);
    if (!existing) return;
    const draft = typeof payload?.text === 'string' ? payload.text.slice(0, 140) : '';
    existing.typingDraft = draft;
    hostSockets.forEach((sid) => {
      if (sid === socket.id) return;
      io.to(sid).emit('player:typing', {
        id: socket.id,
        name: existing.name,
        text: draft
      });
    });
  });

  // Phase 6: Joke Kick between avatars
  socket.on('player:kick', (payload) => {
    const kicker = players.get(socket.id);
    const target = players.get(payload?.targetId);
    if (!kicker || !target || kicker.id === target.id) return;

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
    const cleanMessage = {
      id: socket.id,
      sender: activePlayer?.name || sanitizeName(payload?.sender),
      text: rawText.slice(0, 140),
      timestamp: Date.now()
    };

    if (activePlayer) {
      activePlayer.typingDraft = '';
      io.emit('player:typing', { id: socket.id, name: activePlayer.name, text: '' });
    }
    io.emit('chat:message', cleanMessage);
    logActivity(`${cleanMessage.sender}: "${cleanMessage.text}"`);
  });

  socket.on('disconnect', (reason) => {
    console.log(`[Socket.IO] Client disconnected: ${socket.id} (${reason})`);
    hostSockets.delete(socket.id);
    const leaving = players.get(socket.id);
    if (players.delete(socket.id)) {
      io.emit('player:left', { id: socket.id });
      io.emit('players:count', players.size);
      if (leaving) logActivity(`${leaving.name} left the cafe.`);
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`2 A.M. Study Cafe server running at http://localhost:${PORT}`);
});
