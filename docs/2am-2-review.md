# 2 A.M. 2.0 · Your Second Home on the Internet

Design and engineering review of main at `7b9b37e9` · local branch `dev/2am-2-review` · proposed work awaits approval

**Recommendation** — Keep the existing café and renderer. First protect the people and progress already here. Then make the walk from Gauri’s counter to a study desk effortless. A shared focus session at that desk should be the first major new game loop.

**Immediate owner action** — Treat the checked-in host passcode as compromised. If used on Render, replace it through private environment settings and invalidate existing sessions with an approved restart after safeguarding data. Check other deployments for reuse. Removing a value from a future commit cannot revoke it. Live settings, history of use and production data were not inspected.

## 1. How the application works

Reviewed the 34 tracked files, including asset metadata, Tiled data, lockfile, deployment manifests and legacy scenes. Paths and line numbers below refer to this revision. No implementation or production access was involved.

| Layer | Current behavior and boundaries |
|---|---|
| Runtime | Node ≥18, CommonJS. npm start runs server/index.js, dev uses Node watch. Express 4.22.3 and Socket.IO 4.8.4 are the two locked direct dependencies. One HTTP server, one process, one shared café. Express serves public/, JSON APIs and /health. Socket.IO serves its browser client. No bundler, build, automated test command or tracked CI workflow. |
| Browser boot | public/index.html:386–397 loads global Three.js r160 from jsDelivr, Socket.IO, config, avatar builder, voxel rig, audio, scene and main in order. Google Fonts and optional Spotify embed are external. main.js binds DOM, profile, network and panels, mounts Cafe3D and fetches state independently. CAFE_UI and CAFE_NET bridge the scene. CAFE_STATE and pendingSnapshot bridge load order. |
| World | assets/cafe-map.json has 52 × 38 tiles of 16 px. Ground, PondDecor, Furniture and Collisions have 1,976 entries each. Objects has 26 entries including ten desks, three sofas, spawn, pond, counter, cat and nine lanterns. cafe3d.js:194–395 converts pixels to world units, groups floor tiles by material for instancing and builds textured geometry. The screen, group table and koi paths also depend on procedural coordinates. Moving map objects alone cannot relocate everything. |
| Graphics | WebGLRenderer with antialiasing, DPR capped at 2, perspective 48°, exponential fog, ambient, hemisphere, directional and local point lights, 2048² soft directional shadows. Each animation frame updates fish, lamps, effects, players, camera and projected HTML labels. The big screen uses a canvas texture. No postprocessing chain is required for the present look. |
| Controls | Raycast targets drive actions and ground clicks. Camera yaw rotates WASD/arrows. Orbit uses secondary/middle drag or Space + drag. Overview sets distance, pitch and center directly. Follow and remote smoothing use fixed fractions per frame. Movement uses 6.2 units/s, delta capped at 50 ms, checking X then Z against one grid cell. Direct steering stops within 0.25 units. No obstacle routing, body radius or server-side seat arbitration. |
| Characters | avatar-builder.js generates 2D previews, palettes and preset customization. voxel-avatar.js:113–531 resolves colors, creates textured articulated parts and poses limbs for breathing, walking, desk typing and sofa rest. The two renderers need visual parity checks. Local profile, saved buddy, live peer, Gauri NPC and authenticated host are distinct concepts. Selecting Gauri controls NPC visibility and spawn, while server privileges depend on a token. |
| Runtime state | localStorage retains profile and host bearer. Socket ID identifies a connection. Server Maps/Sets hold players and host access. Recent activity holds 35 entries. server/store.js reads and rewrites ignored server/data/store.json synchronously. It normalizes records, computes rankings and returns a broad public snapshot. There is no durable player ID or per-user wallet. |
| Packaging | Landscape standalone manifest with 192/512 icons. sw.js v12 precaches shell, sprites and map, serves same-origin GET network-first with cache fallback, bypasses API, Socket.IO and other origins. Render free blueprint uses npm install, npm start, /health and production mode. Railway uses Nixpacks and restart-on-failure. Server binds all interfaces and honors PORT. Neither manifest establishes durable storage. |

