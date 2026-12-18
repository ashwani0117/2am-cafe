/**
 * Simple JSON File Persistence for "2 A.M." Study Cafe
 * ----------------------------------------------------
 * Phase 4 adds:
 *  - Personal desk ownership (ownedDesk)
 *  - Decoration shop catalog (DECOR_CATALOG)
 *  - Purchased decorations (unlockedDecor) & 3 desk slots (placedDecor)
 *    paid for with spendable `coffeeBalance` (while `totalCoffees` keeps
 *    your Membership Tier progress permanently!).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

const VALID_TOPICS = ['DSA', 'DBMS', 'OS', 'Networks', 'Projects'];

const VALID_DESKS = [
  'Window Desk #1',
  'Window Desk #2',
  'Window Desk #3',
  'Center Desk #4',
  'Center Desk #5',
  'Library Desk #6',
  'Library Desk #7',
  'Tatami Study #8',
  'Pondside Desk #9',
  'Lantern Desk #10'
];

const MEMBERSHIP_TIERS = [
  { name: 'Night Owl', minCoffees: 0, badge: '🌙', color: '#9bafc1' },
  { name: 'Espresso Coder', minCoffees: 3, badge: '☕', color: '#f4a261' },
  { name: 'Matcha Architect', minCoffees: 6, badge: '🍵', color: '#52b788' },
  { name: 'Lantern Scholar', minCoffees: 10, badge: '🏮', color: '#ffb703' },
  { name: '2 A.M. Legend', minCoffees: 15, badge: '👑', color: '#f29cb8' }
];

const DECOR_CATALOG = [
  {
    id: 'matcha',
    name: 'Steaming Matcha',
    description: 'Warm matcha cup for late-night debugging.',
    cost: 1,
    frame: 0
  },
  {
    id: 'bonsai',
    name: 'Mini Pine Bonsai',
    description: 'A calm little desk bonsai.',
    cost: 2,
    frame: 1
  },
  {
    id: 'desk-lantern',
    name: 'Paper Desk Lantern',
    description: 'Casts a warm amber lantern glow.',
    cost: 2,
    frame: 2
  },
  {
    id: 'cs-books',
    name: 'CS Books & Notes',
    description: 'OS/DBMS stack with a pink lotus note.',
    cost: 3,
    frame: 3
  },
  {
    id: 'koi-bowl',
    name: 'Mini Koi Bowl',
    description: 'Tiny goldfish swimming on your desk.',
    cost: 4,
    frame: 4
  },
  {
    id: 'lucky-cat',
    name: 'Lucky Neko',
    description: 'Golden-bell cat for exam luck.',
    cost: 5,
    frame: 5
  }
];

function createDefaultStore() {
  return {
    totalCoffees: 0,
    coffeeBalance: 0,
    claimedWelcomeCoffee: false,
    ownedDesk: null,
    unlockedDecor: [],
    placedDecor: [null, null, null],
    studentStats: {
      Gauri: { coffees: 2, tasksDone: 1 },
      Divya: { coffees: 1, tasksDone: 1 },
      Yuri: { coffees: 1, tasksDone: 1 },
      Michael: { coffees: 1, tasksDone: 1 },
      JJ: { coffees: 1, tasksDone: 1 }
    },
    friendAvatars: [
      {
        id: 'buddy-divya',
        name: 'Divya',
        seatName: 'Window Desk #2',
        avatar: { preset: 'avatar3', outfitVibe: 'original', accessory: 'none' }
      },
      {
        id: 'buddy-yuri',
        name: 'Yuri',
        seatName: 'Bookshelf Sofa',
        avatar: { preset: 'avatar2', outfitVibe: 'original', accessory: 'none' }
      },
      {
        id: 'buddy-michael',
        name: 'Michael',
        seatName: 'Library Desk #6',
        avatar: { preset: 'avatar4', outfitVibe: 'original', accessory: 'none' }
      },
      {
        id: 'buddy-jj',
        name: 'JJ',
        seatName: 'Pondside Desk #9',
        avatar: { preset: 'avatar5', outfitVibe: 'original', accessory: 'none' }
      }
    ],
    mentors: [
      { id: 'm-striver', name: 'Striver (takeUforward)', topic: 'DSA', votes: 5, addedBy: 'Gauri' },
      { id: 'm-abdul', name: 'Abdul Bari', topic: 'OS', votes: 4, addedBy: 'Gauri' },
      { id: 'm-gatesmashers', name: 'Gate Smashers', topic: 'DBMS', votes: 4, addedBy: 'Gauri' },
      { id: 'm-neso', name: 'Neso Academy', topic: 'Networks', votes: 3, addedBy: 'Gauri' }
    ],
    projects: [
      { id: 'p-2am', name: '2 A.M. Study Cafe', stack: 'Phaser 3 + Socket.IO', author: 'Gauri', votes: 5 },
      { id: 'p-queryviz', name: 'SQL Query Visualizer', stack: 'Node.js + SQLite', author: 'Gauri', votes: 2 }
    ],
    notes: [
      {
        id: crypto.randomUUID(),
        deskName: 'Window Desk #1',
        author: 'Gauri',
        topic: 'DSA',
        title: 'BFS vs DFS Cheat Sheet',
        content: 'Use BFS for shortest path in unweighted graphs (queue). Use DFS for cycle detection & topological sort (recursion/stack).',
        createdAt: Date.now()
      }
    ],
    tasks: [
      {
        id: crypto.randomUUID(),
        title: 'Solve 2 Graph / BFS problems',
        topic: 'DSA',
        completed: false,
        createdAt: Date.now()
      },
      {
        id: crypto.randomUUID(),
        title: 'Review 3NF & BCNF normalization',
        topic: 'DBMS',
        completed: false,
        createdAt: Date.now()
      }
    ]
  };
}

function normalizePlaced(raw) {
  const slots = [null, null, null];
  if (!Array.isArray(raw)) return slots;
  for (let i = 0; i < 3; i++) {
    const val = raw[i];
    slots[i] = typeof val === 'string' ? val : null;
  }
  return slots;
}

function readStore() {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      const initial = createDefaultStore();
      writeStore(initial);
      return initial;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const defaults = createDefaultStore();
    return {
      totalCoffees: Number(parsed.totalCoffees) || 0,
      coffeeBalance: Number(parsed.coffeeBalance) || 0,
      claimedWelcomeCoffee: Boolean(parsed.claimedWelcomeCoffee),
      ownedDesk: VALID_DESKS.includes(parsed.ownedDesk) ? parsed.ownedDesk : null,
      unlockedDecor: Array.isArray(parsed.unlockedDecor) ? parsed.unlockedDecor : [],
      placedDecor: normalizePlaced(parsed.placedDecor),
      studentStats: parsed.studentStats && typeof parsed.studentStats === 'object'
        ? parsed.studentStats
        : defaults.studentStats,
      friendAvatars: Array.isArray(parsed.friendAvatars)
        ? parsed.friendAvatars
        : defaults.friendAvatars,
      mentors: Array.isArray(parsed.mentors) ? parsed.mentors : defaults.mentors,
      projects: Array.isArray(parsed.projects) ? parsed.projects : defaults.projects,
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : []
    };
  } catch (err) {
    console.error('[Store] Failed to read store.json, resetting defaults:', err.message);
    const fallback = createDefaultStore();
    writeStore(fallback);
    return fallback;
  }
}

function writeStore(data) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
}

function getTierInfo(totalCoffees) {
  let current = MEMBERSHIP_TIERS[0];
  let next = null;

  for (let i = 0; i < MEMBERSHIP_TIERS.length; i++) {
    if (totalCoffees >= MEMBERSHIP_TIERS[i].minCoffees) {
      current = MEMBERSHIP_TIERS[i];
      next = MEMBERSHIP_TIERS[i + 1] || null;
    }
  }

  return { tier: current, nextTier: next };
}

function buildLeaderboards(data) {
  const stats = data.studentStats || {};
  const students = Object.entries(stats)
    .map(([name, info]) => {
      const coffees = Number(info?.coffees) || 0;
      const tasksDone = Number(info?.tasksDone) || 0;
      const { tier } = getTierInfo(coffees);
      return { name, coffees, tasksDone, tier };
    })
    .sort((a, b) => b.coffees - a.coffees || b.tasksDone - a.tasksDone || a.name.localeCompare(b.name));

  const topics = VALID_TOPICS.map((topic) => {
    const tasksDone = (data.tasks || []).filter((t) => t.topic === topic && t.completed).length;
    const tasksTotal = (data.tasks || []).filter((t) => t.topic === topic).length;
    const notesCount = (data.notes || []).filter((n) => n.topic === topic).length;
    return {
      topic,
      tasksDone,
      tasksTotal,
      notesCount,
      score: tasksDone * 2 + notesCount
    };
  }).sort((a, b) => b.score - a.score || b.tasksDone - a.tasksDone);

  const mentors = [...(data.mentors || [])].sort((a, b) => (b.votes || 0) - (a.votes || 0));
  const projects = [...(data.projects || [])].sort((a, b) => (b.votes || 0) - (a.votes || 0));

  return { students, topics, mentors, projects };
}

function buildPublicState(data) {
  const { tier, nextTier } = getTierInfo(data.totalCoffees);
  return {
    totalCoffees: data.totalCoffees,
    coffeeBalance: data.coffeeBalance,
    claimedWelcomeCoffee: data.claimedWelcomeCoffee,
    ownedDesk: data.ownedDesk,
    unlockedDecor: data.unlockedDecor,
    placedDecor: data.placedDecor,
    desks: VALID_DESKS,
    decorCatalog: DECOR_CATALOG,
    friendAvatars: data.friendAvatars,
    notes: data.notes,
    leaderboards: buildLeaderboards(data),
    tier,
    nextTier,
    tiers: MEMBERSHIP_TIERS,
    topics: VALID_TOPICS,
    tasks: data.tasks
  };
}

function getState() {
  return buildPublicState(readStore());
}

function addTask(title, topic) {
  const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 80) : '';
  if (!cleanTitle) {
    return { error: 'Task title is required.' };
  }

  const cleanTopic = VALID_TOPICS.includes(topic) ? topic : 'DSA';
  const data = readStore();

  const newTask = {
    id: crypto.randomUUID(),
    title: cleanTitle,
    topic: cleanTopic,
    completed: false,
    createdAt: Date.now(),
    completedAt: null
  };

  data.tasks.unshift(newTask);
  writeStore(data);
  return { state: buildPublicState(data), task: newTask };
}

function creditStudent(data, studentName, addTaskCount = 0) {
  const cleanName = typeof studentName === 'string' && studentName.trim()
    ? studentName.trim().slice(0, 18)
    : 'Gauri';
  if (!data.studentStats || typeof data.studentStats !== 'object') {
    data.studentStats = {};
  }
  const cur = data.studentStats[cleanName] || { coffees: 0, tasksDone: 0 };
  cur.coffees += 1;
  cur.tasksDone += addTaskCount;
  data.studentStats[cleanName] = cur;
}

function completeTask(taskId, studentName = 'Gauri') {
  const data = readStore();
  const task = data.tasks.find((t) => t.id === taskId);
  if (!task) {
    return { error: 'Task not found.' };
  }
  if (task.completed) {
    return { state: buildPublicState(data), newlyAwarded: false, unlockedTier: null };
  }

  const prevTier = getTierInfo(data.totalCoffees).tier.name;

  task.completed = true;
  task.completedAt = Date.now();
  data.totalCoffees += 1;
  data.coffeeBalance += 1;
  creditStudent(data, studentName, 1);
  writeStore(data);

  const nextState = buildPublicState(data);
  const unlockedTier = nextState.tier.name !== prevTier ? nextState.tier : null;

  return {
    state: nextState,
    newlyAwarded: true,
    unlockedTier
  };
}

function deleteTask(taskId) {
  const data = readStore();
  const before = data.tasks.length;
  data.tasks = data.tasks.filter((t) => t.id !== taskId);
  if (data.tasks.length === before) {
    return { error: 'Task not found.' };
  }
  writeStore(data);
  return { state: buildPublicState(data) };
}

function claimWelcomeCoffee(studentName = 'Gauri') {
  const data = readStore();
  if (data.claimedWelcomeCoffee) {
    return { state: buildPublicState(data), newlyAwarded: false, unlockedTier: null };
  }

  const prevTier = getTierInfo(data.totalCoffees).tier.name;
  data.claimedWelcomeCoffee = true;
  data.totalCoffees += 1;
  data.coffeeBalance += 1;
  creditStudent(data, studentName, 0);
  writeStore(data);

  const nextState = buildPublicState(data);
  const unlockedTier = nextState.tier.name !== prevTier ? nextState.tier : null;

  return {
    state: nextState,
    newlyAwarded: true,
    unlockedTier
  };
}

// ---------------------------------------------------------------------------
// Phase 4: Desk Ownership & Decoration Shop
// ---------------------------------------------------------------------------
function claimDesk(deskName) {
  if (!VALID_DESKS.includes(deskName)) {
    return { error: 'Unknown study desk.' };
  }
  const data = readStore();
  data.ownedDesk = deskName;
  writeStore(data);
  return { state: buildPublicState(data), deskName };
}

function buyDecor(itemId) {
  const item = DECOR_CATALOG.find((d) => d.id === itemId);
  if (!item) {
    return { error: 'Decoration item not found.' };
  }
  const data = readStore();

  if (data.unlockedDecor.includes(itemId)) {
    return { error: 'You already own this decoration.' };
  }
  if (data.coffeeBalance < item.cost) {
    return { error: `Need ${item.cost} ☕ (you have ${data.coffeeBalance} ☕).` };
  }

  data.coffeeBalance -= item.cost;
  data.unlockedDecor.push(itemId);

  // Auto-place onto first open slot on the desk if available
  const freeSlot = data.placedDecor.findIndex((s) => s === null);
  if (freeSlot !== -1) {
    data.placedDecor[freeSlot] = itemId;
  }

  writeStore(data);
  return { state: buildPublicState(data), item, placedSlot: freeSlot };
}

function equipDecor(itemId, slotIndex) {
  const data = readStore();

  if (itemId === null) {
    if (slotIndex >= 0 && slotIndex < 3) {
      data.placedDecor[slotIndex] = null;
      writeStore(data);
    }
    return { state: buildPublicState(data) };
  }

  if (!data.unlockedDecor.includes(itemId)) {
    return { error: 'Buy this decoration before placing it.' };
  }

  // Remove item from any previous slot so each item appears once cleanly
  data.placedDecor = data.placedDecor.map((s) => (s === itemId ? null : s));

  let targetSlot = Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex < 3
    ? slotIndex
    : data.placedDecor.findIndex((s) => s === null);

  if (targetSlot === -1) {
    targetSlot = 0; // replace slot 0 if all 3 slots are occupied
  }

  data.placedDecor[targetSlot] = itemId;
  writeStore(data);
  return { state: buildPublicState(data), placedSlot: targetSlot };
}

// ---------------------------------------------------------------------------
// Phase 7: Desk Note Sharing
// ---------------------------------------------------------------------------
function addNote({ deskName, author, topic, title, content }) {
  const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 60) : '';
  const cleanContent = typeof content === 'string' ? content.trim().slice(0, 400) : '';
  if (!cleanTitle || !cleanContent) {
    return { error: 'Both note title and content are required.' };
  }

  const cleanDesk = VALID_DESKS.includes(deskName) ? deskName : VALID_DESKS[0];
  const cleanAuthor = typeof author === 'string' && author.trim()
    ? author.trim().slice(0, 18)
    : 'Student';
  const cleanTopic = VALID_TOPICS.includes(topic) ? topic : 'DSA';

  const data = readStore();
  const note = {
    id: crypto.randomUUID(),
    deskName: cleanDesk,
    author: cleanAuthor,
    topic: cleanTopic,
    title: cleanTitle,
    content: cleanContent,
    createdAt: Date.now()
  };

  data.notes.unshift(note);
  writeStore(data);
  return { state: buildPublicState(data), note };
}

function deleteNote(noteId) {
  const data = readStore();
  const before = data.notes.length;
  data.notes = data.notes.filter((n) => n.id !== noteId);
  if (data.notes.length === before) {
    return { error: 'Note not found.' };
  }
  writeStore(data);
  return { state: buildPublicState(data) };
}

// ---------------------------------------------------------------------------
// Phase 8: Leaderboards (Mentors / Channels & Projects)
// ---------------------------------------------------------------------------
function addMentor({ name, topic, addedBy }) {
  const cleanName = typeof name === 'string' ? name.trim().slice(0, 45) : '';
  if (!cleanName) {
    return { error: 'Mentor or channel name is required.' };
  }
  const cleanTopic = VALID_TOPICS.includes(topic) ? topic : 'DSA';
  const cleanAuthor = typeof addedBy === 'string' && addedBy.trim()
    ? addedBy.trim().slice(0, 18)
    : 'Student';

  const data = readStore();
  const mentor = {
    id: crypto.randomUUID(),
    name: cleanName,
    topic: cleanTopic,
    votes: 1,
    addedBy: cleanAuthor
  };
  data.mentors.push(mentor);
  writeStore(data);
  return { state: buildPublicState(data), mentor };
}

function upvoteMentor(id) {
  const data = readStore();
  const target = (data.mentors || []).find((m) => m.id === id);
  if (!target) {
    return { error: 'Mentor not found.' };
  }
  target.votes = (Number(target.votes) || 0) + 1;
  writeStore(data);
  return { state: buildPublicState(data), mentor: target };
}

function addProject({ name, stack, author }) {
  const cleanName = typeof name === 'string' ? name.trim().slice(0, 45) : '';
  if (!cleanName) {
    return { error: 'Project name is required.' };
  }
  const cleanStack = typeof stack === 'string' && stack.trim()
    ? stack.trim().slice(0, 36)
    : 'Web / CS';
  const cleanAuthor = typeof author === 'string' && author.trim()
    ? author.trim().slice(0, 18)
    : 'Student';

  const data = readStore();
  const project = {
    id: crypto.randomUUID(),
    name: cleanName,
    stack: cleanStack,
    author: cleanAuthor,
    votes: 1
  };
  data.projects.push(project);
  writeStore(data);
  return { state: buildPublicState(data), project };
}

function upvoteProject(id) {
  const data = readStore();
  const target = (data.projects || []).find((p) => p.id === id);
  if (!target) {
    return { error: 'Project not found.' };
  }
  target.votes = (Number(target.votes) || 0) + 1;
  writeStore(data);
  return { state: buildPublicState(data), project: target };
}

// ---------------------------------------------------------------------------
// Phase 9 / Custom Friend Avatars: Persistent Study Buddies in the Cafe
// ---------------------------------------------------------------------------
function sanitizeFriendAvatar(raw) {
  if (!raw || typeof raw !== 'object') return { preset: 'custom' };
  const allowedPresets = ['gauri', 'avatar2', 'avatar3', 'avatar4', 'avatar5', 'custom'];
  const preset = allowedPresets.includes(raw.preset) ? raw.preset : 'custom';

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

function saveFriendAvatar({ id, name, seatName, avatar }) {
  const cleanName = typeof name === 'string' && name.trim()
    ? name.trim().slice(0, 18)
    : 'Friend';
  const cleanSeat = typeof seatName === 'string' && seatName.trim()
    ? seatName.trim().slice(0, 32)
    : 'Window Desk #2';

  const data = readStore();
  if (!Array.isArray(data.friendAvatars)) data.friendAvatars = [];

  const cleanAvatar = sanitizeFriendAvatar(avatar);
  let buddy = id ? data.friendAvatars.find((f) => f.id === id) : null;

  if (buddy) {
    buddy.name = cleanName;
    buddy.seatName = cleanSeat;
    buddy.avatar = cleanAvatar;
  } else {
    buddy = {
      id: `buddy-${crypto.randomUUID().slice(0, 8)}`,
      name: cleanName,
      seatName: cleanSeat,
      avatar: cleanAvatar
    };
    data.friendAvatars.push(buddy);
  }

  writeStore(data);
  return { state: buildPublicState(data), buddy };
}

function deleteFriendAvatar(id) {
  const data = readStore();
  const before = (data.friendAvatars || []).length;
  data.friendAvatars = (data.friendAvatars || []).filter((f) => f.id !== id);
  if (data.friendAvatars.length === before) {
    return { error: 'Friend avatar not found.' };
  }
  writeStore(data);
  return { state: buildPublicState(data) };
}

module.exports = {
  getState,
  addTask,
  completeTask,
  deleteTask,
  claimWelcomeCoffee,
  claimDesk,
  buyDecor,
  equipDecor,
  addNote,
  deleteNote,
  addMentor,
  upvoteMentor,
  addProject,
  upvoteProject,
  saveFriendAvatar,
  deleteFriendAvatar
};
