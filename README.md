# 2 A.M. — Late-Night 3D Voxel Engineering Study Cafe

A cozy multiplayer **3D voxel / Minecraft-style** study cafe for engineering students, built with **HTML, CSS, JavaScript, Three.js, Node.js, Express, and Socket.IO**.

---

## Project Structure

```text
2am-cafe/
├── package.json
├── README.md
├── server/
│   ├── index.js                # Express static server, REST API & Socket.IO chat
│   ├── store.js                # JSON file persistence for tasks, coffees & tiers
│   └── data/store.json         # Auto-created local storage (gitignored)
└── public/
    ├── index.html              # Three.js, Google Fonts, tasks drawer, chat & toolbar
    ├── style.css               # Pixel-art styling + indigo/lantern HUD
    ├── config.js               # Camera & palette configuration
    ├── avatar-builder.js       # Presets (Gauri, Divya, Yuri, Michael, JJ) + customizer
    ├── voxel-avatar.js         # 3D Minecraft/voxel articulated character meshes
    ├── lofi-audio.js           # Generative Web Audio lo-fi chords + rain
    ├── cafe3d.js               # Pure 3D Three.js cafe world, pond, desks, sofas & lighting
    ├── manifest.webmanifest    # PWA app manifest for desktop/mobile install
    ├── sw.js                   # Service Worker for standalone app support
    ├── main.js                 # HUD drawers, Socket.IO multiplayer & Three.js bootstrap
    └── assets/
        ├── gauri-sheet.png     # Gauri sprite sheet (preview)
        ├── avatar2-sheet.png   # Yuri (blue striped shirt & glasses)
        ├── avatar3-sheet.png   # Divya (floral frock)
        ├── avatar4-sheet.png   # Michael (navy polo & backpack)
        ├── avatar5-sheet.png   # JJ (black tee & grey baggy pants)
        └── cafe-map.json       # Tiled layout parsed into full 3D geometry
```

---

## Local Setup & Run

Use Node 18 or later. Run `npm ci`, then `npm test` for the isolated test suite. The live scene uses Three.js r160 from npm. Phaser scenes under public/scenes are legacy files. See [P0 operations](docs/p0-operations.md) for browser ownership, guest mode, and recovery.


> **Important:** Always open the app through `http://localhost:3000` (not by double-clicking `public/index.html` as `file://`), because Three.js loads the Tiled JSON map and API endpoints over HTTP.

1. **Install dependencies** (first time only):
   ```bash
   npm ci
   ```

2. **Start the server**:
   ```bash
   npm start
   ```
   *(Optional auto-reload during development: `npm run dev`)*

