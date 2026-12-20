const cafeRequest = window.soloRequest || window.fetch.bind(window);
/**
 * main.js
 * -------
 * Entry point for the "2 A.M." Pure 3D Study Cafe client.
 * Mounts the Three.js 3D voxel cafe world (`window.Cafe3D`), wires all
 * HUD drawers (Tasks, Desk & Shop, Notes, Leaderboards, Chat, Avatar
 * Customizer for Gauri, Divya, Yuri, Michael, JJ & friends), and Socket.IO.
 */

(function startCafe() {
  const gameContainer = document.getElementById('game-container');
  const worldLabels = document.getElementById('world-labels');

  // Compatibility shim so all HUD code works seamlessly with Three.js 3D
  const game = {
    input: { keyboard: { enabled: true } },
    registry: {
      _map: new Map(),
      get(k) { return this._map.get(k); },
      set(k, v) { this._map.set(k, v); }
    }
  };
  window.CAFE_GAME = game;

  // ---------------------------------------------------------------------------
  // DOM References
  // ---------------------------------------------------------------------------
  const serverPill = document.getElementById('server-pill');
  const serverLabel = document.getElementById('server-label');
  const onlineCount = document.getElementById('online-count');
  const btnAvatarOpen = document.getElementById('btn-avatar-open');
  const btnOverview = document.getElementById('btn-overview');
  const btnBounds = document.getElementById('btn-bounds');
  const btnKick = document.getElementById('btn-kick');
  const btnNightMode = document.getElementById('btn-night-mode');
  const musicSelect = document.getElementById('music-select');
  const btnGroupStudy = document.getElementById('btn-group-study');
  const btnHostToggle = document.getElementById('btn-host-toggle');
  const btnHostMin = document.getElementById('btn-host-min');
  const btnInstallApp = document.getElementById('btn-install-app');

  const spotifyPanel = document.getElementById('spotify-panel');
  const spotifyTitle = document.getElementById('spotify-title');
  const spotifyOpenLink = document.getElementById('spotify-open-link');
  const spotifyIframe = document.getElementById('spotify-iframe');
  const btnSpotifyClose = document.getElementById('btn-spotify-close');

  const hostLoginModal = document.getElementById('host-login-modal');
  const hostLoginForm = document.getElementById('host-login-form');
  const hostPasscodeInput = document.getElementById('host-passcode-input');
  const hostLoginError = document.getElementById('host-login-error');
  const btnHostLoginClose = document.getElementById('btn-host-login-close');

  const hostPanel = document.getElementById('host-panel');
  const btnScreenMsg = document.getElementById('btn-screen-msg');
  const btnScreenLb = document.getElementById('btn-screen-lb');
  const hostScreenInput = document.getElementById('host-screen-input');
  const btnScreenSend = document.getElementById('btn-screen-send');
  const hostScreenTab = document.getElementById('host-screen-tab');
  const hostStudentsList = document.getElementById('host-students-list');
  const hostActivityList = document.getElementById('host-activity-list');
  const btnTasksToggle = document.getElementById('btn-tasks-toggle');
  const btnTasksMin = document.getElementById('btn-tasks-min');
  const btnShopToggle = document.getElementById('btn-shop-toggle');
  const btnShopMin = document.getElementById('btn-shop-min');
  const btnNotesToggle = document.getElementById('btn-notes-toggle');
  const btnNotesMin = document.getElementById('btn-notes-min');
  const btnRanksToggle = document.getElementById('btn-ranks-toggle');
  const btnRanksMin = document.getElementById('btn-ranks-min');
  const btnChatToggle = document.getElementById('btn-chat-toggle');
  const btnChatMin = document.getElementById('btn-chat-min');

  const zoneInspector = document.getElementById('zone-inspector');
  const tasksPanel = document.getElementById('tasks-panel');
  const shopPanel = document.getElementById('shop-panel');
  const notesPanel = document.getElementById('notes-panel');
  const ranksPanel = document.getElementById('ranks-panel');
  const ranksTabs = document.getElementById('ranks-tabs');
  const mentorForm = document.getElementById('mentor-form');
  const mentorTopic = document.getElementById('mentor-topic');
  const mentorName = document.getElementById('mentor-name');
  const projectForm = document.getElementById('project-form');
  const projectName = document.getElementById('project-name');
  const projectStack = document.getElementById('project-stack');
  const ranksList = document.getElementById('ranks-list');
  const hudNotesCount = document.getElementById('hud-notes-count');
  const noteForm = document.getElementById('note-form');
  const noteDesk = document.getElementById('note-desk');
  const noteTopic = document.getElementById('note-topic');
  const noteTitle = document.getElementById('note-title');
  const noteContent = document.getElementById('note-content');
  const noteFilterDesk = document.getElementById('note-filter-desk');
  const notesList = document.getElementById('notes-list');
  const hudBalanceCount = document.getElementById('hud-balance-count');
  const shopBalance = document.getElementById('shop-balance');
  const shopTotal = document.getElementById('shop-total');
  const ownedDeskLabel = document.getElementById('owned-desk-label');
  const deskSelect = document.getElementById('desk-select');
  const btnClaimDesk = document.getElementById('btn-claim-desk');
  const btnGotoDesk = document.getElementById('btn-goto-desk');
  const deskSlotsBar = document.getElementById('desk-slots-bar');
  const shopList = document.getElementById('shop-list');
  const hudTierBadge = document.getElementById('hud-tier-badge');
  const hudTierName = document.getElementById('hud-tier-name');
  const hudCoffeeCount = document.getElementById('hud-coffee-count');
  const tierIcon = document.getElementById('tier-icon');
  const tierTitle = document.getElementById('tier-title');
  const tierSub = document.getElementById('tier-sub');
  const coffeeTotal = document.getElementById('coffee-total');
  const tierProgressFill = document.getElementById('tier-progress-fill');
  const tierNextLabel = document.getElementById('tier-next-label');
  const tierLadder = document.getElementById('tier-ladder');
  const welcomeBanner = document.getElementById('welcome-banner');
  const btnClaimWelcome = document.getElementById('btn-claim-welcome');
  const taskForm = document.getElementById('task-form');
  const taskTopic = document.getElementById('task-topic');
  const taskTitle = document.getElementById('task-title');
  const topicFilters = document.getElementById('topic-filters');
  const taskList = document.getElementById('task-list');
  const tierToast = document.getElementById('tier-toast');

  const chatPanel = document.getElementById('chat-panel');
  const chatMessages = document.getElementById('chat-messages');
  const chatForm = document.getElementById('chat-form');
  const chatInput = document.getElementById('chat-input');
  const chatHeaderLabel = chatPanel.querySelector('.panel-header span');

  // Avatar Customizer Modal Elements
  const avatarModal = document.getElementById('avatar-modal');
  const avatarTarget = document.getElementById('avatar-target');
  const avatarPreview = document.getElementById('avatar-preview');
  const avatarNameInput = document.getElementById('avatar-name');
  const buddySeatWrap = document.getElementById('buddy-seat-wrap');
  const buddySeatSelect = document.getElementById('buddy-seat');
  const btnBuddyDelete = document.getElementById('btn-buddy-delete');
  const btnAvatarClose = document.getElementById('btn-avatar-close');
  const btnAvatarRandom = document.getElementById('btn-avatar-random');
  const btnAvatarEnter = document.getElementById('btn-avatar-enter');
  const optPreset = document.getElementById('opt-preset');
  const presetVibeFields = document.getElementById('preset-vibe-fields');
  const optOutfitVibe = document.getElementById('opt-outfit-vibe');
  const optPresetAcc = document.getElementById('opt-preset-acc');
  const customFields = document.getElementById('custom-fields');
  const optHairStyle = document.getElementById('opt-hair-style');
  const optHairColor = document.getElementById('opt-hair-color');
  const optSkinTone = document.getElementById('opt-skin-tone');
  const optTopColor = document.getElementById('opt-top-color');
  const optPantsColor = document.getElementById('opt-pants-color');
  const optAccessory = document.getElementById('opt-accessory');

  let cafeState = null;
  let activeTopicFilter = 'All';
  let activeRankTab = 'students';
  let toastTimer = null;

  // ---------------------------------------------------------------------------
  // Phase 5: Load Saved Player Profile & Custom Avatar Builder Controls
  // ---------------------------------------------------------------------------
  function loadSavedProfile() {
    try {
      const raw = localStorage.getItem('2am_profile');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.avatar) return parsed;
      }
    } catch (_e) {
      // ignore storage errors
    }
    return {
      name: window.soloRequest ? 'Gauri' : '',
      avatar: window.soloRequest ? { preset: 'gauri' } : window.AvatarBuilder.randomConfig()
    };
  }

  let currentProfile = loadSavedProfile();
  let draftProfile = JSON.parse(JSON.stringify(currentProfile));
  let onlinePlayersCache = [];
  window.CAFE_PROFILE = currentProfile;

  const sky = document.getElementById('avatar-sky');
  cafePanorama(sky.getContext('2d'), sky.width, sky.height, true);

  const SEAT_NAMES = [
    'Window Desk #1', 'Window Desk #2', 'Window Desk #3',
    'Center Desk #4', 'Center Desk #5', 'Library Desk #6',
    'Library Desk #7', 'Tatami Study #8', 'Pondside Desk #9',
    'Lantern Desk #10', 'Bookshelf Sofa', 'Waiting Sofa', 'Garden Lounge Sofa'
  ];

  function populateSelect(selectEl, items) {
    selectEl.innerHTML = '';
    items.forEach((item) => {
      const opt = document.createElement('option');
      opt.value = item.id;
      opt.textContent = item.label;
      selectEl.appendChild(opt);
    });
  }

  populateSelect(optPreset, window.AvatarBuilder.PRESETS);
  populateSelect(optOutfitVibe, window.AvatarBuilder.OUTFIT_VIBES);
  populateSelect(optPresetAcc, window.AvatarBuilder.ACCESSORIES);
  populateSelect(optHairStyle, window.AvatarBuilder.HAIR_STYLES);
  populateSelect(optHairColor, window.AvatarBuilder.HAIR_COLORS);
  populateSelect(optSkinTone, window.AvatarBuilder.SKIN_TONES);
  populateSelect(optTopColor, window.AvatarBuilder.TOP_COLORS);
  populateSelect(optPantsColor, window.AvatarBuilder.PANTS_COLORS);
  populateSelect(optAccessory, window.AvatarBuilder.ACCESSORIES);

  buddySeatSelect.innerHTML = '';
  SEAT_NAMES.forEach((name) => {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name;
    buddySeatSelect.appendChild(opt);
  });

  function populateAvatarTargetDropdown(selectedValue = 'self') {
    avatarTarget.innerHTML = '';

    const selfOpt = document.createElement('option');
    selfOpt.value = 'self';
    selfOpt.textContent = `My Avatar (${currentProfile.name})`;
    avatarTarget.appendChild(selfOpt);
    if (!entered && !window.soloRequest) return;

    const newBuddyOpt = document.createElement('option');
    newBuddyOpt.value = 'new-buddy';
    newBuddyOpt.textContent = '+ Add New Friend Avatar (Cafe Buddy)';
    avatarTarget.appendChild(newBuddyOpt);

    const buddies = cafeState?.friendAvatars || [];
    buddies.forEach((b) => {
      const opt = document.createElement('option');
      opt.value = `buddy:${b.id}`;
      opt.textContent = `Friend Buddy: ${b.name} (${b.seatName})`;
      avatarTarget.appendChild(opt);
    });

    if (isHostMode) onlinePlayersCache.forEach((p) => {
      if (!p || p.id === mySocketId) return;
      const opt = document.createElement('option');
      opt.value = `online:${p.id}`;
      opt.textContent = `Online Friend: ${p.name}`;
      avatarTarget.appendChild(opt);
    });

    const exists = Array.from(avatarTarget.options).some((o) => o.value === selectedValue);
    avatarTarget.value = exists ? selectedValue : 'self';
  }

  function loadDraftForTarget(targetVal) {
    const isBuddyMode = targetVal === 'new-buddy' || targetVal.startsWith('buddy:');
    buddySeatWrap.classList.toggle('hidden', !isBuddyMode);
    btnBuddyDelete.classList.toggle('hidden', !targetVal.startsWith('buddy:'));

    if (targetVal === 'self') {
      draftProfile = JSON.parse(JSON.stringify(currentProfile));
    } else if (targetVal === 'new-buddy') {
      draftProfile = {
        name: 'Aarav',
        seatName: 'Window Desk #2',
        avatar: window.AvatarBuilder.randomConfig()
      };
      buddySeatSelect.value = draftProfile.seatName;
    } else if (targetVal.startsWith('buddy:')) {
      const id = targetVal.slice(6);
      const found = (cafeState?.friendAvatars || []).find((b) => b.id === id);
      if (found) {
        draftProfile = JSON.parse(JSON.stringify(found));
        buddySeatSelect.value = found.seatName || SEAT_NAMES[1];
      }
    } else if (targetVal.startsWith('online:')) {
      const id = targetVal.slice(7);
      const found = onlinePlayersCache.find((p) => p.id === id);
      if (found) {
        draftProfile = {
          name: found.name,
          avatar: JSON.parse(JSON.stringify(found.avatar || window.AvatarBuilder.defaultCustomConfig()))
        };
      }
    }
    syncAvatarModalFields();
  }

  avatarTarget.addEventListener('change', () => loadDraftForTarget(avatarTarget.value));

  function syncAvatarModalFields() {
    avatarNameInput.value = draftProfile.name || '';
    const preset = draftProfile.avatar?.preset || 'gauri';
    const isCustom = preset === 'custom';

    optPreset.value = preset;
    presetVibeFields.classList.toggle('hidden', isCustom);
    customFields.classList.toggle('hidden', !isCustom);

    if (isCustom) {
      optHairStyle.value = draftProfile.avatar.hairStyle || 'short';
      optHairColor.value = draftProfile.avatar.hairColor || 'midnight';
      optSkinTone.value = draftProfile.avatar.skinTone || 'warm';
      optTopColor.value = draftProfile.avatar.topColor || 'indigo-hoodie';
      optPantsColor.value = draftProfile.avatar.pantsColor || 'denim';
      optAccessory.value = draftProfile.avatar.accessory || 'none';
    } else {
      optOutfitVibe.value = draftProfile.avatar?.outfitVibe || 'original';
      optPresetAcc.value = draftProfile.avatar?.accessory || 'none';
    }

    window.AvatarBuilder.renderPreview(avatarPreview, draftProfile.avatar, 3);
  }

  function updateDraftFromSelects() {
    const preset = optPreset.value || 'gauri';
    const isCustom = preset === 'custom';
    presetVibeFields.classList.toggle('hidden', isCustom);
    customFields.classList.toggle('hidden', !isCustom);

    if (isCustom) {
      draftProfile.avatar = {
        preset: 'custom',
        hairStyle: optHairStyle.value,
        hairColor: optHairColor.value,
        skinTone: optSkinTone.value,
        topColor: optTopColor.value,
        pantsColor: optPantsColor.value,
        accessory: optAccessory.value
      };
    } else {
      draftProfile.avatar = {
        preset,
        outfitVibe: optOutfitVibe.value || 'original',
        accessory: optPresetAcc.value || 'none'
      };
    }
    window.AvatarBuilder.renderPreview(avatarPreview, draftProfile.avatar, 3);
  }

  optPreset.addEventListener('change', () => {
    const p = optPreset.value;
    const defaultNames = { gauri: 'Gauri', avatar3: 'Divya', avatar2: 'Yuri', avatar4: 'Michael', avatar5: 'JJ' };
    if ((entered || window.soloRequest) && defaultNames[p] && (!avatarNameInput.value.trim() || ['Gauri', 'Divya', 'Yuri', 'Michael', 'JJ', 'Friend'].includes(avatarNameInput.value.trim()))) {
      avatarNameInput.value = defaultNames[p];
    }
    updateDraftFromSelects();
  });

  [optOutfitVibe, optPresetAcc, optHairStyle, optHairColor, optSkinTone, optTopColor, optPantsColor, optAccessory].forEach((sel) => {
    sel.addEventListener('change', updateDraftFromSelects);
  });

  btnAvatarRandom.addEventListener('click', () => {
    draftProfile.avatar = window.AvatarBuilder.randomConfig();
    draftProfile.name = avatarNameInput.value.trim();
    syncAvatarModalFields();
  });

  const welcomeTitle = document.getElementById('avatar-modal-title');
  const guideKey = '2am_intro_seen';
  if (window.soloRequest) {
    const intro = document.getElementById('welcome-copy');
    intro.querySelector('h1').textContent = 'A quiet café for focused study.';
    intro.querySelector('p').textContent = 'Pick a task, like finishing a problem set. Set a study timer or browse the shelves for engineering notes.';
    avatarModal.querySelector('.modal-hint').textContent = 'Solo café · Progress is saved in this browser.';
  }
  function welcomeMode(on) {
    avatarModal.classList.toggle('welcoming', on);
    welcomeTitle.textContent = on ? 'Welcome to 2 A.M.' : 'Your café avatar';
    btnAvatarEnter.textContent = on ? 'Explore the café' : 'Enter café →';
    avatarModal.querySelector('.modal-card').scrollTop = 0;
  }
  function setAvatarModalOpen(open, targetVal = 'self') {
    if (!open && avatarModal.classList.contains('welcoming')) {
      localStorage.setItem(guideKey, '1');
      welcomeMode(false);
    }
    avatarModal.classList.toggle('hidden', !open);
    if (open) {
      populateAvatarTargetDropdown(targetVal);
      loadDraftForTarget(avatarTarget.value);
    }
    if (game.input && game.input.keyboard) {
      game.input.keyboard.enabled = !open;
    }
  }

  btnAvatarOpen.addEventListener('click', () => setAvatarModalOpen(true, 'self'));
  btnAvatarClose.addEventListener('click', () => {
    if (!entered && !window.soloRequest) {
      if (avatarTarget.value === 'self' && avatarNameInput.value.trim()) {
        applyAndBroadcastProfile();
        return;
      }
      currentProfile.name ||= 'Student';
      entered = true;
      window.CAFE_SCENE?.applyLocalProfile(currentProfile);
      chatHeaderLabel.textContent = 'Cafe Chat (' + currentProfile.name + ')';
      joinCafe();
    }
    setAvatarModalOpen(false);
  });

  // Pause keyboard capture whenever typing or customizing avatar
  const textInputs = [
    chatInput, taskTitle, taskTopic, deskSelect, avatarNameInput, avatarTarget, buddySeatSelect,
    optPreset, optOutfitVibe, optPresetAcc,
    optHairStyle, optHairColor, optSkinTone, optTopColor, optPantsColor, optAccessory,
    noteDesk, noteTopic, noteTitle, noteContent, noteFilterDesk,
    mentorTopic, mentorName, projectName, projectStack
  ];
  window.CAFE_UI = {
    toast: showToast,
    isTyping: () => Boolean(document.querySelector('dialog[open]')) || !avatarModal.classList.contains('hidden') ||
      !hostLoginModal.classList.contains('hidden') || document.activeElement.matches('input,textarea,select'),
    onCounterInteract: () => claimWelcomeCoffee(true),
    onHoverZone: (info) => {
      if (!zoneInspector || !info) return;
      zoneInspector.textContent = `${info.label} [${info.tx}, ${info.ty}]`;
      zoneInspector.classList.toggle('blocked', !info.walkable);
    },
    onDeskFocus: (deskName) => {
      if (noteDesk && deskName) noteDesk.value = deskName;
    },
    onEditBuddy: (buddyId) => {
      setAvatarModalOpen(true, `buddy:${buddyId}`);
    },
    onBigScreenClick: () => {
      if (!isHostMode || !hostToken || !cafeState?.bigScreen) return;
      const nextMode = cafeState.bigScreen.mode === 'leaderboard' ? 'message' : 'leaderboard';
      updateBigScreenOnServer({
        mode: nextMode,
        leaderboardTab: cafeState.bigScreen.leaderboardTab || 'mentors',
        message: cafeState.bigScreen.message
      });
    }
  };

  textInputs.push(hostScreenInput, hostPasscodeInput);

  // Private Owner / Host Authentication (ONLY Gauri with HOST_KEY can unlock!)
  const urlParams = new URLSearchParams(window.location.search);
  const wantsHost = !window.soloRequest && urlParams.get('host') === 'true';
  localStorage.removeItem('2am_host_token');
  let hostToken = wantsHost ? sessionStorage.getItem('2am_host_token') || '' : '';
  let entered = false;
  let isHostMode = false;
  let hostActivityCache = [];
  const typingBySocket = new Map();

  function setHostLoginOpen(open) {
    if (!hostLoginModal) return;
    hostLoginModal.classList.toggle('hidden', !open);
    scene.hostLoginOpen = open;
    hostLoginError.classList.add('hidden');
    if (open) {
      hostPasscodeInput.value = '';
      setTimeout(() => hostPasscodeInput.focus(), 50);
    }
  }

  let signingOut = false;
  function clearHost() {
    if (!hostToken) return;
    sessionStorage.removeItem('2am_host_token');
    hostToken = '';
    isHostMode = false;
    window.location.reload();
  }

  document.getElementById('host-logout').addEventListener('click', async () => {
    if (signingOut) return;
    signingOut = true;
    const result = await cafeRequest('/api/host/logout', {
      method: 'POST', headers: { Authorization: 'Bearer ' + hostToken }
    }).catch(() => null);
    signingOut = false;
    if (!result?.ok) return showToast('Sign out failed. Please retry.');
    await result.text();
    if (hostToken) clearHost();
  });

  async function editRequest(url, options) {
    const headers = new Headers(options.headers);
    if (isHostMode) headers.set('Authorization', 'Bearer ' + hostToken);
    const res = await cafeRequest(url, { ...options, headers });
    if (!res.ok) showToast(res.status === 403
      ? 'Only the creator or café host can edit this.' : 'Could not save changes.');
    return res;
  }

  function applyVerifiedHostUI() {
    isHostMode = true;
    entered = true;
    history.replaceState(null, '', '/?host=true');
    document.getElementById('class-login').hidden = true;
    document.getElementById('class-help').hidden = true;
    document.getElementById('class-shortcut').hidden = false;
    btnHostToggle.classList.remove('hidden');
    btnHostToggle.classList.add('active');
    currentProfile = {
      name: 'Gauri',
      avatar: { preset: 'gauri', outfitVibe: 'original', accessory: 'none' },
      isHost: true
    };
    window.CAFE_PROFILE = currentProfile;
    chatHeaderLabel.textContent = 'Cafe Chat (Gauri 👑)';
    setAvatarModalOpen(false);
    setHostLoginOpen(false);
    setHostOpen(true);
    if (window.CAFE_SCENE) window.CAFE_SCENE.applyLocalProfile(currentProfile);
    if (socket && socketConnected) {
      if (hasJoined) socket.emit('host:auth', { token: hostToken }, result => {
        if (!result.ok) clearHost();
      });
      else joinCafe();
    }
    // The authenticated socket supplies the roster and activity atomically.
    classroom.open();
  }

  async function tryVerifySavedHostToken() {
    if (!hostToken) {
      if (wantsHost) {
        setAvatarModalOpen(false);
        setHostLoginOpen(true);
      }
      return;
    }
    try {
      const res = await cafeRequest('/api/host/verify', {
        headers: { Authorization: `Bearer ${hostToken}` }
      });
      if (res.ok) {
        applyVerifiedHostUI();
      } else {
        hostToken = '';
        sessionStorage.removeItem('2am_host_token');
        if (wantsHost) {
          setAvatarModalOpen(false);
          setHostLoginOpen(true);
        }
      }
    } catch (_e) {
      if (wantsHost) setHostLoginOpen(true);
    }
  }

  hostLoginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const passcode = hostPasscodeInput.value.trim();
    if (!passcode) return;
    hostLoginError.classList.add('hidden');
    try {
      const res = await cafeRequest('/api/host/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode })
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        hostLoginError.textContent = data.error || 'Wrong owner passcode.';
        hostLoginError.classList.remove('hidden');
        return;
      }
      hostPasscodeInput.value = "";
      hostToken = data.token;
      sessionStorage.setItem('2am_host_token', hostToken);
      applyVerifiedHostUI();
      showToast('Welcome back, Gauri! Owner mode unlocked 👑');
    } catch (_err) {
      hostLoginError.textContent = 'Could not reach server.';
      hostLoginError.classList.remove('hidden');
    }
  });

  btnHostLoginClose.addEventListener('click', () => {
    setHostLoginOpen(false);
    hostPasscodeInput.value = '';
    if (!entered) {
      history.replaceState(null, '', '/');
      setAvatarModalOpen(true);
    }
  });
  document.getElementById('class-login').onclick = () => {
    closeMenus();
    setHostLoginOpen(true);
  };

  // Secret keyboard shortcut (Ctrl+Shift+H) for Gauri to open Owner login anytime
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'h') {
      e.preventDefault();
      if (isHostMode) setHostOpen(hostPanel.classList.contains('collapsed'));
      else setHostLoginOpen(true);
    }
  });

  textInputs.forEach((el) => {
    el.addEventListener('focus', () => {
      if (game.input && game.input.keyboard) {
        game.input.keyboard.enabled = false;
      }
    });
    el.addEventListener('blur', () => {
      if (game.input && game.input.keyboard && avatarModal.classList.contains('hidden')) {
        game.input.keyboard.enabled = true;
      }
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') el.blur();
    });
  });

  // Guests always see the Avatar Creator; Owner mode only unlocks after server passcode check!
  if (!wantsHost && !hostToken) {
    setAvatarModalOpen(true);
    welcomeMode(!localStorage.getItem(guideKey) && !localStorage.getItem('2am_profile'));
  }
  document.getElementById('welcome-again').onclick = () => {
    closeMenus();
    setAvatarModalOpen(true);
    welcomeMode(true);
  };
  document.getElementById('welcome-style').onclick = () => {
    localStorage.setItem(guideKey, '1');
    welcomeMode(false);
    avatarNameInput.focus();
  };
  document.getElementById('welcome-focus').onclick = async () => {
    if (!await applyAndBroadcastProfile()) return;
    journal.open('Focus');
  };


  function showToast(message) {
    tierToast.textContent = message;
    tierToast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      tierToast.classList.add('hidden');
    }, 3400);
  }

  function appendChatLine(sender, text, isSystem = false) {
    const row = document.createElement('div');
    row.className = isSystem ? 'chat-line system' : 'chat-line';
    if (isSystem) {
      row.textContent = text;
    } else {
      const nameEl = document.createElement('span');
      nameEl.className = 'sender';
      nameEl.textContent = `${sender}:`;
      row.appendChild(nameEl);
      row.appendChild(document.createTextNode(text));
    }
    chatMessages.appendChild(row);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  appendChatLine('', 'Welcome to 2 A.M.! Log study tasks to earn ☕ badges & unlock membership tiers.', true);

  // ---------------------------------------------------------------------------
  // Phase 3: Tasks, Coffee Badges & Membership Tiers Rendering + API
  // ---------------------------------------------------------------------------
  function renderCafeState(state) {
    if (state.revision < cafeState?.revision) return;
    cafeState = state;
    if(state.personal) journal.refresh();
    window.CAFE_STATE = state;
    game.registry.set('welcomeCoffeeClaimed', state.claimedWelcomeCoffee);

    const coffees = state.totalCoffees;
    const balance = state.coffeeBalance ?? coffees;
    const tier = state.tier;
    const nextTier = state.nextTier;

    hudTierBadge.textContent = tier.badge;
    hudTierName.textContent = tier.name;
    hudCoffeeCount.textContent = String(coffees);
    hudBalanceCount.textContent = String(balance);

    if (window.CAFE_SCENE && window.CAFE_SCENE.syncDeskVisuals) {
      window.CAFE_SCENE.syncDeskVisuals(state);
      window.CAFE_SCENE.syncDeskNotes(state.notes || []);
      if (window.CAFE_SCENE.syncFriendBuddies) {
        window.CAFE_SCENE.syncFriendBuddies(state.friendAvatars || []);
      }
      if (window.CAFE_SCENE.updateBigScreen) {
        window.CAFE_SCENE.updateBigScreen(state.bigScreen, state.leaderboards);
      }
    }
    syncDynamicTopics(state);
    syncHostScreenUI(state.bigScreen);
    renderShopPanel(state);
    renderNotesPanel(state);
    renderRanksPanel(state);

    tierIcon.textContent = tier.badge;
    tierTitle.textContent = tier.name;
    tierSub.textContent = `${coffees} coffee badge${coffees === 1 ? '' : 's'} earned`;
    coffeeTotal.textContent = String(coffees);

    if (nextTier) {
      const span = nextTier.minCoffees - tier.minCoffees;
      const into = coffees - tier.minCoffees;
      const pct = Math.min(100, Math.max(0, Math.round((into / span) * 100)));
      tierProgressFill.style.width = `${pct}%`;
      const remaining = nextTier.minCoffees - coffees;
      tierNextLabel.textContent = `${remaining} ☕ more to unlock ${nextTier.badge} ${nextTier.name}`;
    } else {
      tierProgressFill.style.width = '100%';
      tierNextLabel.textContent = 'Max tier unlocked — 2 A.M. Legend!';
    }

    tierLadder.innerHTML = '';
    (state.tiers || []).forEach((t) => {
      const chip = document.createElement('span');
      const unlocked = coffees >= t.minCoffees;
      chip.className = unlocked ? 'tier-chip unlocked' : 'tier-chip';
      chip.textContent = `${t.badge} ${t.minCoffees}☕`;
      chip.title = `${t.name} (${t.minCoffees}+ coffees)`;
      tierLadder.appendChild(chip);
    });

    welcomeBanner.classList.toggle('hidden', Boolean(state.claimedWelcomeCoffee));

    // Render filtered tasks (pending first, then completed)
    const filtered = (state.tasks || []).filter(
      (t) => activeTopicFilter === 'All' || t.topic === activeTopicFilter
    );
    const sorted = [
      ...filtered.filter((t) => !t.completed),
      ...filtered.filter((t) => t.completed)
    ];

    taskList.innerHTML = '';
    if (sorted.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'empty-tasks';
      empty.textContent = 'No study tasks here yet — add one above!';
      taskList.appendChild(empty);
      return;
    }

    sorted.forEach((task) => {
      const li = document.createElement('li');
      li.className = task.completed ? 'task-item done' : 'task-item';

      const main = document.createElement('div');
      main.className = 'task-main';

      const tag = document.createElement('span');
      tag.className = 'topic-tag';
      tag.dataset.topic = task.topic;
      tag.textContent = task.topic;

      const text = document.createElement('span');
      text.className = 'task-text';
      text.textContent = task.title;
      text.title = task.title;

      main.appendChild(tag);
      main.appendChild(text);

      const actions = document.createElement('div');
      actions.className = 'task-actions';

      if (!task.completed) {
        const doneBtn = document.createElement('button');
        doneBtn.type = 'button';
        doneBtn.className = 'btn-done';
        doneBtn.textContent = 'Done +1☕';
        doneBtn.addEventListener('click', () => completeTask(task.id));
        actions.appendChild(doneBtn);
      } else {
        const earned = document.createElement('span');
        earned.className = 'earned-tag';
        earned.textContent = '☕+1';
        actions.appendChild(earned);
      }

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-del';
      delBtn.textContent = '×';
      delBtn.title = 'Remove task';
      delBtn.addEventListener('click', () => deleteTask(task.id));
      actions.appendChild(delBtn);

      li.appendChild(main);
      li.appendChild(actions);
      taskList.appendChild(li);
    });
  }

  async function fetchState() {
    try {
      const res = await cafeRequest('/api/state');
      if (!res.ok) return showToast('Saved café data unavailable. Please retry later.');
      const state = await res.json();
      renderCafeState(state);
    } catch (err) {
      console.warn('[API] Could not load state:', err);
    }
  }

  async function claimWelcomeCoffee(fromCounter = false) {
    if (cafeState && cafeState.claimedWelcomeCoffee) {
      if (fromCounter && window.CAFE_SCENE) {
        window.CAFE_SCENE.showSpeechBubble('Counter is open! Finish a task for another ☕');
      }
      return;
    }
    try {
      const res = await cafeRequest('/api/welcome-coffee', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentName: currentProfile.name })
      });
      const data = await res.json();
      if (data.state) {
        renderCafeState(data.state);
      }
      if (data.newlyAwarded) {
        if (window.CAFE_SCENE) {
          window.CAFE_SCENE.celebrateCoffee('+1 ☕ Welcome Badge!');
          window.CAFE_SCENE.showSpeechBubble("First coffee badge earned! Let's study ☕");
        }
        appendChatLine('', 'Gauri awarded your 1st Coffee Badge (+1 ☕)!', true);
        if (data.unlockedTier) {
          showToast(`Tier Unlocked: ${data.unlockedTier.badge} ${data.unlockedTier.name}!`);
        }
      }
    } catch (err) {
      console.warn('[API] Welcome coffee failed:', err);
    }
  }

  async function completeTask(id) {
    try {
      const res = await editRequest(`/api/tasks/${encodeURIComponent(id)}/complete`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentName: currentProfile.name })
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.state) renderCafeState(data.state);
      if (data.newlyAwarded) {
        if (window.CAFE_SCENE) {
          window.CAFE_SCENE.celebrateCoffee('+1 ☕ Earned!');
        }
        if (data.unlockedTier) {
          showToast(`Tier Unlocked: ${data.unlockedTier.badge} ${data.unlockedTier.name}!`);
          if (window.CAFE_SCENE) {
            window.CAFE_SCENE.showSpeechBubble(
              `Reached ${data.unlockedTier.name} ${data.unlockedTier.badge}!`
            );
          }
          appendChatLine('', `Membership tier unlocked: ${data.unlockedTier.badge} ${data.unlockedTier.name}!`, true);
        }
      }
    } catch (err) {
      console.warn('[API] Complete task failed:', err);
    }
  }

  async function deleteTask(id) {
    try {
      const res = await editRequest(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.state) renderCafeState(data.state);
    } catch (err) {
      console.warn('[API] Delete task failed:', err);
    }
  }

  taskForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = taskTitle.value.trim();
    if (!title) return;
    const topic = taskTopic.value;
    taskTitle.value = '';
    try {
      const res = await cafeRequest('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, topic })
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.state) renderCafeState(data.state);
    } catch (err) {
      console.warn('[API] Add task failed:', err);
    }
  });

  topicFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-topic]');
    if (!btn) return;
    activeTopicFilter = btn.dataset.topic;
    topicFilters.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    if (cafeState) renderCafeState(cafeState);
  });

  btnClaimWelcome.addEventListener('click', () => claimWelcomeCoffee(false));

  // ---------------------------------------------------------------------------
  // Phase 4: Desk Ownership & Decoration Shop Rendering + API
  // ---------------------------------------------------------------------------
  function renderShopPanel(state) {
    const balance = state.coffeeBalance ?? 0;
    const catalog = state.decorCatalog || [];
    const unlocked = state.unlockedDecor || [];
    const placed = state.placedDecor || [null, null, null];

    shopBalance.textContent = `${balance} ☕`;
    shopTotal.textContent = `${state.totalCoffees} ☕`;
    ownedDeskLabel.textContent = state.ownedDesk || 'None yet (free to claim!)';
    btnGotoDesk.disabled = !state.ownedDesk;

    // Populate desk selector options once or keep current selection synced
    const desks = state.desks || [];
    if (deskSelect.options.length !== desks.length) {
      deskSelect.innerHTML = '';
      desks.forEach((name) => {
        const opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        deskSelect.appendChild(opt);
      });
    }
    if (state.ownedDesk) {
      deskSelect.value = state.ownedDesk;
    }

    // Render 3 desk decoration slots
    deskSlotsBar.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const slotItemId = placed[i];
      const item = catalog.find((d) => d.id === slotItemId);
      const chip = document.createElement('div');
      chip.className = item ? 'desk-slot-chip filled' : 'desk-slot-chip';

      const label = document.createElement('span');
      label.textContent = item ? item.name.split(' ')[0] : `Slot ${i + 1}`;
      label.title = item ? item.name : `Empty slot ${i + 1}`;
      chip.appendChild(label);

      if (item) {
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.textContent = '×';
        rm.title = `Remove ${item.name} from Slot ${i + 1}`;
        rm.addEventListener('click', () => equipDecor(null, i));
        chip.appendChild(rm);
      }
      deskSlotsBar.appendChild(chip);
    }

    // Render shop items
    shopList.innerHTML = '';
    catalog.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'shop-item';

      const icon = document.createElement('div');
      icon.className = 'decor-icon';
      icon.style.backgroundPosition = `${-item.frame * 32}px 0px`;

      const info = document.createElement('div');
      info.className = 'shop-item-info';

      const nameEl = document.createElement('div');
      nameEl.className = 'shop-item-name';
      nameEl.textContent = item.name;

      const descEl = document.createElement('div');
      descEl.className = 'shop-item-desc';
      descEl.textContent = item.description;

      info.appendChild(nameEl);
      info.appendChild(descEl);

      const isOwned = unlocked.includes(item.id);
      const slotIdx = placed.indexOf(item.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shop-item-btn';

      if (!isOwned) {
        btn.textContent = `Buy ${item.cost}☕`;
        btn.disabled = balance < item.cost;
        btn.addEventListener('click', () => buyDecor(item.id));
      } else if (slotIdx !== -1) {
        btn.textContent = `Slot ${slotIdx + 1} ×`;
        btn.classList.add('remove');
        btn.addEventListener('click', () => equipDecor(null, slotIdx));
      } else {
        btn.textContent = 'Place';
        btn.classList.add('secondary');
        btn.addEventListener('click', () => equipDecor(item.id));
      }

      li.appendChild(icon);
      li.appendChild(info);
      li.appendChild(btn);
      shopList.appendChild(li);
    });
  }

  async function claimDesk(deskName) {
    try {
      const res = await cafeRequest('/api/desk/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deskName })
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not claim desk.');
        return;
      }
      if (data.state) renderCafeState(data.state);
      showToast(`Claimed ${deskName} as your personal desk!`);
      if (window.CAFE_SCENE) {
        window.CAFE_SCENE.showSpeechBubble(`Claimed ${deskName}!`);
      }
    } catch (err) {
      console.warn('[API] Claim desk failed:', err);
    }
  }

  async function buyDecor(itemId) {
    try {
      const res = await cafeRequest('/api/shop/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId })
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Purchase failed.');
        return;
      }
      if (data.state) renderCafeState(data.state);
      const itemName = data.item?.name || 'Decoration';
      showToast(`Bought ${itemName}!`);
      if (window.CAFE_SCENE) {
        window.CAFE_SCENE.playCoffeeChime();
        if (!data.state?.ownedDesk) {
          window.CAFE_SCENE.showSpeechBubble('Claim a desk above to display your decor!');
        } else {
          window.CAFE_SCENE.showSpeechBubble(`Placed ${itemName} on my desk!`);
        }
      }
    } catch (err) {
      console.warn('[API] Buy decor failed:', err);
    }
  }

  async function equipDecor(itemId, slot) {
    try {
      const res = await cafeRequest('/api/desk/equip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId, slot })
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not update desk decor.');
        return;
      }
      if (data.state) renderCafeState(data.state);
      if (itemId && !data.state?.ownedDesk) {
        showToast('Claim a personal desk first to see it in the cafe!');
      }
    } catch (err) {
      console.warn('[API] Equip decor failed:', err);
    }
  }

  btnClaimDesk.addEventListener('click', () => claimDesk(deskSelect.value));
  btnGotoDesk.addEventListener('click', () => {
    if (cafeState?.ownedDesk && window.CAFE_SCENE) {
      window.CAFE_SCENE.walkToDesk(cafeState.ownedDesk);
    }
  });

  // ---------------------------------------------------------------------------
  // Phase 7: Desk Note Sharing Rendering + API
  // ---------------------------------------------------------------------------
  function renderNotesPanel(state) {
    const desks = state.desks || [];
    const notes = state.notes || [];
    hudNotesCount.textContent = String(notes.length);

    if (noteDesk.options.length !== desks.length) {
      noteDesk.innerHTML = '';
      noteFilterDesk.innerHTML = '<option value="All">All Desks</option>';
      desks.forEach((name) => {
        const opt1 = document.createElement('option');
        opt1.value = name;
        opt1.textContent = name;
        noteDesk.appendChild(opt1);

        const opt2 = document.createElement('option');
        opt2.value = name;
        opt2.textContent = name;
        noteFilterDesk.appendChild(opt2);
      });
      if (state.ownedDesk) noteDesk.value = state.ownedDesk;
    }

    const filter = noteFilterDesk.value || 'All';
    const visibleNotes = notes.filter((n) => filter === 'All' || n.deskName === filter);

    notesList.innerHTML = '';
    if (visibleNotes.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'empty-tasks';
      empty.textContent = 'No study notes shared for this desk yet!';
      notesList.appendChild(empty);
      return;
    }

    visibleNotes.forEach((note) => {
      const li = document.createElement('li');
      li.className = 'note-card';

      const top = document.createElement('div');
      top.className = 'note-card-top';

      const left = document.createElement('div');
      left.className = 'task-main';
      const tag = document.createElement('span');
      tag.className = 'topic-tag';
      tag.dataset.topic = note.topic;
      tag.textContent = note.topic;
      const titleEl = document.createElement('span');
      titleEl.className = 'note-card-title';
      titleEl.textContent = note.title;
      left.appendChild(tag);
      left.appendChild(titleEl);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-del';
      delBtn.textContent = '×';
      delBtn.title = 'Remove note';
      delBtn.addEventListener('click', () => deleteNote(note.id));

      top.appendChild(left);
      top.appendChild(delBtn);

      const meta = document.createElement('div');
      meta.className = 'note-card-meta';
      meta.textContent = `📍 ${note.deskName} • by ${note.author}`;

      const body = document.createElement('div');
      body.className = 'note-card-body';
      body.textContent = note.content;

      li.appendChild(top);
      li.appendChild(meta);
      li.appendChild(body);
      notesList.appendChild(li);
    });
  }

  async function deleteNote(id) {
    try {
      const res = await editRequest(`/api/notes/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.state) renderCafeState(data.state);
    } catch (err) {
      console.warn('[API] Delete note failed:', err);
    }
  }

  noteForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = noteTitle.value.trim();
    const content = noteContent.value.trim();
    if (!title || !content) return;

    try {
      const res = await cafeRequest('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deskName: noteDesk.value,
          author: currentProfile.name,
          topic: noteTopic.value,
          title,
          content
        })
      });
      if (!res.ok) return;
      noteTitle.value = '';
      noteContent.value = '';
      const data = await res.json();
      if (data.state) renderCafeState(data.state);
      showToast(`Pinned note to ${noteDesk.value}!`);
    } catch (err) {
      console.warn('[API] Add note failed:', err);
    }
  });

  noteFilterDesk.addEventListener('change', () => {
    if (cafeState) renderNotesPanel(cafeState);
  });

  // ---------------------------------------------------------------------------
  // Phase 8: Leaderboards Rendering + Mentor / Project APIs
  // ---------------------------------------------------------------------------
  function medalFor(index) {
    if (index === 0) return '🥇';
    if (index === 1) return '🥈';
    if (index === 2) return '🥉';
    return `#${index + 1}`;
  }

  function renderRanksPanel(state) {
    const lb = state?.leaderboards;
    if (!lb) return;

    mentorForm.classList.toggle('hidden', activeRankTab !== 'mentors');
    projectForm.classList.toggle('hidden', activeRankTab !== 'projects');
    ranksList.innerHTML = '';

    if (activeRankTab === 'students') {
      const rows = lb.students || [];
      if (rows.length === 0) {
        ranksList.innerHTML = '<li class="empty-tasks">Complete tasks to appear on the board!</li>';
        return;
      }
      rows.forEach((s, idx) => {
        const li = document.createElement('li');
        li.className = `rank-row${idx < 3 ? ` top${idx + 1}` : ''}`;
        li.innerHTML = `
          <span class="rank-pos">${medalFor(idx)}</span>
          <div class="rank-info">
            <div class="rank-name">${s.tier?.badge || '🌙'} ${escapeHtml(s.name)}</div>
            <div class="rank-sub">${escapeHtml(s.tier?.name || 'Night Owl')} • ${s.tasksDone} tasks</div>
          </div>
          <span class="rank-score">☕ ${s.coffees}</span>
        `;
        ranksList.appendChild(li);
      });
    } else if (activeRankTab === 'topics') {
      const rows = lb.topics || [];
      const resources = state.topicResources || {};
      const maxScore = Math.max(1, ...rows.map((r) => r.score));
      rows.forEach((t, idx) => {
        const pct = Math.round((t.score / maxScore) * 100);
        const resInfo = resources[t.topic];
        const resLinkHtml = resInfo?.resourceUrl
          ? `<a class="resource-link" href="${escapeHtml(resInfo.resourceUrl)}" target="_blank" rel="noopener">▶ ${escapeHtml(resInfo.resourceName)} (long-form, no shorts)</a>`
          : '';
        const li = document.createElement('li');
        li.className = `rank-row${idx < 3 ? ` top${idx + 1}` : ''}`;
        li.innerHTML = `
          <span class="rank-pos">${medalFor(idx)}</span>
          <div class="rank-info">
            <div class="rank-name">${escapeHtml(t.topic)}</div>
            <div class="rank-sub">${t.tasksDone}/${t.tasksTotal} tasks • ${t.notesCount} notes</div>
            ${resInfo?.note ? `<div class="rank-sub">${escapeHtml(resInfo.note)}</div>` : ''}
            ${resLinkHtml}
            <div class="topic-bar-track"><div class="topic-bar-fill" style="width:${pct}%"></div></div>
          </div>
          <span class="rank-score">${t.score} pts</span>
        `;
        ranksList.appendChild(li);
      });
    } else if (activeRankTab === 'mentors') {
      const rows = lb.mentors || [];
      rows.forEach((m, idx) => {
        const li = document.createElement('li');
        li.className = `rank-row${idx < 3 ? ` top${idx + 1}` : ''}`;

        const pos = document.createElement('span');
        pos.className = 'rank-pos';
        pos.textContent = medalFor(idx);

        const info = document.createElement('div');
        info.className = 'rank-info';
        info.innerHTML = `
          <div class="rank-name">${escapeHtml(m.name)}</div>
          <div class="rank-sub">${escapeHtml(m.topic)} • added by ${escapeHtml(m.addedBy || 'Gauri')}</div>
        `;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-upvote';
        btn.textContent = `▲ ${m.votes || 0}`;
        btn.addEventListener('click', () => upvoteItem(`/api/mentors/${encodeURIComponent(m.id)}/upvote`));

        li.appendChild(pos);
        li.appendChild(info);
        li.appendChild(btn);
        ranksList.appendChild(li);
      });
    } else if (activeRankTab === 'projects') {
      const rows = lb.projects || [];
      rows.forEach((p, idx) => {
        const li = document.createElement('li');
        li.className = `rank-row${idx < 3 ? ` top${idx + 1}` : ''}`;

        const pos = document.createElement('span');
        pos.className = 'rank-pos';
        pos.textContent = medalFor(idx);

        const info = document.createElement('div');
        info.className = 'rank-info';
        info.innerHTML = `
          <div class="rank-name">${escapeHtml(p.name)}</div>
          <div class="rank-sub">${escapeHtml(p.stack)} • by ${escapeHtml(p.author || 'Gauri')}</div>
        `;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-upvote';
        btn.textContent = `★ ${p.votes || 0}`;
        btn.addEventListener('click', () => upvoteItem(`/api/projects/${encodeURIComponent(p.id)}/upvote`));

        li.appendChild(pos);
        li.appendChild(info);
        li.appendChild(btn);
        ranksList.appendChild(li);
      });
    }
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function upvoteItem(url) {
    try {
      const res = await cafeRequest(url, { method: 'POST' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.state) renderCafeState(data.state);
    } catch (err) {
      console.warn('[API] Upvote failed:', err);
    }
  }

  ranksTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-tab]');
    if (!btn) return;
    activeRankTab = btn.dataset.tab;
    ranksTabs.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
    if (cafeState) renderRanksPanel(cafeState);
  });

  mentorForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = mentorName.value.trim();
    if (!name) return;
    mentorName.value = '';
    try {
      const res = await cafeRequest('/api/mentors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, topic: mentorTopic.value, addedBy: currentProfile.name })
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.state) renderCafeState(data.state);
      showToast(`Added ${name} to Mentors leaderboard!`);
    } catch (err) {
      console.warn('[API] Add mentor failed:', err);
    }
  });

  projectForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = projectName.value.trim();
    if (!name) return;
    const stack = projectStack.value.trim();
    projectName.value = '';
    projectStack.value = '';
    try {
      const res = await cafeRequest('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, stack, author: currentProfile.name })
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.state) renderCafeState(data.state);
      showToast(`Added ${name} to Projects leaderboard!`);
    } catch (err) {
      console.warn('[API] Add project failed:', err);
    }
  });

  // ---------------------------------------------------------------------------
  // Toolbar Panel Toggles
  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  // Dynamic CS Engineering Topics & Owner Host Dashboard Helpers
  // ---------------------------------------------------------------------------
  function syncDynamicTopics(state) {
    const topics = state.topics || [];
    const resources = state.topicResources || {};
    if (!topics.length) return;

    [taskTopic, noteTopic, mentorTopic].forEach((sel) => {
      if (!sel || sel.options.length === topics.length) return;
      sel.innerHTML = '';
      topics.forEach((t) => {
        const opt = document.createElement('option');
        opt.value = t;
        opt.textContent = t;
        sel.appendChild(opt);
      });
    });

    if (topicFilters.children.length !== topics.length + 1) {
      topicFilters.innerHTML = '';
      const allBtn = document.createElement('button');
      allBtn.type = 'button';
      allBtn.dataset.topic = 'All';
      allBtn.textContent = 'All';
      allBtn.classList.toggle('active', activeTopicFilter === 'All');
      topicFilters.appendChild(allBtn);

      topics.forEach((t) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.topic = t;
        b.textContent = resources[t]?.short || t;
        b.title = resources[t]?.note ? `${t}: ${resources[t].note}` : t;
        b.classList.toggle('active', activeTopicFilter === t);
        topicFilters.appendChild(b);
      });
    }
  }

  function syncHostScreenUI(bs) {
    if (!bs) return;
    btnScreenMsg.classList.toggle('active', bs.mode !== 'leaderboard');
    btnScreenLb.classList.toggle('active', bs.mode === 'leaderboard');
    if (bs.leaderboardTab) hostScreenTab.value = bs.leaderboardTab;
    if (document.activeElement !== hostScreenInput && bs.message) {
      hostScreenInput.value = bs.message;
    }
  }

  function renderHostStudents() {
    if (!isHostMode || hostPanel.classList.contains('collapsed') || scene.presentingClass) return;
    hostStudentsList.innerHTML = '';
    if (!onlinePlayersCache.length) {
      hostStudentsList.innerHTML = '<li class="empty-tasks">No other students connected yet. Share your link!</li>';
      return;
    }
    onlinePlayersCache.forEach((p) => {
      const li = document.createElement('li');
      li.className = 'host-student-row';
      const status = p.isSitting
        ? `Sitting at ${p.activeDeskName || 'table'}`
        : p.isMoving ? 'Walking around cafe' : 'Idle in cafe';
      const typing = typingBySocket.get(p.id);
      li.innerHTML = `
        <div><strong>${escapeHtml(p.name)}${p.isHost ? ' 👑' : ''}</strong> — <span class="rank-sub">${escapeHtml(status)}</span></div>
        ${typing ? `<div class="host-typing-line">⌨️ Typing…</div>` : ''}
      `;
      hostStudentsList.appendChild(li);
    });
  }

  function renderHostActivity() {
    if (!isHostMode || hostPanel.classList.contains('collapsed') || scene.presentingClass) return;
    hostActivityList.innerHTML = '';
    if (!hostActivityCache.length) {
      hostActivityList.innerHTML = '<li class="empty-tasks">Activity will appear here live.</li>';
      return;
    }
    hostActivityCache.slice(0, 18).forEach((entry) => {
      const li = document.createElement('li');
      li.className = 'host-activity-item';
      const timeStr = new Date(entry.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      li.textContent = `[${timeStr}] ${entry.text}`;
      hostActivityList.appendChild(li);
    });
  }

  async function updateBigScreenOnServer(payload) {
    if (!isHostMode || !hostToken) {
      showToast('Only Gauri (Owner) can update the Big Screen.');
      return;
    }
    try {
      const res = await cafeRequest('/api/screen', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${hostToken}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.state) {
        cafeState = data.state;
        window.CAFE_STATE = data.state;
        syncHostScreenUI(data.bigScreen);
        if (window.CAFE_SCENE?.updateBigScreen) {
          window.CAFE_SCENE.updateBigScreen(data.bigScreen, data.state.leaderboards);
        }
      }
    } catch (err) {
      console.warn('[API] Big screen update failed:', err);
    }
  }

  btnScreenMsg.addEventListener('click', () => {
    updateBigScreenOnServer({
      mode: 'message',
      leaderboardTab: hostScreenTab.value,
      message: hostScreenInput.value.trim() || 'Welcome to 2 A.M. Cafe! ☕'
    });
  });

  btnScreenLb.addEventListener('click', () => {
    updateBigScreenOnServer({
      mode: 'leaderboard',
      leaderboardTab: hostScreenTab.value,
      message: hostScreenInput.value.trim()
    });
  });

  btnScreenSend.addEventListener('click', () => {
    const msg = hostScreenInput.value.trim();
    if (!msg) return;
    updateBigScreenOnServer({ mode: 'message', leaderboardTab: hostScreenTab.value, message: msg });
    showToast('Updated the Big 3D Screen!');
  });

  hostScreenTab.addEventListener('change', () => {
    updateBigScreenOnServer({
      mode: 'leaderboard',
      leaderboardTab: hostScreenTab.value,
      message: hostScreenInput.value.trim()
    });
  });

  function setHostOpen(open) {
    hostPanel.classList.toggle('collapsed', !open);
    btnHostToggle.setAttribute('aria-expanded', String(open));
    btnHostToggle.classList.toggle('active', open);
    if (open) {
      setTasksOpen(false);
      setShopOpen(false);
      setNotesOpen(false);
      setRanksOpen(false);
      renderHostStudents();
      renderHostActivity();
    }
  }

  function setTasksOpen(open) {
    if (open && innerWidth < 740) setChatOpen(false);
    tasksPanel.classList.toggle('collapsed', !open);
    btnTasksToggle.setAttribute('aria-expanded', String(open));
    btnTasksToggle.classList.toggle('active', open);
    if (open) {
      setShopOpen(false);
      setNotesOpen(false);
      setRanksOpen(false);
      setHostOpen(false);
    }
    if (!open && textInputs.includes(document.activeElement)) {
      document.activeElement.blur();
    }
  }

  function setShopOpen(open) {
    shopPanel.classList.toggle('collapsed', !open);
    btnShopToggle.setAttribute('aria-expanded', String(open));
    btnShopToggle.classList.toggle('active', open);
    if (open) {
      setTasksOpen(false);
      setNotesOpen(false);
      setRanksOpen(false);
      setHostOpen(false);
    }
    if (!open && document.activeElement === deskSelect) {
      deskSelect.blur();
    }
  }

  function setNotesOpen(open) {
    notesPanel.classList.toggle('collapsed', !open);
    btnNotesToggle.setAttribute('aria-expanded', String(open));
    btnNotesToggle.classList.toggle('active', open);
    if (open) {
      setTasksOpen(false);
      setShopOpen(false);
      setRanksOpen(false);
      setHostOpen(false);
    }
    if (!open && [noteTitle, noteContent].includes(document.activeElement)) {
      document.activeElement.blur();
    }
  }

  function setRanksOpen(open) {
    ranksPanel.classList.toggle('collapsed', !open);
    btnRanksToggle.setAttribute('aria-expanded', String(open));
    btnRanksToggle.classList.toggle('active', open);
    if (open) {
      setTasksOpen(false);
      setShopOpen(false);
      setNotesOpen(false);
      setHostOpen(false);
    }
    if (!open && [mentorName, projectName, projectStack].includes(document.activeElement)) {
      document.activeElement.blur();
    }
  }

  function setChatOpen(open) {
    if (open && innerWidth < 740) {
      for (const close of [setTasksOpen,setShopOpen,setNotesOpen,setRanksOpen,setHostOpen]) close(false);
    }
    chatPanel.classList.toggle('collapsed', !open);
    btnChatToggle.setAttribute('aria-expanded', String(open));
    btnChatToggle.classList.toggle('active', open);
    if (!open && document.activeElement === chatInput) {
      chatInput.blur();
    }
  }

  btnTasksToggle.addEventListener('click', () => {
    setTasksOpen(tasksPanel.classList.contains('collapsed'));
  });
  btnTasksMin.addEventListener('click', () => setTasksOpen(false));

  btnShopToggle.addEventListener('click', () => {
    setShopOpen(shopPanel.classList.contains('collapsed'));
  });
  btnShopMin.addEventListener('click', () => setShopOpen(false));

  btnNotesToggle.addEventListener('click', () => {
    setNotesOpen(notesPanel.classList.contains('collapsed'));
  });
  btnNotesMin.addEventListener('click', () => setNotesOpen(false));

  btnRanksToggle.addEventListener('click', () => {
    setRanksOpen(ranksPanel.classList.contains('collapsed'));
  });
  btnRanksMin.addEventListener('click', () => setRanksOpen(false));

  btnHostToggle.addEventListener('click', () => {
    setHostOpen(hostPanel.classList.contains('collapsed'));
  });
  btnHostMin.addEventListener('click', () => setHostOpen(false));

  btnGroupStudy.addEventListener('click', () => {
    if (!window.CAFE_SCENE?.gatherGroupStudy) return;
    const active = window.CAFE_SCENE.gatherGroupStudy();
    btnGroupStudy.classList.toggle('active', active);
    btnGroupStudy.textContent = active ? 'Group LIVE 🔥' : 'Group 👥';
  });

  btnChatToggle.addEventListener('click', () => {
    setChatOpen(chatPanel.classList.contains('collapsed'));
  });
  btnChatMin.addEventListener('click', () => setChatOpen(false));

  btnOverview.addEventListener('click', () => {
    if (!window.CAFE_SCENE) return;
    const isOverview = window.CAFE_SCENE.toggleOverviewMode();
    btnOverview.classList.toggle('active', isOverview);
    btnOverview.textContent = isOverview ? 'Follow me' : 'Overview';
  });

  btnBounds.addEventListener('click', () => {
    if (!window.CAFE_SCENE) return;
    const shown = window.CAFE_SCENE.toggleBoundsOverlay();
    btnBounds.classList.toggle('active', shown);
    btnBounds.textContent = shown ? 'Hide Bounds' : 'Show Bounds';
  });

  // ---------------------------------------------------------------------------
  // Socket.IO Multiplayer & Live Chat
  // ---------------------------------------------------------------------------
  let socket = null;
  let socketConnected = false;
  let mySocketId = null;
  let hasJoined = false;
  let hasConnected = false;

  function joinCafe() {
    if (!entered || !socketConnected || !window.CAFE_SCENE || hasJoined) return;
    hasJoined = true;
    socket.emit('player:join', { ...currentProfile, hostToken: isHostMode ? hostToken : '' });
  }

  window.CAFE_NET = {
    onSceneReady: (scene) => {
      joinCafe();
      if (pendingSnapshot) {
        scene.syncPlayersSnapshot(pendingSnapshot, mySocketId);
        pendingSnapshot = null;
      }
    },
    emitMove: (moveData) => {
      if (socket && socketConnected && hasJoined) {
        socket.emit('player:move', moveData);
      }
    },
    emitKick: (targetId) => {
      if (socket && socketConnected && hasJoined) {
        socket.emit('player:kick', { targetId });
      }
    }
  };

  let pendingSnapshot = null;

  async function applyAndBroadcastProfile() {
    const targetVal = avatarTarget.value || 'self';
    if (!entered && !window.soloRequest && targetVal === 'self' && !avatarNameInput.value.trim()) {
      avatarNameInput.setCustomValidity('Enter your name or nickname so your classmates can find you.');
      avatarNameInput.reportValidity();
      avatarNameInput.setCustomValidity('');
      return false;
    }
    const cleanName = avatarNameInput.value.trim().slice(0, 18) || 'Student';
    const cleanAvatar = JSON.parse(JSON.stringify(draftProfile.avatar));

    if (targetVal === 'new-buddy' || targetVal.startsWith('buddy:')) {
      const existingId = targetVal.startsWith('buddy:') ? targetVal.slice(6) : null;
      try {
        const res = await editRequest('/api/friends', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: existingId,
            name: cleanName,
            seatName: buddySeatSelect.value,
            avatar: cleanAvatar
          })
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.state) renderCafeState(data.state);
        showToast(`${cleanName}'s avatar saved at ${buddySeatSelect.value}!`);
      } catch (err) {
        console.warn('[API] Save friend avatar failed:', err);
      }
      setAvatarModalOpen(false);
      return;
    }

    if (targetVal.startsWith('online:')) {
      const onlineId = targetVal.slice(7);
      if (socket && socketConnected) {
        socket.emit('player:update', {
          targetId: onlineId,
          name: cleanName,
          avatar: cleanAvatar
        });
      }
      showToast(`Updated ${cleanName}'s avatar!`);
      setAvatarModalOpen(false);
      return;
    }

    entered = true;
    currentProfile = {
      name: cleanName,
      avatar: cleanAvatar
    };
    window.CAFE_PROFILE = currentProfile;
    chatHeaderLabel.textContent = `Cafe Chat (${currentProfile.name})`;

    try {
      localStorage.setItem('2am_profile', JSON.stringify(currentProfile));
      if (!isHostMode) journal.updateAvatar();
    } catch (_e) {
      // ignore storage errors
    }

    if (window.CAFE_SCENE) {
      window.CAFE_SCENE.applyLocalProfile(currentProfile);
    }

    if (socket && socketConnected) {
      if (!hasJoined) {
        joinCafe();
      } else {
        socket.emit('player:update', currentProfile);
      }
    }

    setAvatarModalOpen(false);
    return true;
  }

  btnBuddyDelete.addEventListener('click', async () => {
    const targetVal = avatarTarget.value || '';
    if (!targetVal.startsWith('buddy:')) return;
    const id = targetVal.slice(6);
    try {
      const res = await editRequest(`/api/friends/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.state) renderCafeState(data.state);
      showToast('Removed friend buddy from cafe.');
      setAvatarModalOpen(false);
    } catch (err) {
      console.warn('[API] Remove friend failed:', err);
    }
  });

  btnAvatarEnter.addEventListener('click', applyAndBroadcastProfile);
  avatarNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (avatarModal.classList.contains('welcoming')) document.getElementById('welcome-focus').click();
      else applyAndBroadcastProfile();
    }
  });

  chatHeaderLabel.textContent = `Cafe Chat (${currentProfile.name})`;

  const invite = document.getElementById('invite-cafe');
  invite.addEventListener('click', async () => {
    if (window.soloRequest) {
      if (invite.dataset.server) location.assign(invite.dataset.server);
      return;
    }
    const url = location.origin + '/';
    try {
      if (navigator.share) await navigator.share({ title: '2 A.M. Study Café', url });
      else {
        await navigator.clipboard.writeText(url);
        showToast('Café link copied');
      }
    } catch (error) {
      if (error.name !== 'AbortError') window.prompt('Copy your café link', url);
    }
  });
  if (window.soloRequest) {
    serverLabel.textContent = 'Solo · local saves';
    serverPill.classList.remove('offline');
    for (const id of ['online-pill', 'btn-chat-toggle']) document.getElementById(id).style.display = 'none';
  } else if (typeof io === 'function') {
    socket = io({ auth: { movement: 'frames' } });

    socket.on('connect', () => {
      invite.textContent = 'Invite friends';
      invite.hidden = false;
      socketConnected = true;
      mySocketId = socket.id;
      serverPill.classList.remove('offline');
      serverPill.classList.add('online');
      serverLabel.textContent = 'Server OK';

      joinCafe();
      if (hasConnected) fetchState();
      hasConnected = true;
    });

    socket.on('host:revoked', () => { if (!signingOut) clearHost(); });
    socket.on('cafe:full', () => showToast('Café full. Please try again later.'));
    socket.on('player:position', (player,reason) => {
      if (reason === 'seat') showToast('That seat was just taken.');
      window.CAFE_SCENE?.restorePosition(player);
    });
    let revisionTimer;
    socket.on('state:revision', revision => {
      clearTimeout(revisionTimer);
      revisionTimer = setTimeout(() => {
        if (!cafeState || revision > cafeState.revision) fetchState();
      }, 75);
    });

    socket.on('disconnect', () => {
      for (const id of typingBySocket.keys()) window.CAFE_SCENE?.setRemoteTyping({ id, active: false });
      typingBySocket.clear();
      onlineCount.textContent = '–';
      onlinePlayersCache = [];
      refreshRoster();
      invite.hidden = true;
      socketConnected = false;
      hasJoined = false;
      serverPill.classList.remove('online');
      serverPill.classList.add('offline');
      serverLabel.textContent = 'Offline';
    });

    socket.on('players:count', (count) => {
      onlineCount.textContent = String(count);
    });

    let rosterTimer;
    function refreshRoster() {
      if (!isHostMode) return;
      classroom.refresh();
      if (rosterTimer) return;
      rosterTimer = setTimeout(() => {
        rosterTimer = null;
        renderHostStudents();
      }, 200);
    }
    socket.on('players:snapshot', (list) => {
      onlineCount.textContent = String(list.length);
      refreshRoster();
      onlinePlayersCache = Array.isArray(list) ? list : [];
      if (window.CAFE_SCENE) {
        window.CAFE_SCENE.syncPlayersSnapshot(list, mySocketId);
      } else {
        pendingSnapshot = list;
      }
    });

    socket.on('player:joined', (player) => {
      if (!hasJoined || !player || player.id === mySocketId) return;
      refreshRoster();
      onlinePlayersCache = [...onlinePlayersCache.filter((p) => p.id !== player.id), player];
      if (window.CAFE_SCENE) {
        window.CAFE_SCENE.addOrUpdateRemotePlayer(player);
      }
      appendChatLine('', `${player.name} entered the cafe.`, true);
    });

    socket.on('player:updated', (player) => {
      if (!hasJoined || !player) return;
      const index = onlinePlayersCache.findIndex(p => p.id === player.id);
      if (index >= 0) onlinePlayersCache[index] = player;
      else onlinePlayersCache.push(player);
      refreshRoster();
      if (player.id === mySocketId) {
        currentProfile = { name: player.name, avatar: player.avatar, isHost: player.isHost };
        window.CAFE_PROFILE = currentProfile;
        chatHeaderLabel.textContent = `Cafe Chat (${currentProfile.name})`;
        if (window.CAFE_SCENE) window.CAFE_SCENE.applyLocalProfile(currentProfile);
        return;
      }
      if (window.CAFE_SCENE) {
        window.CAFE_SCENE.addOrUpdateRemotePlayer(player);
      }
    });

    function receiveMove(data) {
      if (!hasJoined || !data || data.id === mySocketId) return;
      window.CAFE_SCENE?.moveRemotePlayer(data);
      if (!isHostMode) return;
      const person = onlinePlayersCache.find(p => p.id === data.id);
      if (!person) return;
      const changed = person.isMoving !== data.isMoving || person.activeDeskName !== data.activeDeskName;
      Object.assign(person, data);
      if (changed && !scene.presentingClass) refreshRoster();
    }
    socket.on('player:moved', receiveMove);
    socket.on('players:moved', frame => {
      for (const [id, x, y, facing, isMoving, isSitting, sitMode, activeDeskName] of frame) {
        receiveMove({ id, x, y, facing, isMoving, isSitting, sitMode, activeDeskName });
      }
    });

    socket.on('player:left', ({ id }) => {
      refreshRoster();
      typingBySocket.delete(id);
      onlinePlayersCache = onlinePlayersCache.filter((p) => p.id !== id);
      if (window.CAFE_SCENE) {
        window.CAFE_SCENE.removeRemotePlayer(id);
      }
    });

    socket.on('player:kicked', (event) => {
      if (window.CAFE_SCENE) {
        window.CAFE_SCENE.handleKickEvent(event, mySocketId);
      }
      if (event?.fromName && event?.targetName) {
        appendChatLine('', `${event.fromName} jokingly kicked ${event.targetName}! 💥`, true);
      }
    });

    socket.on('notes:updated', (notes) => {
      if (cafeState) {
        cafeState.notes = notes;
        renderNotesPanel(cafeState);
      }
      if (window.CAFE_SCENE) {
        window.CAFE_SCENE.syncDeskNotes(notes);
      }
    });

    socket.on('leaderboards:updated', (leaderboards) => {
      if (cafeState) {
        cafeState.leaderboards = leaderboards;
        renderRanksPanel(cafeState);
        if (window.CAFE_SCENE?.updateBigScreen) {
          window.CAFE_SCENE.updateBigScreen(cafeState.bigScreen, leaderboards);
        }
      }
    });

    socket.on('screen:updated', (bigScreen) => {
      if (cafeState) {
        cafeState.bigScreen = bigScreen;
      }
      syncHostScreenUI(bigScreen);
      if (window.CAFE_SCENE?.updateBigScreen) {
        window.CAFE_SCENE.updateBigScreen(bigScreen, cafeState?.leaderboards);
      }
    });

    socket.on('host:activity:snapshot', (list) => {
      hostActivityCache = Array.isArray(list) ? list : [];
      renderHostActivity();
    });

    socket.on('host:activity', (entry) => {
      if (!entry) return;
      hostActivityCache.unshift(entry);
      if (hostActivityCache.length > 35) hostActivityCache.pop();
      renderHostActivity();
    });

    socket.on('player:typing', (data) => {
      if (!data || !data.id) return;
      typingBySocket.set(data.id, data.active === true);
      refreshRoster();
      if (data.id !== mySocketId && window.CAFE_SCENE?.setRemoteTyping) {
        window.CAFE_SCENE.setRemoteTyping(data);
      }
    });

    socket.on('friends:updated', (friendAvatars) => {
      if (cafeState) {
        cafeState.friendAvatars = friendAvatars;
      }
      if (window.CAFE_SCENE && window.CAFE_SCENE.syncFriendBuddies) {
        window.CAFE_SCENE.syncFriendBuddies(friendAvatars);
      }
    });

    socket.on('chat:message', (msg) => {
      appendChatLine(msg.sender || 'Friend', msg.text);
      if (window.CAFE_SCENE) {
        const ownerId = msg.id && msg.id === mySocketId ? 'local' : msg.id;
        window.CAFE_SCENE.showSpeechBubble(msg.text, ownerId);
      }
    });
  } else {
    serverLabel.textContent = 'Offline';
  }

  // Never transmit the input value before submit.
  chatInput.addEventListener('input', () => {
    if (socket && socketConnected) {
      socket.volatile.emit('player:typing', { active: Boolean(chatInput.value) });
    }
  });

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;
    chatInput.value = '';
    if (socket && socketConnected) {
      socket.emit('player:typing', { active: false });
      socket.emit('chat:message', { sender: currentProfile.name, text });
    } else {
      appendChatLine(currentProfile.name, text);
      if (window.CAFE_SCENE) {
        window.CAFE_SCENE.showSpeechBubble(text, 'local');
      }
    }
  });

  btnKick.addEventListener('click', () => {
    if (window.CAFE_SCENE) {
      window.CAFE_SCENE.triggerKickOnTarget();
    }
  });

  btnNightMode.addEventListener('click', () => {
    if (!window.CAFE_SCENE || !window.CAFE_SCENE.toggleNightMode) return;
    setCycle(false);
    const isNight = window.CAFE_SCENE.toggleNightMode();
    localStorage.setItem('cafe-night', isNight ? 'on' : 'off');
    btnNightMode.classList.toggle('active', isNight);
    btnNightMode.textContent = isNight ? '2 A.M. 🌙' : 'Day ☀️';
  });

  // Official Spotify Embed Tracks (Exact links provided by Gauri!)
  const SPOTIFY_TRACKS = {
    'pied-piper': {
      title: '♪ Pied Piper — BTS',
      id: '1ZPeaPDjQOOC8hw1mNjyjF',
      url: 'https://open.spotify.com/track/1ZPeaPDjQOOC8hw1mNjyjF'
    },
    telepathy: {
      title: '♪ Telepathy — BTS',
      id: '6Fnvi5QnVkTskSzeRvvQds',
      url: 'https://open.spotify.com/track/6Fnvi5QnVkTskSzeRvvQds'
    },
    coffee: {
      title: '♪ Coffee — BTS',
      id: '4eqHEzFsCCiGALC1MHbqnU',
      url: 'https://open.spotify.com/track/4eqHEzFsCCiGALC1MHbqnU'
    }
  };

  musicSelect.addEventListener('change', () => {
    const key = musicSelect.value;
    window.LofiAudio.stop();
    if (key === 'off' || !SPOTIFY_TRACKS[key]) {
      spotifyPanel.classList.add('hidden');
      spotifyIframe.src = '';
      if (key === 'local') window.LofiAudio.playTrack('coffee');
      return;
    }

    const track = SPOTIFY_TRACKS[key];
    spotifyTitle.textContent = track.title;
    spotifyOpenLink.href = track.url;
    spotifyIframe.src = `https://open.spotify.com/embed/track/${track.id}?utm_source=generator&theme=0`;
    spotifyPanel.classList.remove('hidden');
    showToast(`Loaded ${track.title} on Spotify player`);
  });

  btnSpotifyClose.addEventListener('click', () => {
    spotifyPanel.classList.add('hidden');
    spotifyIframe.src = '';
    musicSelect.value = 'off';
  });

  // ---------------------------------------------------------------------------
  // PWA Installation & Service Worker
  // ---------------------------------------------------------------------------
  let deferredInstallPrompt = null;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    btnInstallApp.classList.remove('hidden');
  });

  btnInstallApp.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    if (outcome === 'accepted') {
      btnInstallApp.classList.add('hidden');
    }
  });

  window.addEventListener('appinstalled', () => {
    btnInstallApp.classList.add('hidden');
    showToast('2 A.M. installed as an app!');
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch((err) => {
        console.warn('[PWA] Service Worker registration failed:', err);
      });
    });
  }

  const tools = document.getElementById('cafe-tools');
  const menu = document.getElementById('btn-tools');
  const stand = document.getElementById('stand');
  const rain = document.getElementById('rain');
  const motion = document.getElementById('motion');
  const mute = document.getElementById('mute');
  const touch = matchMedia('(pointer: coarse)');
  if (touch.matches) zoneInspector.textContent = 'Joystick to walk · Tap to sit · Drag to orbit';
  function showTools(open) {
    if (open && innerWidth < 740) setChatOpen(false);
    tools.hidden = !open;
    menu.setAttribute('aria-expanded', String(open));
  }
  // Move the existing controls so both layouts share handlers, state and tab order.
  const toolbar = document.getElementById('hud-toolbar');
  const dock = document.getElementById('cafe-dock');
  const mobileTools = [...tools.children];
  const mobileDock = [...dock.children];
  const drinksButton = document.getElementById('drinks-open');
  const classicControls = [
    btnAvatarOpen, btnTasksToggle, btnShopToggle, btnNotesToggle, drinksButton,
    btnRanksToggle, btnOverview, btnBounds, document.getElementById('class-help'),
    btnKick, document.getElementById('pond-toss'), btnGroupStudy, btnHostToggle,
    btnNightMode, document.getElementById('ambience'), musicSelect, btnChatToggle,
    btnInstallApp, document.getElementById('open-study'), stand
  ];
  const wide = matchMedia('(min-width: 741px)');
  function layoutToolbar() {
    showTools(false);
    if (wide.matches) {
      menu.before(...classicControls);
    } else {
      tools.append(...mobileTools);
      dock.append(...mobileDock);
    }
  }
  layoutToolbar();
  wide.addEventListener('change', layoutToolbar);

  // The number of rows changes with the host, install and seat controls.
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--toolbar-height', toolbar.offsetHeight + 'px');
  }).observe(toolbar);

  const showPanels = matchMedia('(min-width: 900px) and (min-height: 520px)');
  function layoutPanels() {
    const expand = showPanels.matches;
    if (expand && [hostPanel, shopPanel, notesPanel, ranksPanel].every(panel => panel.classList.contains('collapsed'))) {
      setTasksOpen(true);
    } else if (!expand) {
      setTasksOpen(false);
    }
    setChatOpen(expand && !window.soloRequest);
  }
  layoutPanels();
  showPanels.addEventListener('change', layoutPanels);

  menu.addEventListener('click', () => showTools(tools.hidden));
  document.addEventListener('click', e => {
    if (menu.contains(e.target)) return;
    if (!tools.contains(e.target) || e.target.closest('button[aria-expanded]')) showTools(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !tools.hidden) {
      showTools(false);
      menu.focus();
    }
  });
  window.CAFE_UI.seated = sitting => { stand.hidden = !sitting; };
  stand.addEventListener('click', () => window.CAFE_SCENE?.standUpIfSitting());
  const scene = window.Cafe3D.mount(gameContainer, worldLabels);
  const ambience = document.getElementById('ambience');
  ambience.onclick = () => {
    const enabled = window.LofiAudio.setAmbience(ambience.getAttribute('aria-pressed') !== 'true');
    ambience.setAttribute('aria-pressed', String(enabled));
  };
  document.getElementById('pond-toss').onclick = () => {
    showTools(false);
    scene.tossPebble();
  };
  const cycle = document.getElementById('cycle');
  let liveSky = localStorage.getItem('cafe-cycle') === 'on';
  function syncSky() {
    if (!liveSky || !scene.atmosphere) return;
    // Six five-minute intervals in a café day, with a longer night.
    const slot = Math.floor((window.CAFE_UI.serverTime?.() ?? Date.now()) / 300000);
    if (scene.nightMode !== (slot % 6 < 4)) scene.toggleNightMode();
    scene.raining = [0, 2, 5].includes(slot % 7);
    btnNightMode.classList.toggle('active', scene.nightMode);
    btnNightMode.textContent = scene.nightMode ? '2 A.M. 🌙' : 'Day ☀️';
    updatePreferences();
  }
  function setCycle(enabled) {
    if (!enabled && liveSky) {
      localStorage.setItem('cafe-night', scene.nightMode ? 'on' : 'off');
      localStorage.setItem('cafe-rain', scene.raining ? 'on' : 'off');
    }
    liveSky = enabled;
    localStorage.setItem('cafe-cycle', enabled ? 'on' : 'off');
    cycle.setAttribute('aria-pressed', String(enabled));
    syncSky();
  }
  cycle.addEventListener('click', () => setCycle(!liveSky));
  cycle.setAttribute('aria-pressed', String(liveSky));
  scene.onSkyReady = () => {
    if (!liveSky && localStorage.getItem('cafe-night') === 'off' && scene.nightMode) {
      scene.toggleNightMode();
      btnNightMode.classList.remove('active');
      btnNightMode.textContent = 'Day ☀️';
    }
    syncSky();
  };
  setInterval(syncSky, 5000);
  function updatePreferences() {
    const reduced = scene.reducedMotion;
    motion.setAttribute('aria-pressed', String(reduced));
    rain.setAttribute('aria-pressed', String(scene.raining && !reduced));
    rain.disabled = reduced;
    document.body.classList.toggle('reduced', reduced);
  }
  motion.addEventListener('click', () => {
    scene.reducedMotion = !scene.reducedMotion;
    localStorage.setItem('cafe-motion', scene.reducedMotion ? 'reduce' : 'full');
    updatePreferences();
  });
  rain.addEventListener('click', () => {
    setCycle(false);
    scene.raining = !scene.raining;
    localStorage.setItem('cafe-rain', scene.raining ? 'on' : 'off');
    updatePreferences();
  });
  mute.addEventListener('click', () => {
    scene.muted = !scene.muted;
    mute.setAttribute('aria-pressed', String(scene.muted));
    musicSelect.disabled = scene.muted;
    ambience.disabled = scene.muted;
    if (scene.muted) {
      window.LofiAudio.setAmbience(false);
      ambience.setAttribute('aria-pressed', 'false');
      musicSelect.value = 'off';
      musicSelect.dispatchEvent(new Event('change'));
      scene._audioCtx?.suspend();
    } else scene._audioCtx?.resume();
  });
  updatePreferences();
  function closeMenus() {
    showTools(false);
    if (showPanels.matches) return;
    for (const close of [setTasksOpen, setShopOpen, setNotesOpen, setRanksOpen, setHostOpen, setChatOpen]) {
      close(false);
    }
  }
  const classroom = mountClassroom({
    socket, scene, closeMenus, toast: showToast, isHost: () => isHostMode,
    getPlayers: () => onlinePlayersCache, showHost: () => setHostOpen(true)
  });
  mountCounter({ socket, scene, closeMenus, toast: showToast });
  tryVerifySavedHostToken();
  window.CAFE_UI.openCabin = mountCabin({scene,socket,closeMenus,toast:showToast});
  const journal=mountStudy({
    scene,socket,toast:showToast,reload:fetchState,claim:claimWelcomeCoffee,closeMenus,
    restore(profile){
      if(isHostMode)return;
      currentProfile={name:profile.name,avatar:profile.avatar};
      window.CAFE_PROFILE=currentProfile;
      chatHeaderLabel.textContent='Cafe Chat ('+profile.name+')';
      if(!avatarModal.classList.contains('hidden'))setAvatarModalOpen(true);
      if(scene.localPlayer)scene.applyLocalProfile(currentProfile);
      if(socketConnected && hasJoined)socket.emit('player:update',currentProfile);
    }
  });
  window.CAFE_UI.openStudy=journal.open;
  fetchState();
})();
