# Paperboy 3D (Beta)

A kart-style bike race through the suburbs. You and 3 rival riders do 3 laps of Maple Lane.
Grab coins, hit ramps and arrow pads, and throw papers into mailboxes to fill your boost bar.

Served at **https://games.bnjcs.xyz/paperboy-3d/**.

## Tech
- **Three.js** (3D in the browser, MIT license) + **Vite** (build). No server, nothing to install for players.
- Runs on phone and PC: keyboard, touch buttons, or a gamepad.
- All art right now is made from simple shapes in code (`src/models.js`). No outside art files, so no licenses to track yet.

## Run it
```
cd paperboy-3d
npm install
npm run dev      # open the address it prints, add /paperboy-3d/
npm run build    # builds into dist/paperboy-3d/ (the repo build copies it onto the site)
```

## Where things are
| File | What's in it |
| --- | --- |
| `src/main.js` | The game: tuning numbers at the top (speeds, boost, laps, rivals), race rules, camera, HUD |
| `src/track.js` | The track shape (`POINTS`, seen from above), road width and lanes |
| `src/models.js` | Stand-in 3D models (rider on bike, houses, trees, mailboxes, cones, coins, ramp) |
| `src/input.js` | Keyboard, touch, gamepad, and the little sound effects |
| `index.html` | Page, HUD, menus, touch buttons |

Save key: `pb3d.save.v1` (best time, wins, races). Sound setting: `pb3d.sound`.
Test hook: `window.__pb` (`__pb.G.steps = 4` runs the game 4x faster for bots).

## How it plays (release 2)
- A pack of 8 riders (you + Rosa, Theo, Jaz, Milo, Priya, Dex, Lulu). You start 7th.
- Easy / Normal / Hard on the menu (`DIFFICULTY` at the top of `src/main.js`). Rivals catch up when behind you, ease off when far ahead, and fire their own boosts every few seconds. Best time is kept per difficulty.
- Coins: a little more top speed up to 10 (HUD shows 7/10, then MAX), +8 boost. They come back after 10 seconds.
- Boost bar: 3 charges, the label shows how many are ready.
- Papers: 10 a lap. Throw when the green ring shows over a mailbox (3 to 17 units ahead): a hit flips the mailbox flag up and gives +20 boost, a miss lands on the lawn.
- Arrow pads: free boost. Ramps: air, and a small boost when you land.
- Cones, mailboxes, lamp posts and flag poles: Bonk, you lose speed. You can't ride past the front lawns.
- Results list all 8 riders, with the gap behind the winner.

Controls:
- Keyboard: ← → / A D steer, ↓ / S brake, Space or Shift boost, F / E throw, Esc / P pause. You pedal on your own.
- Touch: arrow buttons, Brake, Throw, Boost. You pedal on your own.
- Controller: left stick or d-pad steer, **RT gas**, LT brake (both analog), A boost, X or B throw, Start pause. Rumble on bumps, landings and boosts (Chrome/Edge).
- Steering eases in (no snapping to full lock); the stick has a small dead zone and a soft curve. Numbers at the top of `src/input.js`.

## Downtown Dash (new, release 3)
A second race at **/paperboy-3d/downtown.html**, linked from the main menu. It runs in the neon Downtown city from Block Rush FPS.

- **The race:** 3 laps through 9 glowing gates at street corners (the next one is a yellow light beam). A yellow arrow over your head points to it, and the minimap shows the route. You race 4 rivals: Rosa, Theo, Jaz and Dex.
- **Throw left or right:** Q / E on keys, LB / RB on a controller, ◀ PAPER / PAPER ▶ on touch. A green ring shows what a throw would hit on each side. A mailbox fills a third of your boost bar. A rival beside you gets splatted and wobbles. You get 12 papers a lap.
- **Kick:** F, or X / B on a controller. It hits the closest rider right beside you, who wobbles and slows down. Rivals kick you too. Dex kicks the most. It's cartoon style: a POW! pops up and nobody gets hurt.
- **Corners:** hold brake while steering to swing round tight turns. If you get stuck on a car for 3 seconds, the game puts you back on the road.
- Easy / Normal / Hard change rival speed and how often they kick. The save key is `pb3d.downtown.v1`.

| File | What's in it |
| --- | --- |
| `downtown.html` | Page, HUD, menus, touch buttons for Downtown Dash |
| `src/downtown.js` | The Downtown Dash game: tuning numbers at the top, route, gates, mailboxes, throws, kicks, rivals |
| `src/city/` | The reusable city, copied as-is from Block Rush FPS (`src/maps/`). `loadDowntownCity()` returns `{ group, colliders, layout, lighting }`. If the city changes in Block Rush, copy the 3 files over again. |

Test hook: `window.__dd`. `__dd.start()` starts a race, `__dd.G.autopilot = true` lets a bot ride for you, and `__dd.sim(10)` runs 10 seconds of game time straight away.

