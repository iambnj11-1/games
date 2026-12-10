// Builds the turf map: rows of nodes from the bottom (start) to the Kingpin (top).

import { random, randInt, weightedPick } from './rng.js'

export const FLOORS = 12

// Each act's map: how many floors, and where the fixed stops are.
export const ACTS = {
  1: { name: 'The Turf', floors: 12, market: 5, boss: 'The Kingpin', blurb: 'Paths only go up. The Kingpin waits at the top.' },
  2: { name: 'The Docks', floors: 10, market: 3, boss: 'The Harbormaster', blurb: 'Fog, cranes and cargo. The Harbormaster waits at the end of the pier.' },
  3: { name: 'The Tower', floors: 8, market: 2, boss: 'Councilman Crane', blurb: 'Garage to penthouse. Councilman Crane waits at the top.' },
}
export const floorsFor = (act = 1) => ACTS[act]?.floors || FLOORS
export const NODE_TYPES = {
  fight: { label: 'Street Fight', short: 'Fight', icon: 'Swords' },
  elite: { label: 'Elite Ambush', short: 'Elite', icon: 'Skull' },
  event: { label: 'Street Event', short: 'Event', icon: 'HelpCircle' },
  safe: { label: 'Safe House', short: 'Rest', icon: 'House' },
  market: { label: 'Black Market', short: 'Shop', icon: 'Store' },
  boss: { label: 'The Kingpin', short: 'Boss', icon: 'Crown' },
}

function rollType(floor, prevType, act = 1) {
  const FLOORS = floorsFor(act)
  const MARKET = ACTS[act].market
  if (floor <= 1) return 'fight'
  if (floor === MARKET) return 'market'
  if (floor === FLOORS - 2) return 'safe'
  if (floor === FLOORS - 1) return 'boss'
  if (act === 1 && floor === FLOORS - 4) return 'elite' // the Lieutenant guards the way to the Kingpin
  const weights = [
    ['fight', 45],
    ['event', 22],
    ['elite', floor >= ({ 1: 4, 2: 3, 3: 2 }[act] || 3) ? 14 : 0],
    ['market', floor >= 3 && Math.abs(floor - MARKET) > 1 ? 6 : 0],
    ['safe', floor >= ({ 1: 6, 2: 5, 3: 4 }[act] || 5) && floor < FLOORS - 3 ? 11 : 0],
  ]
  for (let i = 0; i < 5; i++) {
    const t = weightedPick(weights)
    // Avoid two special stops in a row (no rest then rest, shop then shop, elite then elite)
    if (t !== 'fight' && t === prevType) continue
    return t
  }
  return 'fight'
}

export function generateMap(act = 1) {
  const FLOORS = floorsFor(act)
  const floors = []
  for (let f = 0; f < FLOORS; f++) {
    const count = f === FLOORS - 1 ? 1 : randInt(2, 4)
    const row = []
    for (let i = 0; i < count; i++) {
      const base = ((i + 1) / (count + 1)) * 100
      const jitter = count === 1 ? 0 : (random() - 0.5) * 8
      row.push({ id: `${f}-${i}`, floor: f, index: i, x: Math.round(base + jitter), type: 'fight', next: [] })
    }
    floors.push(row)
  }

  // Connect each row to the next one without leaving any node unreachable
  for (let f = 0; f < FLOORS - 1; f++) {
    const a = floors[f]
    const b = floors[f + 1]
    for (const node of a) {
      if (b.length === 1) {
        node.next = [0]
        continue
      }
      const center = a.length === 1 ? Math.floor(random() * b.length) : Math.round((node.index * (b.length - 1)) / (a.length - 1))
      const links = new Set([center])
      if (random() < 0.45) {
        const side = center + (random() < 0.5 ? -1 : 1)
        if (side >= 0 && side < b.length) links.add(side)
      }
      node.next = [...links].sort((x, y) => x - y)
    }
    for (const target of b) {
      const hasParent = a.some((n) => n.next.includes(target.index))
      if (!hasParent) {
        const parentIdx = a.length === 1 ? 0 : Math.round((target.index * (a.length - 1)) / (b.length - 1))
        a[parentIdx].next = [...new Set([...a[parentIdx].next, target.index])].sort((x, y) => x - y)
      }
    }
  }

  // Assign node types, avoiding repeats along a path
  for (let f = 0; f < FLOORS; f++) {
    for (const node of floors[f]) {
      const parents = f === 0 ? [] : floors[f - 1].filter((p) => p.next.includes(node.index))
      const prevType = parents[0]?.type
      node.type = rollType(f, prevType, act)
    }
  }
  return { floors, act }
}