3. **Open in browser**:
   Visit [http://localhost:3000](http://localhost:3000)

---

## 2.0 controls and atmosphere

- **Avatar**, **Tasks** and **Chat** are in the bottom dock. **Stand** appears when seated. Open **Menu** for the desk shop, notes, rankings, group table, overview, bounds, lighting, rain, music and accessibility settings.
- On touch screens, tap a walkable spot or seat, drag one finger to orbit and pinch to zoom. On desktop, right-drag to orbit, scroll to zoom and use WASD or arrows to walk. **Follow me** restores the zoom and pitch from before Overview.
- **Reduce motion** starts from the system preference. It stops animated rain, koi motion and firefly drift, and makes the camera and pose changes immediate. The browser remembers explicit motion and rain preferences. **Rain** controls visual weather separately from the optional lo-fi track.
- **Café lo-fi + rain** uses generated Web Audio. Spotify remains optional. **Mute audio** stops music and silences café effects. Choose a track again after unmuting.
- The new skyline, lights and rain are procedural. Pixelify Sans and Three.js are served locally via npm. No original avatar art or Tiled map data changed.

## Existing café features

### Phase 1 & 2 — Interactive Pixel Cafe World & Chat
- **Walk**: `WASD` / `Arrow Keys`, or **Left-click** anywhere on the walkable floor/dock.
- **Inspect Pond & Walkable Space**:
  - Hover any tile to see its zone & `[x, y]` grid coordinates.
  - Click **Overview** or scroll the **Mouse Wheel** to zoom out over the whole cafe and koi pond.
  - Click **Show Bounds** to highlight every blocked pond/desk/wall tile vs. walkable space.
  - **Right-drag** (or `Space` + Left-drag) to orbit the camera.
- **Interact**: Click any **Study Desk** (or press `E` near its stool) to sit and study, click the **Koi Pond** for water ripples, click the **Dock Cat** (`meow~ ♪`), or click a **Lantern** to flare its glow.
- **Live Chat**: Type in **Cafe Chat** and press `Enter` to send messages and show overhead pixel speech bubbles.

### Phase 3 — Study Tasks, Coffee Badges & Membership Tiers
- **Engineering Study Tasks**: Log tasks under `DSA`, `DBMS`, `OS`, `Networks`, or `Projects`, filter by topic, and mark them **Done (+1 ☕)** (persisted in `server/data/store.json`).
- **Gauri's Welcome Coffee**: Click the **Cafe Counter** (or **Claim 1st Coffee (+1 ☕)**) to receive your first coffee badge from Gauri.
- **Membership Tiers**:
  - `🌙 Night Owl` (`0+ ☕`)
  - `☕ Espresso Coder` (`3+ ☕`)
  - `🍵 Matcha Architect` (`6+ ☕`)
  - `🏮 Lantern Scholar` (`10+ ☕`)
  - `👑 2 A.M. Legend` (`15+ ☕`)

### Phase 4 — Personal Desk Ownership & Decoration Shop
- **Claim Your Personal Desk**: Pick any of the 10 cafe desks in **Desk & Shop**, highlight it with a `★ My Desk` badge, and click **Sit** to walk straight there.
- **Spend Coffee Badges on Decor**: Buy pixel-art items (`Steaming Matcha`, `Mini Pine Bonsai`, `Paper Desk Lantern`, `CS Books & Notes`, `Mini Koi Bowl`, `Lucky Neko`) using spendable coffee balance without losing your Membership Tier rank.
- **3 Desk Slots**: Place or remove up to 3 unlocked decorations directly onto your desk in the cafe world.

### Phase 5 — Multiplayer Avatars & Custom Avatar Creator
- **Custom Student Avatar Creator**: On join (or anytime via **Avatar** in the toolbar), customize hairstyle, hair color, skin tone, jacket/top, pants, and accessories (or roll **Randomize**) to generate a unique 4-direction animated pixel avatar.
- **Gauri NPC Greeter**: When you join as a custom friend, Gauri stands behind the counter as the cafe owner NPC (click her to greet & claim your 1st coffee badge).
- **Real-Time Socket.IO Sync**: Open multiple browser tabs to `http://localhost:3000` to see friends walk around, sit at desks, and chat with overhead speech bubbles above their own avatars.

### Phase 6 — Joke Kick + Boom Sound & Installable PWA App
- **Joke Kick (`K` or Click)**: Walk near a friend and press `K` (or click their avatar / **Kick (K) 💥**) to launch a playful kick with a Web Audio **BOOM!** sound, comic shockwave rings, screen shake, safe knockback, and chat log announcement.
- **Installable App (PWA)**: Added `manifest.webmanifest`, pixel-art app icons (`icon-192.png`, `icon-512.png`), and `sw.js` Service Worker. Click **Install App** in the toolbar (or your browser's install icon in the address bar) to install **2 A.M.** as a standalone desktop or mobile app.

### Phase 7 — Desk Note Sharing, Seated Study Poses & Expanded Cafe
- **Seated Study & Lounge Animations**: Avatars now actually sit down when studying at any of the **10 study desks** (subtle typing animation facing the monitor) or relaxing on any of the **3 plush waiting & bookshelf sofas** (lounging pose).
- **Realistic Cafe Floor, Bookshelf Lounge & Sharp Fonts**: Multi-tone oak planks with wood grain, detailed desks (monitors, code lines, brass lamps, mugs, notebooks), plush sofas with a bookshelf reading corner, and razor-sharp `960×540` HUD & speech bubble text.
- **Desk Note Sharing**: Click **Notes** in the toolbar (or click any desk) to pin and filter shared engineering study notes (`DSA`, `DBMS`, `OS`, `Networks`, `Projects`) synced live across friends via Socket.IO, with `📝` sticky-note badges shown on desks in the cafe.

### Phase 8 — Engineering Leaderboards
- **4 Live Leaderboard Tabs** (**Ranks 🏆** in the toolbar, updated live over Socket.IO):
  - **Students**: Ranked by total earned `☕` coffee badges, tasks completed, and membership tier.
  - **Topics**: Ranks `DSA`, `DBMS`, `OS`, `Networks`, and `Projects` by completed tasks + shared notes.
  - **Mentors / YouTube**: Community-ranked teachers & YouTube channels (with `▲` upvotes and a quick recommendation form).
  - **Projects**: Engineering student project showcase with tech stack, author, `★` upvotes, and an add-project form.

### Phase 9 — 2 A.M. Lighting, Lo-Fi Music, Friend Customizer & Deployment
- **2 A.M. Lantern Mode (`2 A.M. 🌙` / `Day ☀️`)**: Deep indigo night tint with warm flickering lantern pools, glowing study desk lamps, and drifting golden fireflies over the koi pond.
- **Lo-Fi Study Music (`Music ♪`)**: Built-in Web Audio generative Rhodes 7th chords + gentle late-night rain ambience.
- **Customize Every Friend's Avatar**: Open **Avatar** and switch **Customize Who?** to style your own avatar, add persistent **Friend Buddies** seated at any desk or sofa (click a buddy in the cafe anytime to restyle them), or restyle online friends live.
- **Hosting templates**: Includes `render.yaml`, `railway.json`, `0.0.0.0` binding, and `/health` check.

---

## Production prerequisites

Read [the storage and access runbook](docs/p0-operations.md) before using either deployment template. A new production instance without an initialized durable store returns HTTP 503. The host feature requires a private HOST_KEY. Neither hosting template provisions durable storage.

## Deploy to Render or Railway

### Render
1. Push this repo to GitHub.
2. On [render.com](https://render.com), click **New + → Blueprint** (or **Web Service**) and connect your repo (`render.yaml` is pre-configured).
3. Render runs `npm install` and `npm start` automatically and serves your live multiplayer cafe over HTTPS (including PWA installability on phones & laptops!).

### Railway
1. Push this repo to GitHub.
2. On [railway.app](https://railway.app), click **New Project → Deploy from GitHub repo** (`railway.json` is pre-configured).
3. Generate a public domain in Settings → Networking and share the link with your friends!

---

## How to Customize Animations, Sprites & Map

1. **Animation Speeds & Walk Speed** → `public/config.js` (`PLAYER_SPEED`, `SPRITE.ANIM_FPS`, `AMBIENT_ANIMS`).
2. **Custom Character Sprite Sheet** → Replace `public/assets/gauri-sheet.png` (and update `SPRITE.FRAME_WIDTH` / `FRAME_HEIGHT` in `public/config.js` if resized).
3. **Cafe Layout, Pond Size & Desks** → Open `public/assets/cafe-map.json` in **[Tiled Map Editor](https://www.mapeditor.org/)**, edit, save, and refresh.

---

## Roadmap

- [x] **Phase 1**: Express + Socket.IO server, Phaser 3 setup, Gauri 4-direction sprite & camera
- [x] **Phase 2**: Tiled cafe map with koi pond, lotus flowers, study desks, dock cat, collisions, mouse pan/zoom/inspect, click-to-walk, sitting, and chat box with speech bubbles
- [x] **Phase 3**: Engineering study task tracker, coffee badges, membership tiers, and JSON persistence
- [x] **Phase 4**: Personal desk ownership & decoration shop (3 desk slots + 6 pixel-art items)
- [x] **Phase 5**: Multiplayer avatars + custom avatar creator via Socket.IO
- [x] **Phase 6**: Joke kick feature with boom sound + installable PWA app
- [x] **Phase 7**: Desk note sharing + seated desk/sofa animations + expanded 10-desk cafe
- [x] **Phase 8**: Leaderboards (students, topics, mentors/YouTube channels, projects)
- [x] **Phase 9**: 2 A.M. lighting polish, lo-fi music, friend avatar customizer, Render/Railway deployment

### Vercel solo site

Import the repository root with the Other preset and leave the build and output overrides off. The included `vercel.json` builds with `node scripts/build-static.js` and publishes `dist`. Serving `public` alone omits the Express-provided Three.js and font files. Test locally with `npm ci && node scripts/build-static.js && python3 -m http.server 3000 -d dist` and open localhost.

The solo build uses browser storage on the current origin. Clearing site data removes that progress. It has no shared server, host tools, live tables, chat, rooftop or mail. For multiplayer serve the original Node application with durable storage as described above. Saves are separate between the two modes.

The static build links to https://twoam-cafe.onrender.com by default. To change the destination, set the Vercel build variable `CAFE_MULTIPLAYER_URL` to the public HTTPS origin of the Node service and rebuild. Use the homepage URL only. Tools → Join live café opens that server directly so sockets and cookies stay on the same origin. Once connected, Tools → Invite friends shares the server homepage without query parameters. Solo saves stay on the original device and origin.
