# Paperboy RPG: Cul-de-Sac Hustle (release 1)

Live at `/paperboy-rpg/`. A top-down paper route built from B's demo ("Paperboy RPG", latest v39 in
`game-demos/paperboy-rpg`, which stays untouched as the demo). This is the RPG version only; the
3D racer is the separate `paperboy-3d/` game.

## Files
- `index.html`: page, screens (title, shop, pause, end), styles.
- `rules.js`: all rules and numbers, no drawing. Runs in the browser and in Node (balance bots).
  Tuning: `DAYS`, `UPGRADES`, `TUNE`, `stats()` at the top.
- `game.js`: drawing, input (keyboard, mouse, touch, controller), sound, saving.
- `sprites/`: B's cut sprites (from `images/sprite`), converted to webp.

## How it plays
Five days, Monday to Friday, each a longer and faster street. Throw papers left or right into
mailboxes ($18) or onto porches ($12), plus VIP, streak and speed tips. Windows, cars and dogs
cost tips. Hop dogs, sprinklers, HOA signs and SUVs. Bundles refill the bag, ramps give big air.
After each day: a report card (stars) and the upgrade shop (arm, legs, tires, frame, bag).
A wreck only replays that day; tips and upgrades from before it are kept.

Saves in localStorage `pbrpg.save.v1` (week in progress, rider, sound, aim guides, best week).
Progress is saved at the start of each day and after each purchase.

Controls: A/D steer, W/S pedal and aim, arrows or Q/E throw, Space hop, Esc/P pause, G aim guides.
Mouse: move to steer, left click throws left, right click throws right. Phone: drag on the street
to steer (drag up to go faster), Throw / Hop buttons under the street. Controller: stick or d-pad
steer, A hop, X/LB/LT throw left, B/RB/RT throw right, Start pause (menus via `/gamepad.js`).

Test hook: `window.__pb` (`sim`, `mode`, `begin()`, `setDay(n)`, `give(cash)`).

## Balance check (bots, 30 weeks each)
A bot that rides to the curb on the house's side, throws when its predicted paper lands on the
porch or mailbox, hops hazards and outruns chasing dogs. Three skill levels miss hops / throws at
5%, 30% and 55%. Numbers after tuning (wreck = share of day attempts that ended in a wreck):

| Bot | Mon | Tue | Wed | Thu | Fri | Retries per week |
| --- | --- | --- | --- | --- | --- | --- |
| Good | 3% | 9% | 6% | 0% | 14% | 0.4 |
| Casual | 17% | 30% | 47% | 51% | 55% | 3.8 |
| Poor | 21% | 42% | 52% | 81% | 89% | 12.6 (stalls Thu/Fri) |

Good bots deliver about 90% and buy most upgrades by Friday; casual about 65%.
Changes from the demo: fewer hazards per day (Mon 1.9s apart, was 1.45), start HP 4 (was 3),
full HP each day, smaller streak tip (max +$8, was +$18), upgrades cost more (the demo's economy
maxed everything by Wednesday).

## Art stand-ins (not yet drawn)
- Throw pose and pedalling frames for the rider (now: one pose, flipped toward the throw, with a
  white arm-swing arc).
- A true top-down rider. All riders are side-on 3/4 view.
- Newspaper in flight (now: `newspaper-small` spinning) and a "delivered" splash.
- Dog run frames and sprinkler spray frames (one frame each now; spray is drawn arcs).
- Road, sidewalk and driveway tiles (drawn with shapes). Lawn is drawn stripes; the lawn tiles
  have borders that show when tiled.
- Doghouse, trash can, dirt ramp, paper bundle stack, finish line and crowd (drawn with shapes).
- Matching shop icon set (the 5 icons are in mixed styles).
- Clear glass cracks (they were cut from magenta so they have a pink tint).
- Logo / title art.
