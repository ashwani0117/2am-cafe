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

const crypto = require('crypto');
const storage = require('./storage');
const writeStore = storage.write;
const study = require('./study');
const { AsyncLocalStorage } = require('node:async_hooks');
const visitor = new AsyncLocalStorage();
function withVisitor(req, res, next) {
  visitor.run(req.actor, next);
}
function walletFor(data, actor = visitor.getStore()) {
  return data.profiles?.[actor] || data;
}

function leaveTable(actor, notify) {
  const data=readStore();
  if (!data.table?.members.includes(actor)) return;
  study.settle(data,Date.now());
  if (data.table) study.act(data, actor,{action:'leave',id:data.table.id},Date.now());
  writeStore(data);
  notify();
}

// Profile saves and solo timer starts touch only their own profile and
// validate before mutation. Commit a simultaneous class start in one write.
function startSessions(requests, notify) {
  const data = readStore();
  const now = Date.now();
  const settled = study.settle(data, now);
  const changed = new Set();
  const errors = requests.map(({ actor, input }) => {
    if (input.action !== 'save' && input.action !== 'start') throw new Error('Unexpected study action');
    try {
      study.act(data, actor, input, now);
      changed.add(actor);
    } catch (error) {
      if (!error.studyError) throw error;
      return error.message;
    }
  });
  if (settled || changed.size) writeStore(data);
  if (settled) notify(null, data.revision);
  else if (data.table?.members.some(actor => changed.has(actor))) notify();
  else for (const actor of changed) notify(actor);
  return requests.map(({ actor }, i) =>
    errors[i] ? { error: errors[i] } : study.view(data, actor, now));
}

function studyAction(actor, input, notify) {
  const data = readStore();
  const now = Date.now();
  const changed = study.settle(data, now);
  if (changed) {
    writeStore(data);
    notify(null, data.revision);
  }
  if (input) {
    const atTable = () => data.table?.members.includes(actor);
    const joined = atTable();
    study.act(data, actor, input, now);
    writeStore(data);
    if ((joined || atTable()) && !['theme','send','mail','block','unblock','dismiss'].includes(input.action)) {
      notify();
    } else {
      notify(actor);
      if (input.action === 'send') {
        const recipient = Object.keys(data.profiles).find(key => data.profiles[key].id === input.to);
        if (recipient) notify(recipient);
      }
    }
  }
  return study.view(data,actor,now);
}


const VALID_TOPICS = [
  'Theory of Computation',
  'Programming & DSA',
  'Algorithms',
  'Operating Systems',
  'Compilers',
  'Databases & SQL',
  'Computer Networks',
  'Security Basics',
  'Deployment & Edge'
];