Ideas for Downtown next: rivals that throw papers back, a weapon pickup (rolled-up newspaper bat, cartoon bonk), rooftop shortcuts and ramps, traffic, a second route.

## Ideas for next releases
1. Drift + mini-turbo (hold a button in turns, release for a boost), the classic kart feel. RB is free for it on a controller.
2. Items from a "?" newspaper bundle: e.g. paper toss that knocks a rival wobbly, sprinkler trap, dog that chases the leader.
3. Hazards from the reference picture: sprinklers (slow + splash), a dog that runs across the road, parked cars.
4. More tracks (downtown, park, beach boardwalk) and a 3-race cup.
5. Pick your rider and bike color, unlock with coins.
6. Ghost of your best lap, time trial mode.
7. Real 3D models (list below) and music.
8. Online races with room codes (same setup as Connect Four online).

## Art and models needed next
3D models should be **.glb** files, low-poly cartoon style, under ~5,000 triangles each, one texture or plain colors.
Facing: front of the model points toward **+Z**, wheels sit on the ground at y = 0, 1 unit = about 1 meter (rider on bike about 1.8 tall).

| # | Asset | Notes |
| --- | --- | --- |
| 1 | Paperboy on red bike | Hero. Needs 2 animations if possible: pedal loop, throw |
| 2 | 3 rival riders on bikes | Different colors/looks (purple, blue, green-yellow) |
| 3 | Suburban houses (4 to 6 kinds) | Porch, door, windows, roof; pastel colors |
| 4 | Mailbox | With a flag that can flip up (separate part) |
| 5 | Newspaper (rolled, with red rubber band) | Thrown item + pickup |
| 6 | Coin | Gold, star on the face |
| 7 | Trees and bushes (3 to 4 kinds) | |
| 8 | White picket fence piece | Repeats along yards |
| 9 | Ramp (wood) and arrow boost pad | |
| 10 | Traffic cone, sprinkler, dog | Dog needs a run loop |
| 11 | Start/finish arch, water tower, distant city skyline | Background props |
| 12 | Menu logo "Paperboy 3D" | 2D image, transparent background |
| 13 | Sound: pedal/whoosh, coin, boost, paper throw, mailbox hit, crowd cheer, 1 music loop | |

Where to get them:
- **Free CC0 packs** (no credit needed, safe to use): Kenney.nl (Car Kit, City Kit Suburban, Nature Kit), Quaternius.com (Ultimate Nature, animated animals), Poly Pizza (filter by CC0). Write the source and license here when we add one.
- **AI 3D generators**: Meshy, Tripo or Rodin can turn a single picture into a .glb. Best results come from a clean front 3/4 picture of one object on a plain white background.

### Picture prompts (for the image generator, then turn into 3D)
Each prompt is standalone. Paste one at a time.

1. **Hero rider**: "A cheerful cartoon kid riding a red BMX bike, red baseball cap, white t-shirt, blue jeans, white sneakers, brown canvas messenger bag full of rolled newspapers, 3D Pixar-like style, soft studio lighting, front three-quarter view, full body and whole bike visible, plain white background, no shadow, no text."
2. **Rival 1**: "A cartoon teen girl riding a pink bike, purple helmet, purple hoodie, dark pants, confident grin, 3D Pixar-like style, soft studio lighting, front three-quarter view, whole bike visible, plain white background, no shadow, no text."
3. **Rival 2**: "A cartoon boy riding a light blue bike, blue helmet, blue jersey, gray shorts, focused look, 3D Pixar-like style, soft studio lighting, front three-quarter view, whole bike visible, plain white background, no shadow, no text."
4. **Rival 3**: "A cartoon girl riding a green bike, yellow cap, green t-shirt, brown pants, big smile, 3D Pixar-like style, soft studio lighting, front three-quarter view, whole bike visible, plain white background, no shadow, no text."
5. **House**: "A small cozy suburban house, pastel blue siding, white porch with two steps, red front door, white window frames, dark gray roof, chimney, 3D cartoon style, front three-quarter view, plain white background, no ground, no text."
6. **Mailbox**: "A classic red curbside mailbox on a wooden post, small flag on the side, 3D cartoon style, front three-quarter view, plain white background, no text."
7. **Newspaper**: "A single rolled-up newspaper held with a red rubber band, 3D cartoon style, side view, plain white background, no text."
8. **Coin**: "A shiny gold game coin with a raised star on the face, thick rim, 3D cartoon style, front view, plain white background, no text."
9. **Dog**: "A happy cartoon beagle running, ears flying, 3D Pixar-like style, side three-quarter view, whole body visible, plain white background, no text."
10. **Sprinkler**: "A green garden lawn sprinkler spraying a fan of water, 3D cartoon style, three-quarter view, plain white background, no text."
11. **Logo**: "Game logo text 'PAPERBOY 3D', bold rounded letters, red and yellow with a thick dark outline, a rolled newspaper swooshing under the letters, playful cartoon style, plain white background."

Don't copy characters, karts or tracks from other racing games: keep riders, names and the neighborhood our own.
