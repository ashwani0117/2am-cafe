# 2 A.M. study preview

This development build starts P2 through P4. The original roadmap in [the engineering review](2am-2-review.md) remains the release checklist.

## Try it locally

Run `npm ci` and start a disposable development café with `CAFE_DATA_DIR="$(mktemp -d)" npm start`. Keep the same directory to test restarts. Use independent browser profiles to simulate different students. Tabs in one profile share a visitor cookie.

* Open **Study** and save the current character. The server saves a personal desk, wallet, and journal for this visitor. Legacy café balances, inventory, and rankings remain separate. Losing the cookie loses access. There is no account recovery or cross-device sign-in. Tasks, notes, rankings and table names are visible to other guests.
* **Focus** defaults to 25 minutes. Completing a cycle earns one coffee and starts a five-minute break. Create a table and have up to three other guests join before the leader starts. Leaving transfers leadership in join order. The last disconnected tab has a 60-second return window on a running server. Empty tables close. Unstarted tables expire in ten minutes and shared pauses expire in thirty.
* Click a bookshelf for nine topics and related public notes. Click Gauri for contextual dialogue. The counter still serves welcome coffee.
* **Journal** tracks four milestones. **Room** offers three palettes and displays equipped desk items. **Letters** requires a recipient who opted in and shared their address. Letters can carry one spendable coffee. Sending preserves lifetime earnings. Blocking removes that sender's letters. The inbox holds 50 letters.
* **Rooftop** seats eight connected players. Chat is scoped to that roof. Each 15-second quiz accepts one answer per eligible socket. Late arrivals watch. Quiz results carry no coffee reward. Room and rooftop are seated views. The café presence stays connected.
* **Tools → Live sky** opts into a 30-minute café day with weather changing on five-minute boundaries. Manual controls stop the cycle. Reduced motion suppresses visible rain.

## Implementation and verification

`server/study.js` owns timer transitions, private views and mail rules. `server/store.js` reads and writes one JSON snapshot per transaction on a single server. Expired timers settle on the next study request or seat cleanup, including after restart. Completing a timer advances its persisted phase before another request can award it. Gift requests use a sender sequence number. This is a casual timer with no attendance verification. Mail is stored in the server file and backups, with no end-to-end encryption.

`server/roof.js` owns ephemeral rounds. `public/study.js` refreshes private snapshots on reconnect and invalidation, and estimates server time from HTTP round trips. `public/spaces.js` reuses the renderer and releases owned objects on exit. The main scene batches shelf boxes while retaining library hits. The service worker shell is v15.

Run `npm test` for simulated deadlines, replays, table limits, HTTP wallet isolation, four live socket clients, reconnect and timed quiz coverage alongside the café regression suite. Run `npm audit --omit=dev` for runtime dependencies.

For a quick rendering check, use Chromium at 800 × 540, enter an isolated café, switch to overview, wait for the transition and read `CAFE_SCENE.renderer.info.render.calls`. A headless SwiftShader sample fell from 869 to 582 after batching. At 360 × 800, open Room and return to Journal ten times, recording `CAFE_SCENE.renderer.info.memory` after each return. The sample held at 240 geometries and 13 textures. These are short local measurements. Frame time and full memory usage still need device testing.

## Before release

- Verify clock spread under latency, server restart with occupied tables, multiple tabs, and extended disconnects. Review visitor recovery, abuse controls, profile retention, and moderation before public gifting. Add independent feature switches and review Gauri's copy with the creator.
- Run the 12-person desktop and mobile benchmarks, 30-minute server soak, and PWA upgrade and offline checks from the review. Test a complete focus cycle with optional features off.
- Verify a persistent single-writer volume, credential rotation, and a restore and rollback rehearsal on copies. Older builds cannot manage active timers. Keep a pre-release snapshot and reconcile later progress before rollback. No production migration or Render change is included.