const TOPIC_RESOURCES = {
  'Theory of Computation': {
    short: 'TOC',
    note: 'Automata, Turing Machines, CFG & Decidability — watch long-form deep dives on HackerTube (no shorts!).',
    resourceName: 'HackerTube',
    resourceUrl: 'https://www.youtube.com/results?search_query=theory+of+computation+full+course+gate+smashers'
  },
  'Programming & DSA': {
    short: 'DSA',
    note: 'Arrays, Linked Lists, Trees, Graphs, Recursion & Problem Solving.'
  },
  'Algorithms': {
    short: 'Algo',
    note: 'Greedy, Dynamic Programming, Divide & Conquer, Complexity & NP.'
  },
  'Operating Systems': {
    short: 'OS',
    note: 'Processes, Scheduling, Deadlocks, Virtual Memory & File Systems.'
  },
  'Compilers': {
    short: 'Comp',
    note: 'Lexing, Parsing, ASTs, Semantic Analysis, IR & Optimization.'
  },
  'Databases & SQL': {
    short: 'DBMS',
    note: 'ER Models, Normalization (3NF/BCNF), Indexing, Transactions & SQL.'
  },
  'Computer Networks': {
    short: 'CN',
    note: 'OSI/TCP-IP, HTTP, DNS, Routing, Sockets & Congestion Control.'
  },
  'Security Basics': {
    short: 'Sec',
    note: 'Auth, Hashing, HTTPS/TLS, OWASP Top 10 & Safe Coding.'
  },
  'Deployment & Edge': {
    short: 'Cloud',
    note: 'CI/CD, Containers, Reverse Proxies, CDNs, Edge Workers & Cloud.'
  }
};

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
      { id: 'm-striver', name: 'Take You Forward (Striver)', topic: 'Programming & DSA', votes: 12, addedBy: 'Gauri', rank: 1 },
      { id: 'm-gatesmashers', name: 'Gate Smashers', topic: 'Theory of Computation', votes: 11, addedBy: 'Gauri', rank: 2 },
      { id: 'm-abdul', name: 'Abdul Bari', topic: 'Algorithms', votes: 10, addedBy: 'Gauri', rank: 3 },
      { id: 'm-cwh', name: 'CodeWithHarry', topic: 'Programming & DSA', votes: 9, addedBy: 'Gauri', rank: 4 },
      { id: 'm-fcc', name: 'FreeCodeCamp', topic: 'Deployment & Edge', votes: 8, addedBy: 'Gauri', rank: 5 },
      { id: 'm-apna', name: 'Apna College', topic: 'Programming & DSA', votes: 7, addedBy: 'Gauri', rank: 6 },
      { id: 'm-hackertube', name: 'HackerTube (Long-Form CS)', topic: 'Theory of Computation', votes: 6, addedBy: 'Gauri', rank: 7 }
    ],
    projects: [
      { id: 'p-2am', name: '2 A.M. 3D Study Cafe', stack: 'Three.js + Socket.IO', author: 'Gauri', votes: 5 },
      { id: 'p-queryviz', name: 'SQL Query Visualizer', stack: 'Node.js + SQLite', author: 'Gauri', votes: 2 }
    ],
    bigScreen: {
      mode: 'message', // 'message' | 'leaderboard'
      leaderboardTab: 'mentors',
      message: 'Welcome to 2 A.M. Cafe! Ask Gauri anything or join the Group Study Table ☕'
    },
    notes: [
      {
        id: crypto.randomUUID(),
        deskName: 'Window Desk #1',
        author: 'Gauri',
        topic: 'Theory of Computation',
        title: 'TOC Long-Form Study Guide (HackerTube)',
        content: 'Watch deep long-form lectures (no shorts!) on DFA, NFA, Context-Free Grammars & Turing Machines. Pair with Gate Smashers TOC playlist.',
        createdAt: Date.now()
      },
      {
        id: crypto.randomUUID(),
        deskName: 'Library Desk #6',
        author: 'Gauri',
        topic: 'Programming & DSA',
        title: 'BFS vs DFS Cheat Sheet',
        content: 'Use BFS for shortest path in unweighted graphs (queue). Use DFS for cycle detection & topological sort (recursion/stack).',
        createdAt: Date.now()
      }
    ],
    tasks: [
      {
        id: crypto.randomUUID(),
        title: 'Watch 1 long-form TOC lecture on HackerTube',
        topic: 'Theory of Computation',
        completed: false,
        createdAt: Date.now()
      },
      {
        id: crypto.randomUUID(),
        title: 'Solve 2 Graph / BFS problems (Striver)',
        topic: 'Programming & DSA',
        completed: false,
        createdAt: Date.now()
      },
      {
        id: crypto.randomUUID(),
        title: 'Review 3NF & BCNF normalization + SQL joins',
        topic: 'Databases & SQL',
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
  const parsed = storage.read(createDefaultStore);
  const defaults = createDefaultStore();
  return {
    ...parsed,
    revision: parsed.revision ?? 0,
    owners: parsed.owners || {},
    voters: parsed.voters || {},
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
    mentors: Array.isArray(parsed.mentors) && parsed.mentors.length ? parsed.mentors : defaults.mentors,
    projects: Array.isArray(parsed.projects) ? parsed.projects : defaults.projects,
    bigScreen: parsed.bigScreen && typeof parsed.bigScreen === 'object'
      ? {
          mode: parsed.bigScreen.mode === 'leaderboard' ? 'leaderboard' : 'message',
          leaderboardTab: typeof parsed.bigScreen.leaderboardTab === 'string'
            ? parsed.bigScreen.leaderboardTab
            : 'mentors',
          message: typeof parsed.bigScreen.message === 'string'
            ? parsed.bigScreen.message.slice(0, 140)
            : defaults.bigScreen.message
        }
      : defaults.bigScreen,
    notes: Array.isArray(parsed.notes) ? parsed.notes : [],
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : []
  };
}

function canEdit(id, actor) {
  return readStore().owners[id] === actor;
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
  // Preserve legacy rows. Display names are not profile identifiers.
  const personal = Object.values(data.profiles || {})
    .filter(p => p.totalCoffees > 0)
    .map(p => [p.name, { coffees: p.totalCoffees, tasksDone: p.tasksDone }]);
  const students = Object.entries(stats).concat(personal)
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
  const wallet = walletFor(data);
  const { tier, nextTier } = getTierInfo(wallet.totalCoffees);
  return {
    revision: data.revision,
    personal: wallet !== data,
    totalCoffees: wallet.totalCoffees,
    coffeeBalance: wallet.coffeeBalance,
    claimedWelcomeCoffee: wallet.claimedWelcomeCoffee,
    ownedDesk: wallet.ownedDesk,
    unlockedDecor: wallet.unlockedDecor,
    placedDecor: wallet.placedDecor,
    desks: VALID_DESKS,
    decorCatalog: DECOR_CATALOG,
    friendAvatars: data.friendAvatars,
    notes: data.notes,
    bigScreen: data.bigScreen,
    leaderboards: buildLeaderboards(data),
    tier,
    nextTier,
    tiers: MEMBERSHIP_TIERS,
    topics: VALID_TOPICS,
    topicResources: TOPIC_RESOURCES,
    tasks: data.tasks
  };
}

function getState() {
  return buildPublicState(readStore());
}

function addTask(title, topic, actor) {
  const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 80) : '';
  if (!cleanTitle) {
    return { error: 'Task title is required.' };
  }

  const cleanTopic = VALID_TOPICS.includes(topic) ? topic : VALID_TOPICS[0];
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
  data.owners[newTask.id] = actor;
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
  const cur = Object.hasOwn(data.studentStats, cleanName)
    ? data.studentStats[cleanName] : { coffees: 0, tasksDone: 0 };
  cur.coffees += 1;
  cur.tasksDone += addTaskCount;
  data.studentStats = { ...data.studentStats, [cleanName]: cur };
}

