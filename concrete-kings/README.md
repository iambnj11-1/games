# Concrete Kings

> This folder is one game in the `games` repo. The site build and deploy are described in the repo's root README; the Cloudflare and games-menu notes further down are from when this was its own repo.

A street-noir roguelike deckbuilder that runs in the browser. Pick a hustler, climb the turf map, build your deck fight by fight, and take down the Kingpin.

Built with **React + Vite + Tailwind CSS + Framer Motion**. All sound is made live in the browser with the Web Audio API, so the game ships no audio files. It deploys free on **Cloudflare**.

## What's in the game

- **3 playable characters**, each with its own 10-card starter deck and signature Gear:
  - **The Enforcer** builds Rep and hits hard.
  - **The Hustler** uses Bleed, card draw and cash.
  - **The Tactician** stacks Cover and debuffs.
- **Turn-based card combat.** You get 3 Hustle (energy) and 5 cards each turn, and play from a draw pile, discard pile and burn pile.
- **Statuses:** Rep, Grit, Exposed, Shook and Bleed, plus Power cards that stay active all fight.
- **Enemy intents.** You always see what each rival will do next, with the real damage number.
- **Branching turf map** with Street Fights, Elite Ambushes, Street Events, Safe Houses, Black Markets and the Kingpin boss. The Kingpin calls backup, drains your Hustle and stacks Cover.
- **Rewards:** cash after every fight, a 3-card draft (or skip), and Gear from elites.
- **Heat levels 0 to 5.** Beat the Kingpin to unlock the next level.
- **Codex** (press `C`): your deck, upgrade previews, Gear, Heat tiers and rules.
- **Saving:** your run saves automatically on the map, and your stats and unlocked Heat levels are kept in the browser.
- **Game feel:** card animations, floating damage numbers, screen shake on big hits, a synthesized boom-bap beat, and sound effects.
- **Accessibility:** works with keyboard only, screen-reader labels on every card and enemy, visible focus, colors backed by icons and text, and less motion when your device has Reduce Motion on. Layout works from phones to desktops.

### Controls

| Key | Action |
| --- | --- |
| `1` to `0` | Play a card from your hand |
| `1` to `4` (while aiming) | Pick a target |
| `E` | End turn |
| `C` | Open the Codex |
| `Esc` | Cancel or close |

You can also click or tap everything.

---

## Run it on your computer

You need **Node.js 20 or newer**. Get it from [nodejs.org](https://nodejs.org) (pick the LTS version).

```bash
npm install      # one time: downloads the libraries
npm run dev      # starts the game at http://localhost:5173
```

Open the link it prints. When you save a file, the game reloads by itself.

Other commands:

```bash
npm test         # runs the game-rule tests
npm run sim      # bots play 200 runs per character and print win rates (add "-- 500 2 beginner" for 500 runs at Heat 2 with the beginner bot)
# add "act2" to keep playing through the Docks and the Tower after the Kingpin
npm run build    # builds the final game into the dist/ folder
npm run preview  # plays the built version locally
```

---

## Put it online for free (Cloudflare)

### Option A: connect GitHub (recommended)

The game updates itself every time you push code.

1. Go to the [Cloudflare dashboard](https://dash.cloudflare.com), then **Workers & Pages**, then **Create**, then import your GitHub repository.
2. Use these build settings:
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
   - **Root directory:** `/`
3. Click **Deploy**. You get a free link like `concrete-kings.<your-name>.workers.dev`.

The `wrangler.jsonc` file tells Cloudflare to serve the built game from the `dist/` folder. No server code is involved.

**Live at:** https://games.bnjcs.xyz/concretekings/ (the games menu is at https://games.bnjcs.xyz/).

How the site is laid out:
- The game builds into `dist/concretekings/` (Vite `base` is `/concretekings/`). Picture paths in code go through `BASE` in `src/data/art.js`, so they keep working under that path.
- The games menu lives in `site/` (`index.html`, `404.html`, `robots.txt`, `_headers`) and is copied to the top of `dist/` after the build. To add a game, add a card to `site/index.html`.
- The whole games site sends `X-Robots-Tag: noindex` so search engines skip it. Remove that line from `site/_headers` when you want it found.
- The custom domain `games.bnjcs.xyz` is attached in the Cloudflare dashboard (Worker > Settings > Domains & Routes).

### Option B: upload from your terminal (no GitHub)

```bash
npx wrangler login     # one time: opens your browser to sign in to Cloudflare
npm run deploy         # builds and uploads the game
```

---

## How the code is organized

```
src/
  data/          The content. Edit these to change the game.
    cards.js       every card (numbers, text, effects)
    characters.js  the 3 characters and their starter decks
    enemies.js     rivals, their move patterns, and fight groups
    gear.js        passive items
    events.js      Street Events and their choices
    heat.js        difficulty levels
    statuses.js    Rep, Bleed, Exposed and other statuses
  game/          The rules. Plain JavaScript, no React.
    combat.js      the battle engine
    run.js         map travel, rewards, shop, events
    map.js         turf map generator
    rng.js         random numbers
  components/    The screens and UI pieces (React)
  utils/
    sound.js       synthesized sound effects and the background beat
    storage.js     saving to the browser
tests/           Automatic checks for the game rules
```

The rules in `src/game/` are kept separate from the screens. The UI just calls functions like `playCard(state, cardId, targetId)` and draws whatever comes back. This makes the rules easy to test, and makes it safe to ask an AI tool to add content.

### Add a new card

Open `src/data/cards.js`, copy an existing card, give it a new id, and change its numbers. Set `pool` to `neutral` or a character id so it shows up in that character's rewards. Then run `npm test`: a test checks that every card's text and effects build correctly.

### Add real art

Cards, enemies, street events and gear all have an art slot. Which picture goes where is set in one file: `src/data/art.js`.

1. Make or export your image. Cards look best tall, around 2:3. Enemies and gear look best square. Events look best wide.
2. Put the file in `public/art/cards/`, `public/art/enemies/`, `public/art/events/` or `public/art/gear/`.
3. In `src/data/art.js`, add or change the line for that id, for example `cheap_shot: 'cheap_shot.webp',`. To swap two pictures, just swap the file names.

If an image is missing or fails to load, the icon comes back automatically. Use `.webp` files under about 150 KB each so the game stays fast.

### Add a new enemy

Open `src/data/enemies.js`, add the enemy with its HP range and `moves`, then add it to a group in `ENCOUNTERS`.

### Tips for using AI on this project

- Point the AI at the `src/data/` files for new content. Most new ideas need no engine changes.
- If an idea needs a new effect type (for example "steal a card"), it goes in the `switch` in `src/game/combat.js`. Ask for a test in `tests/combat.test.js` too.
- Run `npm test` and `npm run build` before you push. GitHub Actions runs both on every push (`.github/workflows/ci.yml`).

## Credits

Fonts: Anton and Inter (SIL Open Font License), bundled through Fontsource. Icons: Lucide (ISC License). All game code, content and sounds are original.
