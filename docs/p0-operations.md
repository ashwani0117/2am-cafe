# Café access and save recovery

## Local verification

Run `npm ci` and `npm test` at the repository root. The tests create disposable data directories and loopback listeners. Simulated storage errors intentionally log an unavailable message. Use `npm start` for normal development. Local saves default to ignored server/data/store.json. Never point a test or second writer at a live directory.

## Guest and host behavior

- Visitors can enter without credentials. The site issues a random HTTP-only, SameSite Strict cookie for one year. A digest associates newly created tasks, notes, buddy edits and votes with this browser. Clearing the cookie loses edit access. This is browser ownership, not an account or proof of a unique person.
- Everyone can still see shared records. The creator and host can edit their records. Only the host can change legacy records without owners, including seeded buddies. Live players can edit themselves. Hosts can also customize live guests. Names are display labels. Coffee, welcome reward, desk, inventory and tiers remain shared pending migration. Guest voting is limited per browser.
- Set a new unique HOST_KEY using private environment settings only. The prior tracked key must be retired before deployment, including on other instances using it. Restart only after backing up live data. The Render template now prompts for the value. With no key, the server disables host login. Ctrl+Shift+H opens login. Sessions expire after eight hours or on sign-out or restart. A tab stores its bearer in sessionStorage. Five login requests per IP are allowed per minute.
- Only typing presence is transmitted before submit by updated clients. Old clients should refresh. The server drops draft text. Host activity still includes submitted chat. Reconnecting rejoins at the server spawn and refreshes shared state.

## Release gates

1. Keep a single writer. Verify a persistent volume survives a full instance replacement. Set CAFE_DATA_DIR to a private writable directory on that volume, outside public/. Without verified durable storage, hold release. The default Render free configuration alone is insufficient.
2. Before changing a live instance, pause writes and copy store.json plus any store.json.bak to protected independent storage. Record checksums and retain the old version. Validate a copy on an isolated instance and compare tasks, notes, buddies, balances, owned desk and ranks. Do not initialize over missing history.
3. For a genuinely new production café only, set CAFE_INIT=1 for first initialization. Check /health and /api/state, remove CAFE_INIT and verify restart. A missing, malformed or unreadable production store fails closed. A backup beside a missing primary also prevents initialization.
4. Writes use same-directory temporary files, fsync and rename. The backup contains one previous version. It shares the same volume and cannot protect against volume loss. If a write reports failure, read back the current revision before retrying.
5. For recovery, retain both originals. Validate the backup in a separate directory as store.json with initialization disabled. Compare revisions and reconcile missing changes before any approved cutover. Never overwrite the only copy. A rollback must retain ownership checks, the private key configuration and the new metadata.
6. Verify two guests, host access, chat, task completion, disconnect and PWA update after staging. Keep automatic deployments off for development branches. No remote deployment or production restore is part of this local change.
