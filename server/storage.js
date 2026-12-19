// Single writer only. Never repair an existing file by guessing its contents.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const dir = path.resolve(process.env.CAFE_DATA_DIR || path.join(__dirname, 'data'));
const file = path.join(dir, 'store.json');
let initialized = false;

function validate(data) {
  const collections = ['tasks', 'notes', 'friendAvatars', 'projects', 'mentors'];
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  const count = n => Number.isSafeInteger(n) && n >= 0;
  if (!record(data) || !Array.isArray(data.tasks) || !count(data.totalCoffees) ||
      !count(data.coffeeBalance ?? 0) || !count(data.revision ?? 0) ||
      collections.some(k => k in data && (!Array.isArray(data[k]) ||
        data[k].some(item => !record(item) || typeof item.id !== 'string'))) ||
      ['owners', 'voters', 'studentStats', 'bigScreen', 'profiles'].some(k => k in data && !record(data[k])) ||
      Object.values(data.profiles || {}).some(p => !record(p) ||
        ![p.totalCoffees,p.coffeeBalance,p.minutes,p.sent,p.sessions,p.together].every(count) ||
        ![p.inbox,p.blocked,p.placedDecor,p.unlockedDecor].every(Array.isArray)) ||
      ['placedDecor', 'unlockedDecor'].some(k => k in data && !Array.isArray(data[k]))) {
    throw new Error('Invalid café data');
  }
}

function replace(destination, bytes) {
  const tmp = destination + '.' + crypto.randomUUID();
  const fd = fs.openSync(tmp, 'wx', 0o600);
  try {
    try {
      fs.writeFileSync(fd, bytes);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, destination);
    const parent = fs.openSync(dir, 'r');
    try { fs.fsyncSync(parent); } finally { fs.closeSync(parent); }
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
}

function read(defaults) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT' || initialized || fs.existsSync(file + '.bak') ||
        (process.env.NODE_ENV === 'production' && process.env.CAFE_INIT !== '1')) throw error;
    fs.mkdirSync(dir, { recursive: true });
    const initial = defaults();
    validate(initial);
    raw = JSON.stringify(initial, null, 2);
    replace(file, raw);
  }
  initialized = true;
  const data = JSON.parse(raw);
  validate(data);
  return data;
}

function write(data) {
  const previous = fs.readFileSync(file);
  const old = JSON.parse(previous);
  validate(old);
  if ((old.revision ?? 0) !== data.revision) throw new Error('Stale café state');
  data.revision++;
  validate(data);
  replace(file + '.bak', previous);
  replace(file, JSON.stringify(data, null, 2));
}

module.exports = { read, write };
