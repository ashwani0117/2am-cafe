// One transaction per action. Actor keys, delivery history and private timers never
// go into the public café snapshot or Socket.IO events.
const { randomUUID } = require('node:crypto');
const minute = 60000;
const durations = [5, 15, 25, 45];
const themes = ['Indigo', 'Matcha', 'Sakura'];

function requireRule(condition, message) {
  if (!condition) throw Object.assign(new Error(message), { studyError: true });
}

function createProfile() {
  return {
    id: randomUUID(),
    totalCoffees: 0,
    coffeeBalance: 0,
    claimedWelcomeCoffee: false,
    ownedDesk: null,
    placedDecor: [null, null, null],
    unlockedDecor: [],
    sessions: 0,
    together: 0,
    minutes: 0,
    theme: themes[0],
    inbox: [],
    blocked: [],
    accepting: false,
    sent: 0,
  };
}

function achievements(p) {
  return [
    ['First light', p.sessions, 1, 'Complete a focus session'],
    ['Study circle', p.together, 1, 'Finish a live table session'],
    ['Deep work', p.minutes, 60, 'Study for 60 minutes'],
    ['Good neighbour', p.sent, 1, 'Send a letter'],
  ].map(([title, value, goal, hint]) => ({ title, value, goal, hint }));
}

function start(minutes, now) {
  requireRule(durations.includes(minutes), 'Choose a listed session length.');
  return { id: randomUUID(), minutes, phase: 'focus', end: now + minutes * minute };
}

function settle(data, now) {
  let changed = false;
  function advance(timer, people, shared) {
    if (!timer || timer.phase === 'lobby' || timer.remaining != null || timer.end > now) return timer;
    changed = true;
    if (timer.phase === 'focus') {
      for (const p of people) {
        p.sessions++;
        if (shared && people.length > 1) p.together++;
        p.minutes += timer.minutes;
        p.coffeeBalance++;
        p.totalCoffees++;
      }
      timer.phase = 'break';
      timer.end += 5 * minute;
    }
    return timer.end > now ? timer : null;
  }
  for (const p of Object.values(data.profiles || {})) {
    if (p.timer) p.timer = advance(p.timer, [p], false);
  }
  if (data.table) {
    const t = data.table;
    if ((t.phase === 'lobby' || t.remaining != null) && t.expires <= now) {
      data.table = null;
      changed = true;
    } else {
      data.table = advance(
        t,
        t.members.map((key) => data.profiles[key]),
        true,
      );
    }
  }
  return changed;
}

function view(data, actor, now) {
  const p = data.profiles?.[actor];
  const t = data.table;
  const joined = !!t?.members.includes(actor);
  const timer = joined ? t : p?.timer;
  return {
    now,
    revision: data.revision,
    durations,
    themes,
    profile: p
      ? {
          id: p.id,
          sequence: p.sent,
          name: p.name,
          avatar: p.avatar,
          sessions: p.sessions,
          minutes: p.minutes,
          badges: achievements(p),
          theme: p.theme,
          accepting: p.accepting,
          inbox: p.inbox,
          blocked: p.blocked,
          balance: p.coffeeBalance,
          total: p.totalCoffees,
        }
      : null,
    table: t
      ? {
          id: t.id,
          joined,
          leader: t.members[0] === actor,
          phase: t.phase,
          members: t.members.map((key) => data.profiles[key].name),
        }
      : null,
    timer:
      timer && timer.phase !== 'lobby'
        ? {
            id: timer.id,
            minutes: timer.minutes,
            end: timer.end,
            remaining: timer.remaining,
            phase: timer.phase,
            shared: joined,
          }
        : null,
  };
}

