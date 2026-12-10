import { describe, it, expect } from 'vitest'
import { MISSIONS } from '../src/game/data.js'
import {
  newBattle, moveOptions, doMove, doShoot, doReload, doHide, shotInfo, coverAgainst,
  hasLOS, endCrewTurn, living,
} from '../src/game/rules.js'
import { enemyStep } from '../src/game/ai.js'
import { newCampaign, launch, finishBattle, buy } from '../src/game/campaign.js'

// Small custom map for exact checks.
function arena(rows, seed = 1) {
  const s = newBattle(0, newCampaign().crew, {}, seed)
  const units = []
  const map = rows.map((row, y) => [...row].map((ch, x) => {
    const u = { M: 'mack', g: 'goon1', x: 'bat1' }[ch] && s.units.find(u => u.id === { M: 'mack', g: 'goon1', x: 'bat1' }[ch])
    if (u) { units.push({ ...u, x, y }); return '.' }
    return ch
  }).join(''))
  return { ...s, map, w: map[0].length, h: map.length, units }
}
const bat = { id: 'bat1', side: 'enemy', kind: 'bat', name: 'Bat', hp: 8, maxHp: 8, aim: 85, mob: 6, dmg: [3, 5], ammo: 0, maxAmmo: 0, armor: 0, melee: true, ap: 2, hidden: false, alive: true, kills: 0 }

describe('maps', () => {
  it('every mission has 3 crew starts and enemies, and rows the same width', () => {
    MISSIONS.forEach((m, i) => {
      expect(new Set(m.map.map(r => r.length)).size).toBe(1)
      const b = newBattle(i, newCampaign().crew)
      expect(living(b, 'crew')).toHaveLength(3)
      expect(living(b, 'enemy').length).toBeGreaterThanOrEqual(4)
    })
  })
  it('boss mission has the boss', () => {
    const b = newBattle(3, newCampaign().crew)
    expect(b.units.some(u => u.boss)).toBe(true)
  })
})

describe('cover and hit chance', () => {
  const s = arena([
    '.....',
    '..g..',
    '..h..',
    '.....',
    '..M..',
  ])
  const mack = s.units.find(u => u.id === 'mack')
  const goon = s.units.find(u => u.id === 'goon1')
  it('crate between gives half cover', () => {
    expect(coverAgainst(s, goon, mack)).toBe('half')
    const info = shotInfo(s, mack, goon)
    expect(info.cover).toBe('half')
    expect(info.flanked).toBe(false)
    expect(info.hit).toBe(65 - 20)
  })
  it('from the side the goon is flanked and crit goes up', () => {
    const side = { ...mack, x: 0, y: 1 }
    const info = shotInfo(s, side, goon)
    expect(info.flanked).toBe(true)
    expect(info.crit).toBe(50)
  })
  it('hiding lowers hit chance and stops crits', () => {
    const hidden = { ...goon, hidden: true }
    const info = shotInfo(s, mack, hidden)
    expect(info.hit).toBe(65 - 20 - 20)
    expect(info.crit).toBe(0)
  })
})

describe('line of sight', () => {
  it('a wall in the middle blocks the shot', () => {
    const s = arena([
      'g....',
      '.....',
      '..#..',
      '.....',
      '....M',
    ])
    const [mack, goon] = ['mack', 'goon1'].map(id => s.units.find(u => u.id === id))
    expect(hasLOS(s, mack, goon)).toBe(false)
  })
  it('a wall right next to the target is cover, not a block', () => {
    const s = arena([
      '..g..',
      '..#..',
      '.....',
      '.....',
      '..M..',
    ])
    const [mack, goon] = ['mack', 'goon1'].map(id => s.units.find(u => u.id === id))
    expect(hasLOS(s, mack, goon)).toBe(true)
    expect(shotInfo(s, mack, goon).cover).toBe('full')
  })
})