**Phaser is legacy.** BootScene, CafeScene and UIScene under public/scenes extend Phaser.Scene but index loads none of them. main.js:15 provides a compatibility object. AvatarBuilder still exports registerPhaserAvatar. config.js retains sprite settings and old camera/speed values, while the live scene reads the bubble duration. Preserve the original PNGs, previews and scenes. Label the old path in documentation before considering archival. There is no Phaser npm dependency to uninstall.

### State and event flow

- GET /api/state bootstraps the UI. Task creation, completion and deletion, welcome coffee, desk claim, shop purchase and equipment return state to the caller. Completion awards once per task, even on repeat requests. Lifetime coffees drive membership separately from spendable balance. The welcome flag, wallet, desk, three slots and unlocks are café-wide.
- Notes, mentors, projects, votes and saved friends use REST. Notes and friends have dedicated Socket.IO updates. Leaderboards update on selected mutations. Student scores use submitted names. Topic score is twice completed tasks plus notes. Mentors and projects sort by votes. Screen edits use a host-authorized REST route and screen:updated.
- player:join produces a snapshot, peer join and count. player:update changes appearance. player:move sends rounded pixel coordinates roughly every 55 ms while walking plus forced transitions. Peers divide by 16 and interpolate. Leaving removes the player. Chat echoes to all, typing has a separate path, and nearby joke kicks send a displacement direction. No room partitioning or durable chat history.
- Host login issues a random bearer, verify and overview check it, host:auth associates sockets and sends activity and roster snapshots. Client reconnect and scene-ready paths independently initiate joins.

## 2. Technical audit

Severity reflects user impact. Findings are from code inspection unless a measurement is identified. Performance risks need device traces. No active security probing was performed.

| Priority | Evidence and consequence | Recommended change and verification |
|---|---|---|
| Critical | render.yaml and server/index.js:28 contain a reusable host credential. Host sessions have no expiry or logout, and main.js:407 persists bearer access. | Replace literal with private runtime binding. Disable host access when unset. Add bounded login attempts, expiry, revocation and socket invalidation. Test missing, expired and revoked access on HTTP and sockets. |
| Critical | main.js:1889 sends unsent text on input. server/index.js:384 forwards drafts to hosts. The full player object also goes to everyone on update at 345–355 despite join-time redaction. | Send only typing presence with short expiry. Ignore legacy text on receipt. Explicitly select public fields for every event and overview. Keep host activity for submitted messages. Test that a synthetic draft never appears on the wire from new clients or in forwarded payloads. |
| Critical | store.js:253–305 writes defaults after read or parse errors and overwrites the only file directly. Redeploys on ephemeral storage risk losing even valid data. | Preserve unreadable originals and fail writes safely. Distinguish approved initialization from missing production data. Validate schema, write temp file on same volume, sync and rename, retain recoverable backups. Verify durable storage and restore before release. Atomic writes alone cannot survive instance replacement. |
| High | server/index.js:65–209,345–355 accepts shared mutations without ownership checks, including deletion and other players’ appearance edits. Display names determine credit. Repeat votes lack voter identity. | Define shared versus private rights. Restrict live edits to self or authorized host, protect legacy records, introduce stable IDs and unique votes. Test two unrelated guests and a host. Keep shared buddy editing under explicit permissions. |
| High | server/index.js:357–440 trusts client position, seat and movement flags. Kick range uses reported coordinates. No application-level event budgets. Chat can precede join. | Validate joined identity, field sizes, map bounds, speed and seat proximity. Allow legitimate knockback and recovery. Add per-action limits, kick opt-out and cooldown. Reject invalid requests without peer changes. |
| High | main.js:1609–1618 and 1733–1747 differ on host join. Server guest spawn is 196,138 versus local 184,136. Reconnect resets server pose. Shared tasks, desk and wallet have no general broadcast. Task creation also changes topic totals without notifying peers. | One join handler, authoritative spawn acknowledgement, revisioned public changes, scoped private snapshots and resync on reconnect or gaps. Test both load orders, stale responses and idle reconnect. |
| High | cafe3d.js:1570–1582,2080–2145 keeps steering into blocked cells and reports walking despite zero displacement. | Route clicks to reachable approach cells with grid BFS, cancel on manual input, handle blocked goals, send stop on stall. Test all seats from both spawns. |
| Medium | main.js:575–596 rebuilds buddies and décor on general state refresh. cafe3d.js:1234–1425 and 2072 remove meshes without corresponding GPU disposal. New face textures and hit meshes can accumulate. | Diff by ID and appearance. Dispose owned geometry, materials and textures on replacement. Reference-count shared resources. Compare renderer.info.memory after repeated cycles. |
| Medium | Many individual furniture and avatar parts, point lights, shadows, per-frame DOM projection and full roster broadcasts grow with scene size. Sync JSON I/O, repeated sorting and per-topic scans grow with history. | Profile before changing rendering. Batch repeated opaque props, cap active lights, cull labels, adapt DPR and shadows. Cache aggregates by revision and paginate history. Measure GPU calls separately from frame time and event-loop latency. |
| Medium | style.css:170 subtracts 360px from HUD width. No media queries or safe-area rules. Pointer-down acts before gesture resolution. Overview jumps and fixed lerps vary by refresh rate. | Add compact controls, gesture thresholds, keyboard-safe drawers, reduced motion and time-based damping. Test portrait, landscape and 30/60/120 Hz. |
| Medium | sw.js deletes all other origin caches, caches arbitrary successful local GETs including health, and immediately activates. Offline cold boot lacks Three.js and Socket.IO. Map failure logs then animates. | Scope keys by app, allowlist static assets, bypass health, coordinate updates and give a retry screen. Pin and verify local Three.js distribution with license if approved. Keep live writes disabled offline. |
| Medium | main.js and cafe3d.js exceed 2,000 lines each. README mixes six and ten desks, Phaser and 3D instructions, and promises generative music while the selector drives Spotify. | Document the current path, isolate modules incrementally, share schemas and retain compatibility adapters. Test each existing selection before exposing local tracks. |

