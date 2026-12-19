const crypto = require('node:crypto');

function budget(limit, period) {
  const buckets = new Map();
  return key => {
    const now = Date.now();
    for (const [id, entry] of buckets) {
      if (entry.until > now) break;
      buckets.delete(id);
    }
    if (!buckets.has(key)) buckets.set(key, { until: now + period, used: 0 });
    return ++buckets.get(key).used <= limit;
  };
}

function sessions(onRevoke, lifetime = 8 * 3600000) {
  const active = new Map();
  function revoke(token) {
    const session = active.get(token);
    if (!session) return;
    clearTimeout(session.timer);
    active.delete(token);
    onRevoke(token);
  }
  function issue() {
    const token = crypto.randomBytes(32).toString('hex');
    const timer = setTimeout(() => revoke(token), lifetime);
    timer.unref();
    active.set(token, { timer, expires: Date.now() + lifetime });
    return token;
  }
  function valid(token) {
    if (!active.has(token)) return false;
    if (active.get(token).expires > Date.now()) return true;
    revoke(token);
    return false;
  }
  return { issue, valid, revoke };
}

function actorFromCookie(req) {
  const cookie = req.headers.cookie?.match(/(?:^|; *)cafeVisitor=([a-f0-9]{64})(?:;|$)/);
  return cookie && crypto.createHash('sha256').update(cookie[1]).digest('hex');
}

function visitor(req, res, next) {
  const cookie = req.headers.cookie?.match(/(?:^|; *)cafeVisitor=([a-f0-9]{64})(?:;|$)/);
  const id = cookie?.[1] || crypto.randomBytes(32).toString('hex');
  if (!cookie) res.cookie('cafeVisitor', id, {
    sameSite: 'strict', httpOnly: true, secure: req.secure, maxAge: 31536000000
  });
  req.actor = crypto.createHash('sha256').update(id).digest('hex');
  next();
}

module.exports = { budget, sessions, visitor, actorFromCookie };
