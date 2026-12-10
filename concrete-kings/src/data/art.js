// ART MAP: which picture goes on which card, enemy, event or gear.
//
// To swap a picture, change the file name on the right. Files live in
// public/art/<folder>/ (cards, enemies, events, gear). To add new art, drop a
// .webp/.png/.jpg into that folder and add a line here: `card_id: 'file.webp'`.
// Anything not listed here (or with a missing file) shows its icon instead.

// The game lives under a sub-path online (games.bnjcs.xyz/concretekings/), so
// picture paths start from Vite's base URL. Plain Node (npm run sim) has no
// import.meta.env, so fall back to '/'.
export const BASE = import.meta.env?.BASE_URL ?? '/'

export const ART = {
  cards: {
    paper_trail: 'paper_trail.webp',
    subpoena: 'subpoena.webp',
    smoking_gun: 'smoking_gun.webp',
    perp_walk: 'perp_walk.webp',
    shred_the_files: 'shred_the_files.webp',
    deposition: 'deposition.webp',
    hold_that_thought: 'hold_that_thought.webp',
    quick_count: 'quick_count.webp',
    mark_the_target: 'mark_the_target.webp',
    iron_will: 'iron_will.webp',
    cheap_shot: 'cheap_shot.webp',
    double_tap: 'double_tap.webp',
    drive_by: 'drive_by.webp',
    pistol_whip: 'pistol_whip.webp',
    make_a_call: 'make_a_call.webp',
    intimidate: 'intimidate.webp',
    lay_low: 'lay_low.webp',
    haymaker: 'haymaker.webp',
    brawl_ready: 'brawl_ready.webp',
    switchblade: 'switchblade.webp',
    twist_the_knife: 'twist_the_knife.webp',
    serrated_edge: 'serrated_edge.webp',
    rapid_fire: 'rapid_fire.webp',
    pickpocket: 'pickpocket.webp',
    kevlar: 'kevlar.webp',
    shakedown: 'shakedown.webp',
    lookout: 'lookout.webp',
    wiretap: 'wiretap.webp',
    smoke_screen: 'smoke_screen.webp',
    bandage_up: 'bandage_up.webp',
    second_wind: 'second_wind.webp',
    take_their_lunch: 'take_their_lunch.webp',
    adrenaline: 'adrenaline.webp',
    street_rep: 'street_rep.webp',
    shoulder_check: 'shoulder_check.webp',
    make_an_example: 'make_an_example.webp',
    seeing_red: 'seeing_red.webp',
    all_in: 'all_in.webp',
    thousand_cuts: 'thousand_cuts.webp',
    salt_the_wound: 'salt_the_wound.webp',
    barricade: 'barricade.webp',
    alibi: 'alibi.webp',
    ambush: 'ambush.webp',
    payback: 'payback.webp',
    dock_hook: 'dock_hook.webp',
    cargo_slam: 'cargo_slam.webp',
    gut_check: 'gut_check.webp',
    tripwire: 'tripwire.webp',
    contingency: 'contingency.webp',
    dead_weight: 'dead_weight.webp',
    injury: 'injury.webp',
    debt: 'debt.webp',
    wanted_poster: 'wanted_poster.webp',
    snitch: 'snitch.webp',
  },
  enemies: {
    lieutenant: 'lieutenant.webp',
    valet_lookout: 'valet_lookout.webp',
    security_guard: 'security_guard.webp',
    fixer: 'fixer.webp',
    corporate_lawyer: 'corporate_lawyer.webp',
    police_commissioner: 'police_commissioner.webp',
    the_twins: 'the_twins.webp',
    councilman_crane: 'councilman_crane.webp',
    dockhand: 'dockhand.webp',
    smuggler: 'smuggler.webp',
    guard_dog: 'guard_dog.webp',
    customs_agent: 'customs_agent.webp',
    crane_operator: 'crane_operator.webp',
    cartel_sicario: 'cartel_sicario.webp',
    harbormaster: 'harbormaster.webp',
    corner_boy: 'corner_boy.webp',
    bat_swinger: 'bat_swinger.webp',
    lookout_kid: 'lookout_kid.webp',
    pickpocket: 'pickpocket.webp',
    goon: 'goon.webp',
    crooked_cop: 'crooked_cop.webp',
    loan_shark: 'loan_shark.webp',
    bodyguard: 'bodyguard.webp',
    kingpin: 'kingpin.webp',
    chop_shop_brute: 'chop_shop_brute.webp',
  },
  events: {
    the_elevator: 'the_elevator.webp',
    shredder_room: 'shredder_room.webp',
    fundraiser: 'fundraiser.webp',
    tattoo: 'tattoo.webp',
    doc: 'doc.webp',
    checkpoint: 'checkpoint.webp',
    dice: 'dice.webp',
    stash: 'stash.webp',
    corner_store: 'corner_store.webp',
    old_head: 'old_head.webp',
    open_container: 'open_container.webp',
    night_ferry: 'night_ferry.webp',
    fish_market: 'fish_market.webp',
    informant: 'informant.webp',
  },
  gear: {
    fake_id: 'fake_id.webp',
    brass_knuckles: 'brass_knuckles.webp',
    burner_phone: 'burner_phone.webp',
    kevlar_vest: 'kevlar_vest.webp',
    dirty_cop: 'dirty_cop.webp',
    med_kit: 'med_kit.webp',
    lucky_dice: 'lucky_dice.webp',
    gold_chain: 'gold_chain.webp',
    two_way_pager: 'two_way_pager.webp',
    energy_drink: 'energy_drink.webp',
    rusty_shiv: 'rusty_shiv.webp',
    steel_toes: 'steel_toes.webp',
  },
}

/** Full public path for a picture, or undefined if none is mapped. */
export function artPath(kind, id) {
  const file = ART[kind]?.[id]
  return file ? `${BASE}art/${kind}/${file}` : undefined
}

/**
 * Picture for one event outcome. No code change needed: drop a file named
 * <event id>_<outcome>.webp into public/art/events/outcomes/ and it shows up.
 *   Gamble choices use "win" or "lose" (dice_win.webp, dice_lose.webp).
 *   Other choices use their number: c1, c2, c3 (checkpoint_c1.webp = Bribe).
 * If the file is missing, the event's main picture is shown instead.
 */
export function outcomeArtPath(eventId, outcome) {
  return outcome ? `${BASE}art/events/outcomes/${eventId}_${outcome}.webp` : undefined
}

// Which way each battle figure (public/art/sprites/<id>.webp) faces in its file: 'left', 'right' or 'front'.
// The game mirrors figures so heroes face right and enemies face left. Unlisted = 'right'.
export const SPRITE_FACING = {
  enforcer: 'left',
  hustler: 'right',
  tactician: 'right',
  corner_boy: 'left',
  lookout_kid: 'right',
  pickpocket: 'left',
  goon: 'front',
  bat_swinger: 'right',
}

export function spriteFlip(id, enemy) {
  const facing = SPRITE_FACING[id] ?? 'right'
  return enemy ? facing === 'right' : facing === 'left'
}
