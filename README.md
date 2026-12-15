# games

All of B's browser games, served at **https://games.bnjcs.xyz**. Each game lives in its own folder.

| Folder | URL | What it is |
| --- | --- | --- |
| `concrete-kings/` | `/concretekings/` | Street-noir deckbuilder (React + Vite project) |
| `south-cannon-kings/` | `/southcannonkings/` | Turn-based squad tactics on a grid (React + Vite project) |
| `paperboy-3d/` | `/paperboy-3d/` | 3D kart-style bike race through the suburbs, deliver papers for boost (Three.js + Vite project) |
| `lantern-guard/` | `/lantern-guard/` | Squad action with swords, bows and magic (`index.html` + `game.js`, no build) |
| `snake/` | `/snake/` | Snake, one HTML file |
| `memory/` | `/memory/` | Memory card matching, one HTML file |
| `dominoes/` | `/dominoes/` | Dominoes vs the computer, one HTML file |
| `whos-the-rat/` | `/whos-the-rat/` | Online social-deduction party game, 4 to 8 players (needs `worker/`) |
| `street-racer/` | `/street-racer/` | Top-down car racing: 3 laps vs 3 computer cars, or time trial. One HTML file |
| `rooftop-rumble/` | `/rooftop-rumble/` | Cartoon 1-on-1 fighting, vs computer or 2 players on one device. One HTML file |
| `spark-squad/` | `/spark-squad/` | Top-down squad shooter: missions, waves, armory upgrades, boss (one `index.html`, save key `ss.save.v1`) |

Files at the root:
- `index.html`: the games menu (big featured card for Concrete Kings, a "Quick games" section for the small ones)
- `404.html`, `_headers` (security headers, noindex, long cache for Concrete Kings assets), `robots.txt`
- `scripts/build.mjs`: builds everything into `dist/`
- `wrangler.jsonc`: Cloudflare settings (Worker `games`)
- `worker/`: the only server code. `/api/*` runs it; everything else is static files. `worker/room.js` is the online room for Who's the Rat? (one Durable Object per room code, SQLite-backed so it runs on the Workers Free plan)
- `online/`: the shared online room page for Connect Four, Checkers, Tic-Tac-Toe, Chess and Sea Battle (`/online/?g=c4|checkers|ttt|chess|sea`). It has no menu card; each solo game links to it with its Online button. `worker/table.js` is its room server.

## Add a new game

**Simple game (plain HTML/JS):**
1. Make a folder, for example `chess/`, with an `index.html` in it. It will be served at `/chess/`.
2. Use `href="/"` for its back button and `/concretekings/favicon.svg` for the icon (or add your own file in the folder).
3. Copy one of the small cards in `index.html` (search for `class="game mini"`), point it to `/chess/` and change the text and picture.

**Bigger game with a build step (React, Vite, ...):**
1. Put the whole project in its own folder with its own `package.json`.
2. Make it build into `<folder>/dist/<url-name>/` (in Vite: `base: '/<url-name>/'` and `build.outDir: 'dist/<url-name>'`).
   `scripts/build.mjs` runs `npm ci` and `npm run build` in any folder that has a `package.json`, then copies its `dist/` onto the site.
3. Add a menu card as above.

## Tools (not on the menu)
- `tools/` is served at `/tools/` (a small list page). Not linked from the games menu; noindex like the rest of the site.
- `tools/sprite-cutter/index.html`: **Sprite Cutter**. Drop an AI art sheet (green, magenta, grey or white background), it removes the background (only background-colored pixels connected to the edge, so green parts inside an item stay), cleans the edge fringe, finds each separate item, and downloads them as trimmed WebP (default, with quality slider) or PNG files in a zip, optional max size (optional combined `spritesheet.webp|png` + `spritesheet.json` in the common hash format Phaser/PixiJS read). One file, no build, runs fully in the browser. Test hook: `window.__sc`.

## Build and test locally
```
npm run build        # builds every game into dist/
npx serve dist       # or any static server, then open the address it prints
npm test             # Concrete Kings and South Cannon Kings tests
```
Concrete Kings on its own: `cd concrete-kings && npm install && npm run dev`. Its README has more, including the balance sim.

## South Cannon Kings (squad tactics)
- Folder `south-cannon-kings/`, served at `/southcannonkings/`. Run it on its own: `cd south-cannon-kings && npm install && npm run dev`.
- All numbers and content (crew stats, enemy types, the 4 maps, armory prices) are in `src/game/data.js`. Maps are drawn with letters, the legend is at the top of the map list.
- Rules (moving, cover, hit chance, shooting) are in `src/game/rules.js`, the enemy brain in `src/game/ai.js`, the HQ/campaign and saves in `src/game/campaign.js`.
- Saves: `sck.campaign.v1` (current campaign, saved after every move) and `sck.memorial.v1` (fallen crew, kept across campaigns).
- Art is stand-in for now: crew, recruit and enemy portraits borrowed from Concrete Kings, op pictures from the old South Cannon Kings repo. To use real recruit art, replace the files in `public/art/recruits/` (muscle1, muscle2, shooter1, shooter2, runner1, runner2, fixer1, fixer2 .webp, square).
- Release 2 added: hiring recruits by class, squad picking (3 per op), class skills (Charge, Aim, Sprint, Patch), overwatch, ranks from takedowns, and hurt crew sitting out days. Saves from release 1 are upgraded when loaded.

## Lantern Guard (squad action, no guns)
- Folder `lantern-guard/`: `index.html` (page and menus) and `game.js` (everything else). No build step, it is copied as is.
- All numbers are at the top of `game.js`: `HEROES` (knight, ranger, mage), `FOES` (enemies and the 2 bosses), `MISSIONS` (waves per mission) and `UPS` (camp upgrades).
- Save: `lg.save.v1` (unlocked missions, embers, upgrades, sound and auto-aim settings).
- Controls: keyboard + mouse, gamepad, or touch (left side moves, right side aims, buttons for Special and Swap).

## Who's the Rat? (online game)
- Page: `whos-the-rat/` (`index.html`, `style.css`, `game.js`). Map, rooms, chores and rules numbers: `whos-the-rat/shared.js` (used by both the page and the server).
- Server: `worker/room.js`. Rooms live in memory while someone is connected; nothing is saved.
- Test locally with the real server: `npm run build && npx wrangler dev`, then open http://localhost:8787/whos-the-rat/ in 4 browser windows. Re-run `npm run build` and restart `wrangler dev` after changes.
- Free plan: 100,000 Durable Object requests a day (every 20 incoming game messages count as 1), about 7 hours of full 8-player games. If it's used up, rooms stop working until 00:00 UTC.

## Deploy
Cloudflare Workers Builds, Worker `games`:
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

Every push to `main` deploys. Keep `wrangler` out of `devDependencies` (`npx` fetches it); an old pinned copy broke `npm ci` before.

## Saves
Concrete Kings keeps its saves in the browser under `ck.run.v1`, `ck.profile.v1` and `ck.history.v1`. They belong to the address games.bnjcs.xyz, so they keep working as long as the game stays at `/concretekings/` on that address.
