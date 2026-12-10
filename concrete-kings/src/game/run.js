// Everything about a run outside of combat: starting a run, the map,
// rewards, the Black Market, Safe Houses and Street Events.

import { CARDS, RARITY_PRICE, RARITY_WEIGHT, isJunk, makeCard } from '../data/cards.js'
import { CHARACTERS } from '../data/characters.js'
import { ENCOUNTERS, ENCOUNTERS_ACT2, ENCOUNTERS_ACT3 } from '../data/enemies.js'
import { EVENTS } from '../data/events.js'
import { FINDABLE_GEAR, GEAR } from '../data/gear.js'
import { heatMods } from '../data/heat.js'
import { floorsFor, generateMap } from './map.js'
import { pick, random, randInt, shuffle, weightedPick } from './rng.js'

export const RUN_VERSION = 1

export function newRun(charId, heat = 0) {
  const ch = CHARACTERS[charId]
  const maxHp = Math.round(ch.hp * heatMods(heat).maxHpMult)
  return {
    version: RUN_VERSION,
    character: charId,
    heat,
    hp: maxHp,
    maxHp,
    cash: ch.cash,
    // Heat 3+: you start with a Wanted Poster in your deck
    deck: [...ch.deck, ...(heat >= 3 ? ['wanted_poster'] : [])].map((id) => makeCard(id)),
    gear: [ch.gear],
    act: 1,
    map: generateMap(1),
    floor: -1,
    nodeIndex: null,
    path: [],
    removeCost: 75,
    seenEvents: [],
    stats: { fights: 0, elites: 0, cashEarned: 0, cardsAdded: 0 },
  }
}

/**
 * Bring a saved run up to date so game updates never break an old save.
 * Fills in fields added since it was saved and drops cards or gear that no
 * longer exist. Returns null if the save is unusable or from a newer version.
 */
export function migrateRun(saved) {
  if (!saved || typeof saved !== 'object' || !CHARACTERS[saved.character] || !saved.map?.floors) return null
  if ((saved.version || 1) > RUN_VERSION) return null
  const r = {
    act: 1,
    path: [],
    removeCost: 75,
    seenEvents: [],
    nodeIndex: null,
    revisit: null,
    ...saved,
    version: RUN_VERSION,
  }
  r.stats = { fights: 0, elites: 0, cashEarned: 0, cardsAdded: 0, ...(saved.stats || {}) }
  r.deck = (saved.deck || []).filter((c) => c && CARDS[c.id])
  r.gear = (saved.gear || []).filter((g) => GEAR[g])
  if (!r.deck.length || !(r.hp > 0)) return null
  return r
}

export function currentNode(run) {
  if (run.floor < 0) return null
  return run.map.floors[run.floor][run.nodeIndex]
}

/** Nodes you can travel to next. */
export function reachableNodes(run) {
  if (run.floor < 0) return run.map.floors[0]
  const node = currentNode(run)
  const nextRow = run.map.floors[run.floor + 1]
  if (!nextRow) return []
  return node.next.map((i) => nextRow[i])
}

export function moveTo(run, node) {
  // Moving on means you can't walk back into the last shop or Safe House
  return { ...run, floor: node.floor, nodeIndex: node.index, path: [...run.path, node.id], revisit: null }
}

export function pickEncounter(run, tier) {
  const E = { 2: ENCOUNTERS_ACT2, 3: ENCOUNTERS_ACT3 }[run.act || 1] || ENCOUNTERS
  if (tier === 'boss') return E.boss[0]
  if (tier === 'elite' && (run.act || 1) === 1 && run.floor === floorsFor(1) - 4) return ['lieutenant']
  if (tier === 'elite') return pick(E.elite)
  return pick(run.floor <= (E === ENCOUNTERS ? 3 : 1) ? E.easy : E.normal)
}

/** After an act's boss: head to the next act with your deck and gear, healing half your max HP. */
export function startNextAct(run) {
  return {
    ...heal(run, Math.round(run.maxHp / 2)),
    act: (run.act || 1) + 1,
    actCleared: true,
    map: generateMap((run.act || 1) + 1),
    floor: -1,
    nodeIndex: null,
    path: [],
  }
}

