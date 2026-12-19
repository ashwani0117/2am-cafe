// Browser adapter for static hosts. Never send or import local rewards into live games.
module.exports = function solo(loadStudy, loadStore) {
  const key = '2am-solo-v1';
  const actor = 'local';
  const modules = new Map([
    ['crypto', window.crypto],
    ['node:crypto', { randomUUID: () => window.crypto.randomUUID() }],
    ['node:async_hooks', { AsyncLocalStorage: class { getStore() { return actor; } } }],
    ['./storage', {
      read(defaults) {
        const raw = localStorage.getItem(key);
        if (raw !== null) return JSON.parse(raw);
        const data = defaults();
        localStorage.setItem(key, JSON.stringify(data));
        return data;
      },
      write(data) {
        data.revision++;
        localStorage.setItem(key, JSON.stringify(data));
      }
    }]
  ]);
  function load(factory) {
    const mod = {};
    factory(name => {
      if (!modules.has(name)) throw Error('Unsupported solo dependency ' + name);
      return modules.get(name);
    }, mod);
    return mod.exports;
  }
  modules.set('./study', load(loadStudy));
  const store = load(loadStore);
  function route(url, options) {
    const body = options.body ? JSON.parse(options.body) : {};
    const [, , group, id, operation] = url.split('/');
    const remove = options.method === 'DELETE';
    switch (group) {
      case 'state': return store.getState();
      case 'study': return store.studyAction(actor, options.body ? body : null, () => {});
      case 'welcome-coffee': return store.claimWelcomeCoffee(body.studentName);
      case 'tasks':
        if (remove) return store.deleteTask(id);
        if (operation === 'complete') return store.completeTask(id, body.studentName);
        return store.addTask(body.title, body.topic, actor);
      case 'notes': return remove ? store.deleteNote(id) : store.addNote(body, actor);
      case 'friends': return remove ? store.deleteFriendAvatar(id) : store.saveFriendAvatar(body, actor);
      case 'desk': return id === 'claim' ? store.claimDesk(body.deskName) : store.equipDecor(body.itemId ?? null, body.slot);
      case 'shop': return store.buyDecor(body.itemId);
      case 'mentors': return id ? store.upvoteMentor(id, actor) : store.addMentor(body);
      case 'projects': return id ? store.upvoteProject(id, actor) : store.addProject(body);
      default: return { error: 'This feature needs the multiplayer server.' };
    }
  }
  window.soloRequest = async (url, options = {}) => {
    function run() {
      try {
        const result = route(url, options);
        return Response.json(result, { status: result.error ? 409 : 200 });
      } catch (e) {
        return Response.json({ error: e.studyError ? e.message : 'Check browser storage for solo saves.' }, { status: 409 });
      }
    }
    return navigator.locks ? navigator.locks.request(key, run) : run();
  };
};
