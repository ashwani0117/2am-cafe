function mountStudy({ scene, socket, toast, reload, restore, claim, closeMenus }) {
  const book = document.getElementById('study-book');
  const opener = document.getElementById('open-study');
  const tabs = book.querySelector('nav');
  const page = book.querySelector('section');
  const feedback = book.querySelector('output');
  const pages = window.soloRequest ? ['Focus', 'Library', 'Journal', 'Room', 'Gauri'] : ['Focus', 'Library', 'Journal', 'Room', 'Letters', 'Rooftop', 'Gauri'];
  let state,
    offset = 0,
    tab = 'Focus',
    duration = 25,
    busy = false,
    nextCheck = 0,
    initialized = false;
  window.CAFE_UI.serverTime = () => Date.now() + offset;
  let people = [],
    messages = [],
    question,
    result,
    address = '',
    draft = '',
    gift = false,
    selectedTopic = '';
  let roomSignature,
    busyRefresh,
    unread = false;
  const node = (tag, text, className) => {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (className) el.className = className;
    return el;
  };
  function button(label, handler, primary = false) {
    const b = node('button', label, primary ? 'primary' : '');
    b.type = 'button';
    b.onclick = handler;
    return b;
  }
  function row(...children) {
    const div = node('div', null, 'study-row');
    div.append(...children);
    return div;
  }
  function select(items, value, onchange) {
    const el = node('select');
    for (const text of items) el.add(new Option(text, text, false, text === value));
    el.onchange = () => onchange(el.value);
    return el;
  }
  function timeLeft(timer) {
    const seconds = Math.max(0, Math.ceil((timer.remaining ?? timer.end - Date.now() - offset) / 1000));
    return (
      String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0')
    );
  }
  function tick() {
    if (!state) return;
    const timer = state.timer;
    const clock = timer ? timeLeft(timer) : '';
    opener.textContent = timer
      ? (timer.remaining ? 'Ⅱ ' : timer.phase === 'break' ? '☕ ' : '◷ ') + clock
      : 'Study';
    opener.classList.toggle('active', !!timer);
    const title = document.getElementById('study-title');
    const label = timer ? (timer.phase === 'break' ? 'Break ' : 'Focus ') + opener.textContent : '☾ Night journal';
    if (title.textContent !== label) title.textContent = label;
    const counter = page.querySelector('time');
    if (counter && timer) counter.textContent = clock;
    const quizTime = page.querySelector('.quiz-time');
    if (quizTime && question) quizTime.textContent = timeLeft(question);
    const expired = timer && !timer.remaining && clock === '00:00';
    if ((expired || (state.table && !timer)) && Date.now() > nextCheck) {
      nextCheck = Date.now() + (expired ? 3000 : 15000);
      refresh();
    }
  }
  function apply(data, drift) {
    if (
      state &&
      (data.revision < state.revision || (data.revision === state.revision && data.now < state.now))
    )
      return;
    const old = state?.profile;
    state = data;
    offset = drift;
    const profile = state.profile;
    if (!initialized && profile) restore(profile);
    initialized = true;
    if (profile && old && profile.sessions > old.sessions) {
      toast('Session complete · +1 coffee');
      scene.playCoffeeChime();
    }
    if (profile && (!old || old.total !== profile.total || old.balance !== profile.balance)) reload();
    if (book.open) draw();
    tick();
  }
  async function request(input) {
    const before = Date.now();
    const response = await cafeRequest(
      '/api/study',
      input
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
          }
        : {},
    );
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Study service unavailable');
    apply(data, data.now - (before + Date.now()) / 2);
  }
  async function refresh() {
    if (busyRefresh) {
      unread = true;
      return;
    }
    busyRefresh = true;
    try {
      await request();
    } catch {
      feedback.textContent = 'Offline · reconnect to sync your journal.';
    } finally {
      busyRefresh = false;
      if (unread) {
        unread = false;
        refresh();
      }
    }
  }
  async function act(action, extra = {}) {
    if (busy) return;
    busy = true;
    feedback.textContent = '';
    try {
      await request({ action, ...extra });
      if (action === 'send') {
        draft = '';
        gift = false;
        feedback.textContent = 'Letter delivered.';
        draw();
      }
      if (action === 'save') feedback.textContent = 'Profile saved for this browser.';
    } catch (error) {
      feedback.textContent = error.message;
      if (!book.open) toast(error.message);
      refresh();
    } finally {
      busy = false;
    }
  }
  function save() {
    return act('save', { name: window.CAFE_PROFILE.name, avatar: window.CAFE_PROFILE.avatar });
  }
  function space() {
    const roof = tab === 'Rooftop';
    const personal = tab === 'Room' && state?.profile;
    if (!book.open || (!personal && !roof)) {
      scene.sideRoom?.dispose();
      scene.sideRoom = null;
      roomSignature = null;
      if (document.body.classList.contains('in-space')) {
        document.body.classList.remove('in-space');
        window.dispatchEvent(new Event('resize'));
      }
      return;
    }
    const list = roof ? people : [{ avatar: state.profile.avatar }];
    const decor = roof ? [] : window.CAFE_STATE?.placedDecor || [];
    const key = JSON.stringify([tab, list, decor, personal?.theme]);
    if (key === roomSignature) return;
    roomSignature = key;
    scene.sideRoom?.dispose();
    scene.sideRoom = cafeSpace(scene, roof, personal?.theme, list, decor);
    document.body.classList.add('in-space');
    window.dispatchEvent(new Event('resize'));
  }
  function leaveRoof() {
    if (socket?.connected) socket.emit('roof:leave');
    people = [];
    messages = [];
    question = null;
    result = null;
  }
  function open(next = 'Focus') {
    if (tab === 'Rooftop' && book.open && next !== tab) leaveRoof();
    if (next === 'Rooftop' && (!book.open || tab !== next) && socket?.connected)
      socket.emit('roof:enter');
    closeMenus();
    tab = next;
    feedback.textContent = '';
    scene.keys = {};
    if (!book.open) book.showModal();
    page.scrollTop = 0;
    draw();
    refresh();
  }
  function draw() {
    if (!book.open) return;
    space();
    for (const b of tabs.children) b.setAttribute('aria-pressed', String(tab === b.textContent));
    const current = document.activeElement;
    const focusKey = page.contains(current) ? current.dataset.field : null;
    const cursor = focusKey ? current.selectionStart : null;
    page.replaceChildren();
    const heading = (text) => page.append(node('h3', text));
    const line = (text) => page.append(node('p', text));
    const p = state?.profile;
    if (!state) {
      line('Opening your journal…');
      return;
    }
    if (tab === 'Library') {
      const data = window.CAFE_STATE;
      if (!data) {
        line('Waiting for the bookshelves…');
        return;
      }
      selectedTopic ||= data.topics[0];
      heading('Engineering shelves');
      page.append(
        select(data.topics, selectedTopic, (value) => {
          selectedTopic = value;
          draw();
        }),
      );
      const info = data.topicResources[selectedTopic];
      line(info.note);
      const link = node('a', 'Find a full lecture ↗');
      link.href =
        info.resourceUrl ||
        'https://www.youtube.com/results?search_query=' +
          encodeURIComponent(selectedTopic + ' engineering full lecture');
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      page.append(link);
      const notes = data.notes.filter((n) => n.topic === selectedTopic);
      heading('Desk notes · ' + notes.length);
      for (const n of notes) line(n.title + ' · ' + n.author + '\n' + n.content);
      if (!notes.length) line('Open Notes to pin the first note. On small screens, find it under Tools.');
      return;
    }
    if (tab === 'Gauri') {
      heading('A word from Gauri');
      line(
        state.timer
          ? '“I’ll keep your coffee warm. Take a stretch when the bell rings.”'
          : p?.sessions
            ? '“You’re back! Shall we pick a lighter topic tonight?”'
            : '“Pull up a chair. Start with one small problem. The rest can wait.”',
      );
      page.append(
        row(
          button('Browse the shelves', () => open('Library')),
          button('Pick a session', () => open('Focus')),
        ),
      );
      if (!window.CAFE_STATE?.claimedWelcomeCoffee)
        page.append(
          button(
            'First coffee',
            async () => {
              await claim(true);
              refresh();
            },
            true,
          ),
        );
      return;
    }
    if (tab === 'Rooftop') {
      heading('Rooftop · ' + people.length + '/8');
      line(people.map((v) => v.name).join(' · ') || 'Waiting for a seat…');
      if (!people.length) return;
      if (question) {
        page.append(node('strong', question.prompt), node('span', timeLeft(question), 'quiz-time'));
        if (question.spectator) line('Watch this round. Join the next one.');
        else if (question.answered) line('Answer locked in.');
        else
          page.append(
            row(
              ...question.options.map((option, pick) =>
                button(option, () => socket.emit('roof:answer', { id: question.id, pick })),
              ),
            ),
          );
      } else {
        if (result)
          line('Answer: ' + result.answer + ' · ' + (result.winners.join(', ') || 'No correct guesses'));
        page.append(button('Start a 15-second quiz', () => socket.emit('roof:play'), true));
      }
      const form = node('form');
      const text = node('input');
      text.placeholder = 'Rooftop chat';
      text.maxLength = 140;
      text.dataset.field = 'roof';
      text.value = roofDraft;
      text.oninput = () => (roofDraft = text.value);
      const send = node('button', 'Send');
      form.onsubmit = (e) => {
        e.preventDefault();
        if (socket?.connected) socket.emit('roof:say', text.value);
        text.value = roofDraft = '';
      };
      form.append(text, send);
      page.append(form);
      messages.forEach((m) => line(m.name + ' · ' + m.text));
      restoreField();
      return;
    }
    if (!p) {
      heading(tab === 'Focus' ? 'Choose what to work on' : 'Keep your own study journal');
      if (tab === 'Focus') line('Think of one small goal. Save your profile, then pick a timer from 5 to 45 minutes.');
      if (window.soloRequest) {
        line('Solo café · Your progress stays in this browser. Clearing site data removes your saves.');
        line('Live tables, letters, rooftop and chat require the multiplayer server.');
      } else {
        line(
          'Save your current name and avatar to start a personal coffee balance, desk and timer. Shared café progress stays intact. Tasks, notes and rankings by name, earned coffees and task count are public.',
        );
        line(
          'Temporary server. Saves can reset on restart. Clearing your visitor cookie also removes access.',
        );
      }
      page.append(button('Save ' + window.CAFE_PROFILE.name + ' & continue', save, true));
      return;
    }
    if (tab === 'Focus') {
      const { timer, table } = state;
      const joined = table?.joined;
      const length = select(
        state.durations.map((n) => n + ' min'),
        duration + ' min',
        (value) => (duration = parseInt(value, 10)),
      );
      if (timer) {
        heading(
          (timer.shared ? 'Study table · ' : 'Solo · ') +
            (timer.phase === 'break' ? 'Break' : 'Focus') +
            (timer.remaining ? ' · paused' : ''),
        );
        page.append(node('time', timeLeft(timer)));
        if (!joined || table.leader) {
          const payload = { id: timer.id, phase: timer.phase };
          page.append(
            row(
              button(
                timer.remaining ? 'Resume' : 'Pause',
                () => act(timer.remaining ? 'resume' : 'pause', payload),
                true,
              ),
              button(joined ? 'End for all' : 'End session', () => act('cancel', payload)),
            ),
          );
        }
        if (timer.remaining && joined) line('Paused tables close after 30 minutes.');
      } else if (!joined) {
        heading('A little time for yourself');
        line('Finish a focus session for one coffee and a five-minute break.');
        page.append(
          row(
            length,
            button('Start solo', () => act('start', { minutes: duration }), true),
          ),
        );
      }
      if (!window.soloRequest && (!timer || joined)) {
        heading('Live table · ' + (table?.members.length || 0) + '/4');
        if (table) line(table.members.join(' · '));
        if (joined) {
          if (table.phase === 'lobby') {
            line('The first student leads. The lobby closes after ten minutes.');
            if (table.leader && table.members.length > 1)
              page.append(
                row(
                  length,
                  button(
                    'Start together',
                    () => act('begin', { id: table.id, minutes: duration }),
                    true,
                  ),
                ),
              );
          }
          page.append(button('Leave table', () => act('leave', { id: table.id })));
        } else if (!table || (table.phase === 'lobby' && table.members.length < 4)) {
          page.append(
            button(table ? 'Join table' : 'Open a table', () => act('join', { id: table?.id })),
          );
          line('Joining shares your display name. Invite a friend to open Study in this café.');
        } else line('This table is busy. Try a solo round.');
      }
    } else if (tab === 'Journal') {
      heading(p.name + ' · ' + p.minutes + ' minutes');
      line(p.sessions + ' sessions · ' + p.total + ' lifetime coffees · ' + p.balance + ' available');
      for (const badge of p.badges) {
        const done = badge.value >= badge.goal;
        page.append(
          node(
            'strong',
            (done ? '★ ' : '☆ ') +
              badge.title +
              ' · ' +
              Math.min(badge.goal, badge.value) +
              '/' +
              badge.goal,
          ),
        );
        line(badge.hint);
      }
      page.append(button('Save current avatar', save));
    } else if (tab === 'Room') {
      heading('Your quiet room');
      line('Only you can see this room. Furnish the desk from Desk & Shop.');
      page.append(
        row(
          ...state.themes.map((theme) =>
            button(theme, () => act('theme', { theme }), theme === p.theme),
          ),
        ),
      );
      page.append(button('Start a focus session', () => open('Focus')));
    } else if (tab === 'Letters') {
      heading('Your mailbox');
      line('Share this address privately to receive letters.');
      const code = node('code', p.id);
      page.append(code);
      page.append(
        button(p.accepting ? 'Stop accepting mail' : 'Allow incoming mail', () =>
          act('mail', { enabled: !p.accepting }),
        ),
      );
      const to = node('input');
      to.placeholder = 'Recipient address';
      to.value = address;
      to.dataset.field = 'address';
      to.oninput = () => (address = to.value);
      const message = node('textarea');
      message.placeholder = 'A note of encouragement';
      message.maxLength = 240;
      message.value = draft;
      message.dataset.field = 'draft';
      message.oninput = () => (draft = message.value);
      const check = node('input');
      check.type = 'checkbox';
      check.checked = gift;
      check.onchange = () => (gift = check.checked);
      const label = node('label');
      label.append(check, ' Include 1 coffee');
      page.append(
        to,
        message,
        label,
        button(
          'Send letter',
          () => act('send', { sequence: p.sequence, to: address.trim(), text: draft, gift }),
          true,
        ),
      );
      for (const letter of p.inbox) {
        line(letter.name + (letter.gift ? ' · +1 coffee' : '') + '\n' + letter.text);
        page.append(
          row(
            button('Dismiss', () => act('dismiss', { id: letter.id })),
            button('Block sender', () => act('block', { from: letter.from })),
          ),
        );
      }
      for (const from of p.blocked)
        page.append(button('Unblock ' + from.slice(0, 8), () => act('unblock', { from })));
    }
    function restoreField() {
      if (!focusKey) return;
      const field = page.querySelector('[data-field="' + focusKey + '"]');
      field?.focus({ preventScroll: true });
      if (field && cursor != null) field.setSelectionRange(cursor, cursor);
    }
    restoreField();
  }
  let roofDraft = '';
  for (const name of pages) tabs.append(button(name, () => open(name)));
  opener.onclick = () => open();
  book.querySelector('header button').onclick = () => book.close();
  book.addEventListener('close', () => {
    if (tab === 'Rooftop') leaveRoof();
    space();
  });
  socket?.on('study:refresh', refresh);
  socket?.on('connect', refresh);
  socket?.on('players:snapshot', () => {
    if (book.open && tab === 'Rooftop') socket.emit('roof:enter');
  });
  socket?.on('disconnect', () => {
    people = [];
    question = null;
    draw();
  });
  for (const [event, handler] of Object.entries({
    people: (value) => (people = value),
    full: () => (feedback.textContent = 'All eight seats are taken.'),
    question: (value) => (question = value),
    recorded: () => {
      if (question) question.answered = true;
    },
    result: (value) => {
      question = null;
      result = value;
    },
    message: (value) => {
      messages.unshift(value);
      messages.length = Math.min(12, messages.length);
    },
  }))
    socket?.on('roof:' + event, (value) => {
      if (book.open && tab === 'Rooftop') {
        handler(value);
        draw();
      }
    });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  setInterval(tick, 500);
  refresh();
  return {
    open,
    updateAvatar() {
      if (state?.profile) save();
    },
    refresh,
  };
}