// ---------------------------------------------------------------- rewards

function cardPool(run) {
  return Object.keys(CARDS).filter((id) => {
    const c = CARDS[id]
    return c.rarity !== 'starter' && (c.pool === 'neutral' || c.pool === run.character) && (c.act || 1) <= (run.act || 1)
  })
}

export function randomCards(run, count, { rareBoost = 0, rarity } = {}) {
  const pool = cardPool(run)
  const picks = []
  let guard = 0
  while (picks.length < count && guard < 200) {
    guard += 1
    const r =
      rarity ||
      weightedPick([
        ['common', RARITY_WEIGHT.common - rareBoost],
        ['uncommon', RARITY_WEIGHT.uncommon],
        ['rare', RARITY_WEIGHT.rare + rareBoost],
      ])
    const options = pool.filter((id) => CARDS[id].rarity === r && !picks.includes(id))
    if (options.length) picks.push(pick(options))
  }
  return picks
}

export function randomGear(run, count = 1) {
  const options = FINDABLE_GEAR.filter((id) => !run.gear.includes(id))
  return shuffle(options).slice(0, count)
}

/** What you get for winning a fight. */
export function rollRewards(run, kind) {
  const ranges = { normal: [14, 24], elite: [32, 44], boss: [90, 110] }
  const [lo, hi] = ranges[kind] || ranges.normal
  let cash = Math.round(randInt(lo, hi) * ({ 2: 1.3, 3: 1.5 }[run.act || 1] || 1))
  if (run.gear.includes('gold_chain')) cash += 15
  const count = run.gear.includes('lucky_dice') ? 4 : 3
  return {
    cash,
    cards: kind === 'boss' ? [] : randomCards(run, count, { rareBoost: kind === 'elite' ? 15 : 0 }),
    gear: kind === 'elite' ? randomGear(run, 1) : [],
    heal: (run.gear.includes('med_kit') ? 6 : 0) + heatMods(run.heat).fightHeal,
  }
}

export function addCard(run, id, up = false) {
  return { ...run, deck: [...run.deck, makeCard(id, up)], stats: { ...run.stats, cardsAdded: run.stats.cardsAdded + 1 } }
}

export function addGear(run, id) {
  if (!id || run.gear.includes(id)) return run
  return { ...run, gear: [...run.gear, id] }
}

export function gainCash(run, n) {
  return {
    ...run,
    cash: Math.max(0, run.cash + n),
    stats: { ...run.stats, cashEarned: run.stats.cashEarned + Math.max(0, n) },
  }
}

export function heal(run, n) {
  return { ...run, hp: Math.max(1, Math.min(run.maxHp, run.hp + n)) }
}

export function upgradeCard(run, uid) {
  return { ...run, deck: run.deck.map((c) => (c.uid === uid ? { ...c, up: true } : c)) }
}

export function removeCard(run, uid) {
  return { ...run, deck: run.deck.filter((c) => c.uid !== uid) }
}

/** Junk cards are cheap to get rid of at the Black Market. */
export const JUNK_CLEAN_PRICE = 25

/** Safe House "Clean house": throw out every junk card. */
export function removeAllJunk(run) {
  return { ...run, deck: run.deck.filter((c) => !isJunk(c)) }
}

export function upgradeRandom(run, n) {
  const candidates = shuffle(run.deck.filter((c) => !c.up && !isJunk(c))).slice(0, n)
  let r = run
  for (const c of candidates) r = upgradeCard(r, c.uid)
  return { run: r, upgraded: candidates.map((c) => c.id) }
}

// ---------------------------------------------------------------- Safe House

export function restAmount(run) {
  return Math.round(run.maxHp * heatMods(run.heat).restPct)
}

// ---------------------------------------------------------------- Black Market

export function priceMult(run) {
  return run.gear.includes('fake_id') ? 0.75 : 1
}

