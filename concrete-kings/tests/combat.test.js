import { beforeEach, describe, expect, it } from 'vitest'
import { setSeed } from '../src/game/rng.js'
import { createCombat, playCard, endTurn, runEnemyTurn, attackDamage, intentPreview, HAND_SIZE } from '../src/game/combat.js'
import { newRun } from '../src/game/run.js'
import { makeCard, CARDS, cardInfo } from '../src/data/cards.js'

function runWith(deckIds, extra = {}) {
  const run = newRun('enforcer')
  return { ...run, gear: [], deck: deckIds.map((id) => makeCard(id)), ...extra }
}

beforeEach(() => setSeed(42))

describe('combat basics', () => {
  it('starts with 3 Hustle and a full hand', () => {
    const s = createCombat(runWith(Array(10).fill('cheap_shot')), ['goon'])
    expect(s.player.hustle).toBe(3)
    expect(s.hand).toHaveLength(HAND_SIZE)
    expect(s.draw).toHaveLength(5)
  })

  it('attacks deal damage and spend Hustle', () => {
    const s = createCombat(runWith(Array(10).fill('cheap_shot')), ['goon'])
    const hp = s.enemies[0].hp
    const s2 = playCard(s, s.hand[0].uid)
    expect(s2.enemies[0].hp).toBe(hp - 6)
    expect(s2.player.hustle).toBe(2)
    expect(s2.discard).toHaveLength(1)
    expect(s.enemies[0].hp).toBe(hp) // old state untouched
  })

  it('cannot play cards without enough Hustle', () => {
    let s = createCombat(runWith(Array(10).fill('cheap_shot')), ['goon'])
    for (let i = 0; i < 3; i++) s = playCard(s, s.hand[0].uid)
    const before = s
    s = playCard(s, s.hand[0].uid)
    expect(s).toBe(before)
  })

  it('cover absorbs enemy attacks', () => {
    let s = createCombat(runWith(Array(10).fill('lay_low')), ['corner_boy'])
    s = playCard(s, s.hand[0].uid)
    expect(s.player.cover).toBe(5)
    const intent = intentPreview(s, s.enemies[0])
    const incoming = intent.filter((i) => i.kind === 'attack').reduce((t, i) => t + i.value * i.hits, 0)
    const hp = s.player.hp
    s = runEnemyTurn(endTurn(s))
    expect(s.player.hp).toBe(hp - Math.max(0, incoming - 5))
    expect(s.player.cover).toBe(0) // resets on your new turn
  })

  it('reshuffles the discard pile when the draw pile runs out', () => {
    let s = createCombat(runWith(Array(7).fill('lay_low')), ['corner_boy'])
    s = runEnemyTurn(endTurn(s))
    expect(s.hand).toHaveLength(5)
    expect(s.draw.length + s.discard.length + s.hand.length).toBe(7)
  })

  it('wins when every enemy is down', () => {
    let s = createCombat(runWith(Array(10).fill('all_in')), ['lookout_kid'])
    s = playCard(s, s.hand[0].uid)
    expect(s.phase).toBe('won')
  })
})

describe('statuses', () => {
  it('Exposed adds 50% and Shook removes 25%', () => {
    expect(attackDamage(10, { st: {} }, { st: { exposed: 1 } })).toBe(15)
    expect(attackDamage(10, { st: { shook: 1 } }, { st: {} })).toBe(7)
    expect(attackDamage(10, { st: { rep: 2 } }, { st: {} })).toBe(12)
  })

  it('Bleed ticks at the start of the enemy turn and goes down', () => {
    let s = createCombat(runWith(Array(10).fill('switchblade')), ['goon'])
    s = playCard(s, s.hand[0].uid)
    const e = s.enemies[0]
    expect(e.st.bleed).toBe(3)
    const hp = e.hp
    s = runEnemyTurn(endTurn(s))
    expect(s.enemies[0].hp).toBe(hp - 3)
    expect(s.enemies[0].st.bleed).toBe(2)
  })

  it('Drive-By hits every enemy', () => {
    let s = createCombat(runWith(Array(10).fill('drive_by')), ['goon', 'goon'])
    const hps = s.enemies.map((e) => e.hp)
    s = playCard(s, s.hand[0].uid)
    s.enemies.forEach((e, i) => expect(e.hp).toBe(hps[i] - 8))
  })

  it('targeted cards need a target when several enemies are alive', () => {
    const s = createCombat(runWith(Array(10).fill('cheap_shot')), ['goon', 'goon'])
    expect(playCard(s, s.hand[0].uid)).toBe(s)
    const s2 = playCard(s, s.hand[0].uid, s.enemies[1].uid)
    expect(s2.enemies[1].hp).toBe(s.enemies[1].hp - 6)
  })
})