function completeTask(taskId, studentName = 'Gauri') {
  const data = readStore();
  const wallet = walletFor(data, data.owners[taskId] || null);
  const task = data.tasks.find((t) => t.id === taskId);
  if (!task) {
    return { error: 'Task not found.' };
  }
  if (task.completed) {
    return { state: buildPublicState(data), newlyAwarded: false, unlockedTier: null };
  }

  const prevTier = getTierInfo(wallet.totalCoffees).tier.name;

  task.completed = true;
  task.completedAt = Date.now();
  wallet.totalCoffees += 1;
  wallet.coffeeBalance += 1;
  if (wallet === data) creditStudent(data, studentName, 1);
  else wallet.tasksDone = (wallet.tasksDone || 0) + 1;
  writeStore(data);

  const nextState = buildPublicState(data);
  const unlockedTier = wallet === walletFor(data) && nextState.tier.name !== prevTier ? nextState.tier : null;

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
  delete data.owners[taskId];
  writeStore(data);
  return { state: buildPublicState(data) };
}

function claimWelcomeCoffee(studentName = 'Gauri') {
  const data = readStore();
  const wallet = walletFor(data);
  if (wallet.claimedWelcomeCoffee) {
    return { state: buildPublicState(data), newlyAwarded: false, unlockedTier: null };
  }

  const prevTier = getTierInfo(wallet.totalCoffees).tier.name;
  wallet.claimedWelcomeCoffee = true;
  wallet.totalCoffees += 1;
  wallet.coffeeBalance += 1;
  if (wallet === data) creditStudent(data, studentName, 0);
  writeStore(data);

  const nextState = buildPublicState(data);
  const unlockedTier = wallet === walletFor(data) && nextState.tier.name !== prevTier ? nextState.tier : null;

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
  const wallet = walletFor(data);
  wallet.ownedDesk = deskName;
  writeStore(data);
  return { state: buildPublicState(data), deskName };
}