describe('actions', () => {
  it('move costs 1 action for the blue range, 2 for the dash', () => {
    const s = newBattle(0, newCampaign().crew, {}, 5)
    const mack = s.units.find(u => u.id === 'mack')
    const { near, far } = moveOptions(s, mack)
    const [nk] = near.keys(), [fk] = far.keys()
    const a = doMove(s, 'mack', ...nk.split(',').map(Number)).state
    expect(a.units.find(u => u.id === 'mack').ap).toBe(1)
    const b = doMove(s, 'mack', ...fk.split(',').map(Number)).state
    expect(b.units.find(u => u.id === 'mack').ap).toBe(0)
  })
  it('shooting uses ammo and ends the turn; reload refills', () => {
    const s = arena(['..g..', '.....', '..M..'])
    const r = doShoot(s, 'mack', 'goon1')
    const m = r.state.units.find(u => u.id === 'mack')
    expect(m.ap).toBe(0)
    expect(m.ammo).toBe(2)
    expect(r.events[0].type).toBe('shot')
    m.ap = 2
    const r2 = doReload(r.state, 'mack')
    expect(r2.state.units.find(u => u.id === 'mack').ammo).toBe(3)
  })
  it('hide ends the turn', () => {
    const s = newBattle(0, newCampaign().crew)
    const r = doHide(s, 'zay')
    const z = r.state.units.find(u => u.id === 'zay')
    expect(z.hidden).toBe(true)
    expect(z.ap).toBe(0)
  })
  it('same seed, same result (no re-rolling by reloading)', () => {
    const s = arena(['..g..', '.....', '..M..'], 42)
    expect(doShoot(s, 'mack', 'goon1').events).toEqual(doShoot(s, 'mack', 'goon1').events)
  })
})

describe('enemy turn', () => {
  it('enemies act and the turn comes back to the crew', () => {
    let s = endCrewTurn(newBattle(1, newCampaign().crew, {}, 7))
    let steps = 0, r
    do { r = enemyStep(s); s = r.state; steps++ } while (!r.done && steps < 100)
    expect(steps).toBeLessThan(100)
    expect(['crew', 'lost']).toContain(s.phase)
  })
  it('bat swinger runs at you and swings when close', () => {
    const s0 = arena(['.....', '..M..', '.....', '.....', '.....'])
    const s = { ...s0, phase: 'enemy', units: [...s0.units, { ...bat, x: 2, y: 4 }] }
    let r = enemyStep(s)
    expect(r.events[0].type).toBe('move')
    r = enemyStep(r.state)
    expect(r.events[0].type).toBe('shot')
  })
  it('whole battles finish when both sides fight it out', () => {
    for (let seed = 1; seed <= 15; seed++) {
      let s = newBattle(seed % 4, newCampaign().crew, {}, seed)
      for (let i = 0; i < 2000 && (s.phase === 'crew' || s.phase === 'enemy'); i++) {
        if (s.phase === 'enemy') { s = enemyStep(s).state; continue }
        // Dumb player: let the AI brain play the crew by swapping sides.
        const flip = st => ({ ...st, units: st.units.map(u => ({ ...u, side: u.side === 'crew' ? 'enemy' : 'crew' })), phase: ({ crew: 'enemy', enemy: 'crew', won: 'lost', lost: 'won' })[st.phase] })
        const r = enemyStep(flip(s))
        s = flip(r.state)
      }
      expect(['won', 'lost']).toContain(s.phase)
    }
  })
})

describe('campaign', () => {
  it('downed crew are gone for good and go to the memorial list', () => {
    let c = launch(newCampaign())
    c.battle.units.find(u => u.id === 'zay').alive = false
    c.battle.units.filter(u => u.side === 'enemy').forEach(u => { u.alive = false })
    c.battle.phase = 'won'
    const r = finishBattle(c)
    expect(r.fallen.map(f => f.id)).toEqual(['zay'])
    expect(r.campaign.crew.find(m => m.id === 'zay').alive).toBe(false)
    expect(r.campaign.mission).toBe(1)
    expect(r.campaign.cash).toBe(300 + 400)
    const next = launch(r.campaign)
    expect(next.battle.units.some(u => u.id === 'zay')).toBe(false)
  })
  it('losing everyone ends the campaign', () => {
    const c = launch(newCampaign())
    c.battle.units.filter(u => u.side === 'crew').forEach(u => { u.alive = false })
    c.battle.phase = 'lost'
    expect(finishBattle(c).campaign.over).toBe('lost')
  })
  it('upgrades cost cash and change stats', () => {
    let c = { ...newCampaign(), cash: 1000 }
    c = buy(c, 'vests')
    expect(c.cash).toBe(600)
    const b = launch(c).battle
    expect(b.units.find(u => u.id === 'mack').maxHp).toBe(12)
  })
})