### Evidence and limits

- Local Node 24.22.3 and npm 11.19.1. Locked installation succeeded with a writable temporary npm cache. npm ls confirmed direct versions. All tracked JS passed node --check. Earlier local onboarding checks on this same commit verified homepage title, health, tasks array and Socket.IO handshake. These checks do not cover gameplay.
- A four-neighbor flood fill from tile (11,8) reached 1,437 of 1,439 open cells and all 13 seat coordinates. A separate 30-second, fixed 60 Hz simulation per seat reproduced the scene’s normalized direct steering and axis checks from (11.5,8.5). Window #2 and #3, Center #4 and #5, Pondside #9 and Lantern #10 stalled. This is a model of movement without browser input or rendering.
- No live Render checks, real-device tests, dependency advisory scan, production backup validation, load test, heap trace or measured draw-call count. No claims about observed production incidents. The targets below are proposed gates.

## 3. Existing feature inventory

| Preserve | Current scope |
|---|---|
| Café and exploration | Follow, orbit, zoom, overview, collision bounds, hover feedback, day/night toggle, desk and sofa seating, lanterns, pond ripples, four swimming koi, dock cat, Gauri’s counter and big screen. |
| Identity and company | Gauri, Divya, Yuri, Michael, JJ, custom colors, hair, outfit and accessories, local preview, persistent seated buddies, live players, speech bubbles, count, chat, playful knockback and host controls. |
| Study | Nine engineering topics, tasks, completion and deletion, desk notes, topic links, student/topic/mentor/project ranks, submissions and votes. Shared content is visible to other visitors. |
| Rewards | Welcome and task coffee, Night Owl through 2 A.M. Legend at 0/3/6/10/15 lifetime coffees, desk claim, décor purchases and three display slots. Spending leaves lifetime progress intact. |
| Group table | cafe3d.js:651 moves up to four saved buddies locally and displays 4/4 unconditionally. It does not reserve seats for connected students or run a synchronized timer. Preserve buddy gatherings separately from live attendance. |
| Sound and installation | Coffee chime, boom, optional BTS Spotify player, install prompt and standalone icons. lofi-audio.js defines generated chords and rain. The current selector calls stop but does not start these tracks. No animated weather system in the live scene. |