export function makeShop(run) {
  const m = priceMult(run)
  const ids = [...randomCards(run, 3), ...randomCards(run, 2, { rarity: 'uncommon' }).filter(Boolean)]
  const unique = [...new Set(ids)].slice(0, 5)
  const cards = unique.map((id) => ({
    id,
    price: Math.round(RARITY_PRICE[CARDS[id].rarity] * (0.9 + random() * 0.2) * m),
    sold: false,
  }))
  const gear = randomGear(run, 3).map((id) => ({ id, price: Math.round(GEAR[id].price * m), sold: false }))
  return { cards, gear, removeUsed: false, healUsed: false, healPrice: Math.round(40 * m) }
}

// ---------------------------------------------------------------- Street Events

export function pickEvent(run) {
  const act = run.act || 1
  const pool = EVENTS.filter((e) => (e.act || 1) === act)
  const fresh = pool.filter((e) => !run.seenEvents.includes(e.id))
  const ev = pick(fresh.length ? fresh : pool)
  return ev
}

/**
 * Apply an event choice. Returns { run, notes, items, remove, fight }.
 * `items` describe what happened for the result screen:
 *   { kind: 'hp' | 'cash' | 'maxHp', n }, { kind: 'card' | 'junk' | 'upgrade', id }, { kind: 'gear', id }
 * `remove` means the UI should ask which card to remove.
 * `fight` means the UI should start a fight ({ tier, bonus }).
 */
export function applyOps(run, ops) {
  let r = run
  const notes = []
  const items = []
  let remove = false
  let fight = null
  let won = null
  for (const o of ops) {
    switch (o.op) {
      case 'cash':
        r = o.n >= 0 ? gainCash(r, o.n) : { ...r, cash: Math.max(0, r.cash + o.n) }
        notes.push(`${o.n >= 0 ? '+' : '-'}$${Math.abs(o.n)}`)
        items.push({ kind: 'cash', n: o.n })
        break
      case 'hp': {
        const before = r.hp
        r = heal(r, o.n)
        notes.push(o.n >= 0 ? `Healed` : `-${Math.abs(o.n)} HP`)
        items.push({ kind: 'hp', n: r.hp - before })
        break
      }
      case 'maxHp': {
        const maxHp = Math.max(10, r.maxHp + o.n)
        r = { ...r, maxHp, hp: Math.min(maxHp, o.n > 0 ? r.hp + o.n : r.hp) }
        notes.push(`${o.n >= 0 ? '+' : ''}${o.n} max HP`)
        items.push({ kind: 'maxHp', n: o.n })
        break
      }
      case 'upgradeRandom': {
        const res = upgradeRandom(r, o.n)
        r = res.run
        notes.push(`Upgraded ${res.upgraded.map((id) => CARDS[id].name).join(' and ') || 'nothing'}`)
        for (const id of res.upgraded) items.push({ kind: 'upgrade', id })
        break
      }
      case 'gear': {
        const [g] = randomGear(r, 1)
        if (g) {
          r = addGear(r, g)
          notes.push(`Got ${GEAR[g].name}`)
          items.push({ kind: 'gear', id: g })
        } else {
          r = gainCash(r, 50)
          notes.push('+$50 (no new Gear left)')
          items.push({ kind: 'cash', n: 50 })
        }
        break
      }
      case 'card': {
        const [id] = randomCards(r, 1, { rarity: o.rarity })
        if (id) {
          r = addCard(r, id)
          notes.push(`Added ${CARDS[id].name}`)
          items.push({ kind: 'card', id })
        }
        break
      }
      case 'remove':
        remove = true
        break
      case 'junk':
        r = { ...r, deck: [...r.deck, makeCard(o.id)] }
        notes.push(`Added ${CARDS[o.id].name} (junk)`)
        items.push({ kind: 'junk', id: o.id })
        break
      case 'fight':
        fight = { tier: o.tier, bonus: o.bonus }
        break
      case 'gamble': {
        won = random() < o.chance
        const res = applyOps(r, won ? o.win : o.lose)
        r = res.run
        notes.push(...res.notes)
        items.push(...res.items)
        break
      }
      default:
        break
    }
  }
  return { run: r, notes, items, remove, fight, won }
}

export function deckCounts(deck) {
  const map = new Map()
  for (const c of deck) {
    const key = `${c.id}${c.up ? '+' : ''}`
    map.set(key, { ...c, count: (map.get(key)?.count || 0) + 1 })
  }
  return [...map.values()]
}
