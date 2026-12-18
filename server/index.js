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
const express = require('express');
const { Server } = require('socket.io');
const store = require('./store');

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// Active connected multiplayer avatars in the cafe
const players = new Map();

app.use(express.json());
app.use(express.static(PUBLIC_DIR));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', app: '2am-cafe', phase: 9, online: players.size });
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

  socket.on('player:join', (payload) => {
    const avatar = sanitizeAvatar(payload?.avatar);
    const name = sanitizeName(payload?.name);
    const isOwner = avatar.preset === 'gauri';

    const player = {
      id: socket.id,
      name,
      avatar,
      x: isOwner ? 120 : 196,
      y: isOwner ? 88 : 138,
      facing: 'down',
      isMoving: false,
      isSitting: false,
      activeDeskName: null
    };

    players.set(socket.id, player);

    // Send full list of current players to the newcomer
    socket.emit('players:snapshot', Array.from(players.values()));
    // Notify existing players of the new friend
    socket.broadcast.emit('player:joined', player);
    io.emit('players:count', players.size);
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

    io.emit('chat:message', cleanMessage);
  });

  socket.on('disconnect', (reason) => {
    console.log(`[Socket.IO] Client disconnected: ${socket.id} (${reason})`);
    if (players.delete(socket.id)) {
      io.emit('player:left', { id: socket.id });
      io.emit('players:count', players.size);
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`2 A.M. Study Cafe server running at http://localhost:${PORT}`);
});