function act(data, actor, input, now) {
  data.profiles ||= {};
  const { action } = input;
  if (action === 'save') {
    const p = (data.profiles[actor] ||= createProfile());
    p.name = input.name;
    p.avatar = input.avatar;
    return;
  }
  const p = data.profiles[actor];
  requireRule(p, 'Save your profile first.');
  const table = data.table;
  const joined = table?.members.includes(actor);
  const timer = joined ? table : p.timer;
  switch (action) {
    case 'start':
      requireRule(!timer, 'A session is already open.');
      p.timer = start(input.minutes, now);
      break;
    case 'join':
      requireRule(!timer, 'Leave the current session first.');
      if (!table) {
        requireRule(!input.id, 'The table has closed.');
        data.table = { id: randomUUID(), phase: 'lobby', members: [actor], expires: now + 10 * minute };
      } else {
        requireRule(table.id === input.id && table.phase === 'lobby', 'The table is already studying.');
        requireRule(table.members.length < 4, 'All four seats are taken.');
        table.members.push(actor);
      }
      break;
    case 'begin':
      requireRule(
        joined &&
          table.members[0] === actor &&
          table.phase === 'lobby' &&
          table.id === input.id &&
          table.members.length >= 2,
        'The leader needs at least two students.',
      );
      Object.assign(table, start(input.minutes, now));
      break;
    case 'leave':
      requireRule(joined && timer.id === input.id, 'This table has changed.');
      table.members = table.members.filter((key) => key !== actor);
      if (!table.members.length) data.table = null;
      break;
    case 'pause':
    case 'resume':
    case 'cancel':
      requireRule(
        timer &&
          timer.id === input.id &&
          timer.phase === input.phase &&
          (!joined || table.members[0] === actor),
        'Refresh this session or ask the leader.',
      );
      if (action === 'cancel') {
        if (joined) data.table = null;
        else p.timer = null;
      } else if (action === 'pause') {
        requireRule(timer.end > now && timer.remaining == null, 'Already paused.');
        timer.remaining = timer.end - now;
        timer.end = null;
        timer.expires = now + 30 * minute;
      } else {
        requireRule(timer.remaining > 0, 'Already running.');
        timer.end = now + timer.remaining;
        delete timer.remaining;
      }
      break;
    case 'theme':
      requireRule(themes.includes(input.theme), 'Unknown room theme.');
      p.theme = input.theme;
      break;
    case 'mail':
      p.accepting = input.enabled === true;
      break;
    case 'block':
      requireRule(
        p.inbox.some((letter) => letter.from === input.from),
        'Unknown sender.',
      );
      if (!p.blocked.includes(input.from)) p.blocked.push(input.from);
      p.inbox = p.inbox.filter((letter) => letter.from !== input.from);
      break;
    case 'unblock':
      p.blocked = p.blocked.filter((id) => id !== input.from);
      break;
    case 'send': {
      // A monotonically increasing outbox sequence doubles as the replay guard.
      requireRule(input.sequence === p.sent, 'This letter has already been processed. Refresh.');
      const other = Object.values(data.profiles).find((person) => person.id === input.to);
      requireRule(
        other && other !== p && other.accepting && !other.blocked.includes(p.id),
        'This address is unavailable.',
      );
      const text = typeof input.text === 'string' ? input.text.trim() : '';
      requireRule(text.length > 0 && text.length <= 240, 'Write 1–240 characters.');
      requireRule(other.inbox.length < 50, 'The mailbox is full.');
      requireRule(!p.lastSent || now - p.lastSent >= 10000, 'Wait ten seconds before sending again.');
      const gift = input.gift === true ? 1 : 0;
      requireRule(p.coffeeBalance >= gift, 'Not enough coffee.');
      p.coffeeBalance -= gift;
      other.coffeeBalance += gift;
      other.inbox.unshift({ id: randomUUID(), from: p.id, name: p.name, text, gift, at: now });
      p.sent++;
      p.lastSent = now;
      break;
    }
    case 'dismiss':
      p.inbox = p.inbox.filter((letter) => letter.id !== input.id);
      break;
    default:
      requireRule(false, 'Unknown action.');
  }
}

module.exports = { act, view, settle };