describe('boss', () => {
  it('the Kingpin summons backup and the crew scatters when he falls', () => {
    let s = createCombat(runWith(Array(10).fill('lay_low')), ['kingpin'], 'boss')
    s = runEnemyTurn(endTurn(s))
    expect(s.enemies.length).toBe(2)
    s.enemies[0].hp = 1
    s.enemies[0].cover = 0
    s.hand = [makeCard('cheap_shot')]
    s = playCard(s, s.hand[0].uid, s.enemies[0].uid)
    expect(s.phase).toBe('won')
  })
})

describe('card data', () => {
  it('every card builds valid text and effects, normal and upgraded', () => {
    for (const id of Object.keys(CARDS)) {
      for (const up of [false, true]) {
        const info = cardInfo({ id, up, uid: 'x' })
        expect(typeof info.text(info.v, up)).toBe('string')
        expect(info.text(info.v, up)).not.toMatch(/undefined|NaN/)
        expect(Array.isArray(info.play(info.v))).toBe(true)
      }
    }
  })
})

describe('Act 2/3 keywords', () => {
  const run = (ids, act = 1) => ({ hp: 80, maxHp: 80, cash: 0, gear: [], heat: 0, act, deck: ids.map((id, i) => ({ id, uid: `k${i}`, up: false })) })

  it('Stash cards stay in hand at end of turn', () => {
    let s = createCombat(run(['iron_will', 'cheap_shot', 'cheap_shot', 'cheap_shot', 'cheap_shot', 'cheap_shot']), ['dockhand'])
    s = runEnemyTurn(endTurn(s))
    expect(s.hand.some((c) => c.id === 'iron_will')).toBe(true)
  })

  it('Marked adds 5 to the next hit, then wears off by 1', () => {
    let s = createCombat(run(['cheap_shot', 'cheap_shot', 'cheap_shot', 'cheap_shot', 'cheap_shot']), ['dockhand'])
    s.enemies[0].st.marked = 1
    const before = s.enemies[0].hp
    s = playCard(s, s.hand[0].uid, s.enemies[0].uid)
    expect(before - s.enemies[0].hp).toBe(11)
    expect(s.enemies[0].st.marked).toBe(0)
  })

  it('Evidence builds each turn in Act 3 and doubles an attack at 5', () => {
    let s = createCombat(run(['cheap_shot', 'cheap_shot', 'cheap_shot', 'cheap_shot', 'cheap_shot'], 3), ['security_guard'])
    expect(s.player.st.evidence).toBe(1)
    s.player.st.evidence = 5
    const before = s.enemies[0].hp
    s = playCard(s, s.hand[0].uid, s.enemies[0].uid)
    expect(before - s.enemies[0].hp).toBe(12)
    expect(s.player.st.evidence).toBe(0)
  })
})

describe('junk cards', () => {
  const run = (ids) => ({ hp: 80, maxHp: 80, cash: 50, gear: [], heat: 0, act: 1, deck: ids.map((id, i) => ({ id, uid: `j${i}`, up: false })) })

  it('Unplayable junk cannot be played', () => {
    const s = createCombat(run(['dead_weight', 'dead_weight', 'dead_weight', 'dead_weight', 'dead_weight']), ['corner_boy'])
    expect(playCard(s, s.hand[0].uid)).toBe(s)
  })

  it('Injury and Debt cost you if they are in hand at end of turn', () => {
    let s = createCombat(run(['injury', 'debt', 'dead_weight', 'dead_weight', 'dead_weight']), ['corner_boy'])
    s = endTurn(s)
    expect(s.player.hp).toBe(78)
    expect(s.cashDelta).toBe(-8)
  })

  it('Wanted Poster leaves you Exposed for the enemy turn', () => {
    let s = createCombat(run(['wanted_poster', 'dead_weight', 'dead_weight', 'dead_weight', 'dead_weight']), ['corner_boy'])
    s = endTurn(s)
    expect(s.player.st.exposed).toBe(1)
  })

  it('Snitch can be paid off with 1 Hustle and burns', () => {
    let s = createCombat(run(['snitch', 'dead_weight', 'dead_weight', 'dead_weight', 'dead_weight']), ['corner_boy'])
    const sn = s.hand.find((c) => c.id === 'snitch')
    s = playCard(s, sn.uid)
    expect(s.exhaust.some((c) => c.id === 'snitch')).toBe(true)
    expect(endTurn(s).player.hp).toBe(80)
  })

  it('Loan Shark adds a Debt to your discard pile for that fight', () => {
    let s = createCombat(run(['cheap_shot', 'cheap_shot', 'cheap_shot', 'cheap_shot', 'cheap_shot']), ['loan_shark'])
    s = runEnemyTurn(endTurn(s)) // Collect
    s = runEnemyTurn(endTurn(s)) // Interest
    expect([...s.discard, ...s.draw, ...s.hand].some((c) => c.id === 'debt' && c.temp)).toBe(true)
  })
})