function buyDecor(itemId) {
  const item = DECOR_CATALOG.find((d) => d.id === itemId);
  if (!item) {
    return { error: 'Decoration item not found.' };
  }
  const data = readStore();
  const wallet = walletFor(data);

  if (wallet.unlockedDecor.includes(itemId)) {
    return { error: 'You already own this decoration.' };
  }
  if (wallet.coffeeBalance < item.cost) {
    return { error: `Need ${item.cost} ☕ (you have ${wallet.coffeeBalance} ☕).` };
  }

  wallet.coffeeBalance -= item.cost;
  wallet.unlockedDecor.push(itemId);

  // Auto-place onto first open slot on the desk if available
  const freeSlot = wallet.placedDecor.findIndex((s) => s === null);
  if (freeSlot !== -1) {
    wallet.placedDecor[freeSlot] = itemId;
  }

  writeStore(data);
  return { state: buildPublicState(data), item, placedSlot: freeSlot };
}

function equipDecor(itemId, slotIndex) {
  const data = readStore();
  const wallet = walletFor(data);

  if (itemId === null) {
    if (slotIndex >= 0 && slotIndex < 3) {
      wallet.placedDecor[slotIndex] = null;
      writeStore(data);
    }
    return { state: buildPublicState(data) };
  }

  if (!wallet.unlockedDecor.includes(itemId)) {
    return { error: 'Buy this decoration before placing it.' };
  }

  // Remove item from any previous slot so each item appears once cleanly
  wallet.placedDecor = wallet.placedDecor.map((s) => (s === itemId ? null : s));

  let targetSlot = Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex < 3
    ? slotIndex
    : wallet.placedDecor.findIndex((s) => s === null);

  if (targetSlot === -1) {
    targetSlot = 0; // replace slot 0 if all 3 slots are occupied
  }

  wallet.placedDecor[targetSlot] = itemId;
  writeStore(data);
  return { state: buildPublicState(data), placedSlot: targetSlot };
}

// ---------------------------------------------------------------------------
// Phase 7: Desk Note Sharing
// ---------------------------------------------------------------------------
function addNote({ deskName, author, topic, title, content }, actor) {
  const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 60) : '';
  const cleanContent = typeof content === 'string' ? content.trim().slice(0, 400) : '';
  if (!cleanTitle || !cleanContent) {
    return { error: 'Both note title and content are required.' };
  }

  const cleanDesk = VALID_DESKS.includes(deskName) ? deskName : VALID_DESKS[0];
  const cleanAuthor = typeof author === 'string' && author.trim()
    ? author.trim().slice(0, 18)
    : 'Student';
  const cleanTopic = VALID_TOPICS.includes(topic) ? topic : VALID_TOPICS[0];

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
  data.owners[note.id] = actor;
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
  delete data.owners[noteId];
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
  const cleanTopic = VALID_TOPICS.includes(topic) ? topic : VALID_TOPICS[0];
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

function upvoteMentor(id, actor) {
  const data = readStore();
  const target = (data.mentors || []).find((m) => m.id === id);
  if (!target) {
    return { error: 'Mentor not found.' };
  }
  const voters = data.voters[id] ||= [];
  if (voters.includes(actor)) return { state: buildPublicState(data) };
  voters.push(actor);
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

function upvoteProject(id, actor) {
  const data = readStore();
  const target = (data.projects || []).find((p) => p.id === id);
  if (!target) {
    return { error: 'Project not found.' };
  }
  const voters = data.voters[id] ||= [];
  if (voters.includes(actor)) return { state: buildPublicState(data) };
  voters.push(actor);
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

function saveFriendAvatar({ id, name, seatName, avatar }, actor) {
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
    data.owners[buddy.id] = actor;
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
  delete data.owners[id];
  writeStore(data);
  return { state: buildPublicState(data) };
}

function updateBigScreen({ mode, leaderboardTab, message }) {
  const data = readStore();
  const cur = data.bigScreen || { mode: 'message', leaderboardTab: 'mentors', message: '' };
  data.bigScreen = {
    mode: mode === 'leaderboard' ? 'leaderboard' : 'message',
    leaderboardTab: ['students', 'topics', 'mentors', 'projects'].includes(leaderboardTab)
      ? leaderboardTab
      : cur.leaderboardTab || 'mentors',
    message: typeof message === 'string'
      ? message.trim().slice(0, 140)
      : cur.message || 'Welcome to 2 A.M. Cafe!'
  };
  writeStore(data);
  return { state: buildPublicState(data), bigScreen: data.bigScreen };
}

module.exports = {
  studyAction, startSessions, leaveTable, withVisitor,
  canEdit,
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
  deleteFriendAvatar,
  updateBigScreen
};
