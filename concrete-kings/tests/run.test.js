import { beforeEach, describe, expect, it } from 'vitest'
import { setSeed } from '../src/game/rng.js'
import { generateMap, FLOORS } from '../src/game/map.js'
import { newRun, reachableNodes, moveTo, rollRewards, applyOps, makeShop, migrateRun } from '../src/game/run.js'
import { CHARACTER_ORDER, CHARACTERS } from '../src/data/characters.js'
import { CARDS } from '../src/data/cards.js'

beforeEach(() => setSeed(7))

describe('map', () => {
  it('every node can be reached and the boss is at the top', () => {
    for (let seed = 1; seed < 40; seed++) {
      setSeed(seed)
      const map = generateMap()
      expect(map.floors).toHaveLength(FLOORS)
      expect(map.floors[FLOORS - 1][0].type).toBe('boss')
      for (let f = 1; f < FLOORS; f++) {
        for (const node of map.floors[f]) {
          expect(map.floors[f - 1].some((p) => p.next.includes(node.index))).toBe(true)
        }
      }
      for (let f = 0; f < FLOORS - 1; f++) {
        for (const node of map.floors[f]) expect(node.next.length).toBeGreaterThan(0)
      }
    }
  })

  it('moving follows the paths', () => {
    let run = newRun('hustler')
    const first = reachableNodes(run)
    expect(first).toHaveLength(run.map.floors[0].length)
    run = moveTo(run, first[0])
    const next = reachableNodes(run)
    expect(next.every((n) => n.floor === 1)).toBe(true)
  })
})

describe('run', () => {
  it('each character starts with a 10-card deck and signature gear', () => {
    for (const id of CHARACTER_ORDER) {
      const run = newRun(id)
      expect(run.deck).toHaveLength(10)
      expect(run.gear).toEqual([CHARACTERS[id].gear])
      run.deck.forEach((c) => expect(CARDS[c.id]).toBeDefined())
    }
  })

  it('rewards only offer cards for your character or neutral', () => {
    const run = newRun('tactician')
    for (let i = 0; i < 20; i++) {
      const r = rollRewards(run, 'elite')
      expect(r.cards).toHaveLength(3)
      r.cards.forEach((id) => expect(['neutral', 'tactician']).toContain(CARDS[id].pool))
      expect(r.gear).toHaveLength(1)
    }
  })

  it('event ops change the run', () => {
    const run = newRun('enforcer')
    const res = applyOps(run, [{ op: 'cash', n: 50 }, { op: 'hp', n: -10 }, { op: 'maxHp', n: 5 }])
    expect(res.run.cash).toBe(run.cash + 50)
    expect(res.run.hp).toBe(run.hp - 10 + 5) // gaining max HP also heals that much
    expect(res.run.maxHp).toBe(run.maxHp + 5)
  })

  it('HP never drops below 1 from events', () => {
    const run = newRun('enforcer')
    const res = applyOps(run, [{ op: 'hp', n: -999 }])
    expect(res.run.hp).toBe(1)
  })

  it('shops stock cards and gear', () => {
    const shop = makeShop(newRun('hustler'))
    expect(shop.cards.length).toBeGreaterThanOrEqual(3)
    expect(shop.gear).toHaveLength(3)
  })
})

describe('migrateRun', () => {
  it('fills missing fields and drops unknown cards and gear', () => {
    const r = newRun('enforcer', 0)
    const old = { ...r, deck: [...r.deck, { id: 'no_such_card', uid: 'x' }], gear: [...r.gear, 'no_such_gear'] }
    delete old.seenEvents
    delete old.act
    const m = migrateRun(old)
    expect(m.act).toBe(1)
    expect(m.seenEvents).toEqual([])
    expect(m.deck.length).toBe(r.deck.length)
    expect(m.gear).toEqual(r.gear)
  })
  it('rejects broken or newer saves', () => {
    expect(migrateRun(null)).toBeNull()
    expect(migrateRun({ character: 'nobody' })).toBeNull()
    expect(migrateRun({ ...newRun('hustler', 0), version: 999 })).toBeNull()
  })
})