## 4. Creative direction · The last light on campus

**Arrival.** Start at eye level above the counter rail with Gauri in silhouette against amber light. Ease into the existing playable camera within 800 ms, cancel on input, skip for returning visitors or reduced motion. Keep names, original artwork, presets, café geography and the creator’s screen messages intact. Reserve the verified crown for authenticated presence.

**The walk.** Use the existing indigo palette (#0e0c1d, #17142e), oak (#54372b) and lantern gold (#f4a261). Keep faces readable by cool fill. Add warm pools through vertex colors or baked gradients, with a small budget of real lights. Give the shelves book spines, the counter a worn edge and desks folded circuit sketches. Keep silhouettes clear from overview. Keep the koi visible beneath sparse rain rings. Rain falls outside the roof footprint.

**The ritual.** A desk lamp brightens on approach. Sitting blends into typing over 200 ms. A small timer sits beside the mug. At break, steam curls and one quiet chime plays. No full-screen reward interruption. A returning student finds the same desk arrangement. A buddy’s empty chair never counts as a live participant.

**Social space.** Keep the pond and sofas as places for conversation. A desk light communicates voluntary focus status without revealing a task title. Offer quiet mode, suppress joke kicks during focus by consent, and let players hide chat. Use one gesture-unlocked Web Audio mixer, positional water and counter sounds, subdued rain and independent effects/music controls. Preserve Spotify as an optional embed with separate controls.

**HUD and motion.** Keep the world dominant. Show only presence, coffee and current action by default. Put study tools in a notebook drawer, with one reachable action on touch. Use cream text, shape plus color, 4.5:1 text contrast and 44px touch targets. Ease camera target, distance and pitch using elapsed time. Keep a static reduced-motion option. Review counter, desk, pond and overview frames side by side at day and night before accepting changes.

## 5. Prioritized roadmap

All paths below are proposed relative to public/ (P) and server/ (S). S/M/L indicate localized, cross-module and persistent multi-system work. Sequence within each phase follows the table.

| Phase and feature | User benefit | Size, prerequisites and implementation | Acceptance test |
|---|---|---|---|
| P1 · Mobile controls | Reach seats and rotate without a mouse | M · routed movement first. P/input.js, cafe3d.js, style.css, index.html separate tap, drag and pinch with pointer capture. | At 360×800 and 800×360, orbit and pinch never activate desks. Sit, stand, chat and dismiss keyboard without obstruction. |
| P2 · Persistent profiles | Return to the same character and progress | L · durable store and access policy. S/identity.js, store.js, P/profile.js, main.js bind anonymous stable IDs to secure sessions. Offer explicit local import. | Two identical names remain distinct. Reload and restart retain the correct avatar. Clearing storage never grants another person’s record. |
| P2 · Pomodoro | Study without leaving the scene | M · identity and desk interactions. S/focus.js, P/focus.js, cafe3d.js persist phase, start, deadline and revision. Default 25/5, optional short sessions. | Fake-clock tests cover pause, resume, cancel, backgrounding and reload. One completion per cycle. |
| P2 · Live study table | Share a real start and break | L · focus and presence. S/rooms.js, focus.js, P/network.js, cafe3d.js use Socket.IO rooms, membership snapshots and server deadlines. | Four clients agree within 1 s after reconnect. Fifth seat cannot double-book. Leaving frees a seat after grace. Buddies remain separate. |
| P2 · Coffee economy | Fair personal progression | L · identity and transactions. S/ledger.js, store.js, P/main.js separate earned and available amounts with unique award IDs. Preserve legacy café totals. | Concurrent retries award once. Purchases cannot overdraw. Spending preserves tier. Existing unlocks survive migration. |
| P2 · Knowledge library | Find help by subject while studying | M · existing topic catalog. S/catalog.js, P/library.js, cafe3d.js, index.html open curated resources and filtered notes from shelves. | All nine topics resolve. External links are approved HTTPS destinations. A dead link leaves notes accessible. |
| P3 · NPC dialogue | Give Gauri a welcoming voice | S · creator-approved copy. P/dialogue.js, cafe3d.js, S/store.js choose lines by welcome and study state. | First and return visits differ. Skip works. Replaying cannot duplicate coffee. |
| P3 · Weather and time | Make long sessions feel alive | M · P1 light budget. P/weather.js, lofi-audio.js, cafe3d.js derive cycles from server time and a shared seed with local override. | Two clients agree on phase. Manual night mode persists. Low tier disables particles and mute silences rain. |
| P3 · Achievements and quests | Recognize consistent effort | M · verified completion events. S/quests.js, ledger.js, P/journal.js evaluate milestone rules once. | Replayed events never duplicate badges. A missed day never removes earned items. |
| P3 · Personal rooms | Express identity in a quiet space | L · profiles, inventory and room authorization. S/rooms.js, P/room.js, cafe3d.js store bounded furniture slots and visitor permissions. | Layout survives restart. Visitors cannot edit. Returning restores café presence and removes room geometry. |
| P3 · Letters and gifts | Encourage a study partner privately | L · identity, blocking and ledger. S/mail.js, ledger.js, P/mail.js use opt-in inboxes, quotas and transactional transfers. | Only recipient reads. Blocked delivery fails. Retried gift credits once and debits once. |
| P3 · Rooftop | Separate conversation from focus | L · rooms and scene teardown. P/rooftop.js, cafe3d.js, S/rooms.js mount a lazy zone with a return anchor. | Zone chat stays scoped. Ten round trips leave one avatar, one input handler and one active scene. |
| P3 · Mini-games | Give groups short restorative breaks | L · room lifecycle. S/games/quiz.js, P/quiz.js run optional timed engineering trivia with server scoring. | One answer per round. Late joiners spectate. A disconnect cannot stall the round or disturb ongoing focus. |

### Phase gates

| Milestone | Exit criteria and regression suite |
|---|---|
| P0 · Stability and security | Close critical findings and high-risk authorization gaps before public rollout. Test two guests plus host, denied writes, session expiry, draft privacy, corrupt file preservation, interrupted write recovery, join ordering and revision recovery. All 13 seat routes pass from each spawn at 30/60/120 Hz. |
| P1 · Visual quality | Approve eight day/night reference frames. Verify all five presets and custom avatar in four poses. Check keyboard and touch flows, reduced motion and mute. No more than 10% p95 frame-time regression against P0 on the same devices. |
| P2 · Study and social | Run four-client sessions with delayed events, late join, reconnect and restart. Clock spread ≤1 s after resync. Replay 100 reward attempts for one completion and observe one credit. Verify historical totals and task isolation. |
| P3 · Immersion and progression | Ship each optional feature behind its own switch. Pass every applicable table test, cross-room privacy tests and a full focus cycle with all optional features switched off. |
| P4 · Optimization and release | Benchmark 10 minutes after warmup with 12 participants. Target p95 frame time ≤20 ms on reference desktop and ≤33 ms on reference mobile low tier. Reduce overview draw calls by 30% from baseline. Repeated swaps reach a stable GPU resource count. Pass 30-minute server soak, PWA upgrade, backup restore and rollback rehearsal. |

## 6. Proposed file-level architecture

Keep plain JavaScript, Express and Socket.IO. Extract only when a change needs a boundary. Keep existing script order through small adapters and avoid adding a build chain in the first sprint.

- **Server** — server/index.js remains composition and listen logic. Move host policy to auth.js, public serializers and event validation to protocol.js, connection handlers to presence.js. Keep store.js exports stable while storage.js owns file safety. Later identity, ledger, rooms and focus own their respective rules. HTTP and Socket.IO call the same permission checks.
- **Browser** — public/main.js keeps initialization and existing panel bindings. network.js owns join and resync, state.js applies revisions, input.js owns gestures. cafe3d.js coordinates world rendering. Extract navigation.js, camera.js, resources.js and weather.js incrementally. Keep voxel-avatar.js, avatar-builder.js and lofi-audio.js as specialized modules. Preserve CAFE_* callers during transition.
- **Contracts** — Keep existing routes and pixel coordinates. Add optional revision and serverTime fields. On gaps refetch authoritative state. Use connection IDs for presence only. Never broadcast a private snapshot as a public update. Support legacy clients with redacted payloads and an upgrade notice when a write now requires identity.
- **Data** — Keep one writer until durable transactional storage is approved. Preserve the shared café as a legacy space. Snapshot and checksum a copy, migrate into a separate version, compare task IDs, notes, totals, tiers and décor, and rerun without duplication. Never assign old records by display name. Require a verified claim or retain shared ownership. Evaluate an existing approved database or SQLite on a verified persistent volume. Neither is assumed available on the free deployment. No paid service selected.
- **Tests** — tests/store.test.js, auth.test.js, protocol.test.js, navigation.test.js, focus.test.js and tests/browser/ use synthetic fixtures, temporary storage and disposable local ports. Keep original assets read-only.

## 7. Testing and deployment strategy

1. Record commit, browser, GPU, viewport, DPR and quality setting. Capture identical counter, pond, seated and overhead scenes. Record renderer.info.render.calls, triangles, geometry and texture counts, p50/p95 frame times, heap trend, event-loop delay and HTTP latency. Separate cold launch from warmed measurements.
2. Run npm ci, syntax checks and proposed node:test suites on a supported pinned Node version. Use disposable fixtures for recovery and concurrency checks. Exercise normal flows with separate guest and host browser contexts. Check WebKit and Chromium, real touch devices, slow map loading, reconnect and denied audio autoplay.
3. Test service-worker first install, v12 upgrade with an open tab, loss of CDN, offline reload and recovery. Verify stale health never reports online, unrelated caches survive, and no offline action falsely confirms a saved purchase.
4. Preserve start commands, PORT, health route and Railway fallback. The justified Render exception is removing the embedded passcode and requiring private configuration. Consider npm ci only after clean staging verification. Check branch auto-deploy settings before any approved remote operation. Keep one instance until shared storage and cross-instance presence are supported.
5. Before release, verify backup restoration on isolated storage, record the previous safe artifact and schema, and test a compatible rollback. On errors disable the new feature, pause writes if integrity is uncertain, preserve both versions and reconcile new records before switching. Never roll back to an exposed credential or overwrite live progress. Require explicit approval for push, merge and deployment separately.

## 8. Recommended first sprint · Protect the café

Suggested five engineering days, subject to hosting and legacy ownership decisions. Keep the visual redesign and new reward rules out of this sprint.

1. **Day 1** — Add disposable server and storage fixtures. Characterize current tasks, repeated completion, tiers, décor, notes, buddies, host screen and join behavior. Capture rendering baselines.
2. **Day 2** — Remove the embedded host fallback and deployment literal, add private configuration, bounded login attempts, expiry and revocation. Preserve normal guest entry if host access is disabled.
3. **Day 3** — Replace draft transport with presence only. Add public serializers, self/host edit checks, rate budgets and regression tests for legacy payloads. Keep authorized friend customization.
4. **Day 4** — Separate initialization and recovery. Add validated atomic saves and isolated restore tests. Document the actual persistence requirement and legacy ownership policy before any migration.
5. **Day 5** — Unify join paths and test load ordering, idle reconnect and public state refresh. Review residual P0 work with evidence. Schedule seat routing, durable storage cutover and remaining ownership rules before the P0 release gate.

**Sprint acceptance** — All new fixture tests pass, guest entry and verified host controls still work, no draft content reaches other users, unreadable fixture bytes remain unchanged, and the restore drill reproduces saved progress. A green sprint does not authorize release. Durable hosting, creator review of shared ownership and approval for implementation remain separate decisions.
