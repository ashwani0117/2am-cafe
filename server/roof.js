// Ephemeral rooftop seating and timed quizzes. No scores affect the wallet.
const { randomUUID } = require('node:crypto');
const questions = [
  ['Which traversal finds shortest paths in an unweighted graph?', ['DFS', 'BFS', 'Inorder'], 1],
  ['Which data structure is last in, first out?', ['Queue', 'Heap', 'Stack'], 2],
  ['Which SQL clause filters aggregated groups?', ['HAVING', 'WHERE', 'ORDER BY'], 0],
  ['Which scheduling algorithm uses a time quantum?', ['FCFS', 'Round robin', 'Shortest job first'], 1],
  ['Which protocol delivers a reliable ordered byte stream?', ['UDP', 'IP', 'TCP'], 2],
  ['What does a lexer produce?', ['Tokens', 'Machine code', 'Processes'], 0],
];

module.exports = function rooftop(io, players) {
  const occupants = new Set();
  const channel = io.to('rooftop');
  let round,
    timeout,
    next = 0;
  function roster() {
    channel.emit(
      'roof:people',
      [...occupants].map((id) => {
        const { name, avatar } = players.get(id);
        return { id, name, avatar };
      }),
    );
  }
  function leave(socket) {
    if (!occupants.delete(socket.id)) return;
    socket.leave('rooftop');
    if (!occupants.size) {
      clearTimeout(timeout);
      round = null;
    }
    roster();
  }
  return (socket) => {
    socket.on('roof:enter', () => {
      if (!players.has(socket.id)) return;
      if (occupants.size >= 8 && !occupants.has(socket.id)) return socket.emit('roof:full');
      occupants.add(socket.id);
      socket.join('rooftop');
      roster();
      if (round)
        socket.emit('roof:question', { ...round.public, spectator: !round.seats.has(socket.id) });
    });
    socket.on('roof:leave', () => leave(socket));
    socket.on('disconnecting', () => leave(socket));
    socket.on('roof:say', (value) => {
      if (!occupants.has(socket.id) || typeof value !== 'string' || !value.trim()) return;
      channel.emit('roof:message', {
        name: players.get(socket.id).name,
        text: value.trim().slice(0, 140),
      });
    });
    socket.on('roof:play', () => {
      if (round || !occupants.has(socket.id)) return;
      const [prompt, options, correct] = questions[next++ % questions.length];
      round = {
        public: { id: randomUUID(), prompt, options, end: Date.now() + 15000 },
        seats: new Set(occupants),
        answers: new Map(),
      };
      channel.emit('roof:question', round.public);
      timeout = setTimeout(() => {
        const winners = [...round.answers]
          .filter(([id, pick]) => occupants.has(id) && pick === correct)
          .map(([id]) => players.get(id).name);
        channel.emit('roof:result', { answer: options[correct], winners });
        round = null;
      }, 15000);
      timeout.unref();
    });
    socket.on('roof:answer', (payload) => {
      if (
        !round ||
        payload?.id !== round.public.id ||
        !round.seats.has(socket.id) ||
        !occupants.has(socket.id) ||
        round.answers.has(socket.id) ||
        Date.now() >= round.public.end ||
        ![0, 1, 2].includes(payload.pick)
      )
        return;
      round.answers.set(socket.id, payload.pick);
      socket.emit('roof:recorded');
    });
  };
};
