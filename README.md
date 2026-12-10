# games

All of B's browser games, served at **https://games.bnjcs.xyz**. Each game lives in its own folder.

| Folder | URL | What it is |
| --- | --- | --- |
| `concrete-kings/` | `/concretekings/` | Street-noir deckbuilder (React + Vite project) |
| `snake/` | `/snake/` | Snake, one HTML file |
| `memory/` | `/memory/` | Memory card matching, one HTML file |
| `dominoes/` | `/dominoes/` | Dominoes vs the computer, one HTML file |

Files at the root:
- `index.html`: the games menu (big featured card for Concrete Kings, a "Quick games" section for the small ones)
- `404.html`, `_headers` (security headers, noindex, long cache for Concrete Kings assets), `robots.txt`
- `scripts/build.mjs`: builds everything into `dist/`
- `wrangler.jsonc`: Cloudflare settings (Worker `games`)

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

## Build and test locally
```
npm run build        # builds every game into dist/
npx serve dist       # or any static server, then open the address it prints
npm test             # Concrete Kings tests
```
Concrete Kings on its own: `cd concrete-kings && npm install && npm run dev`. Its README has more, including the balance sim.

## Deploy
Cloudflare Workers Builds, Worker `games`:
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

Every push to `main` deploys. Keep `wrangler` out of `devDependencies` (`npx` fetches it); an old pinned copy broke `npm ci` before.

## Saves
Concrete Kings keeps its saves in the browser under `ck.run.v1`, `ck.profile.v1` and `ck.history.v1`. They belong to the address games.bnjcs.xyz, so they keep working as long as the game stays at `/concretekings/` on that address.
