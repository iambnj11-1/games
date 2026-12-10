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
    expect(finishBattle({ ...c, cash: 0 }).campaign.over).toBe('lost')
  })
  it('upgrades cost cash and change stats', () => {
    let c = { ...newCampaign(), cash: 1000 }
    c = buy(c, 'vests')
    expect(c.cash).toBe(600)
    const b = launch(c).battle
    expect(b.units.find(u => u.id === 'mack').maxHp).toBe(12)
  })
})

// ---------- release 2 ----------
import { doOverwatch, doSkill, chargeTargets, startCrewTurn, crewUnit } from '../src/game/rules.js'
import { hire, toggleSquad, squadFor, layLow, migrate, isReady } from '../src/game/campaign.js'

describe('overwatch', () => {
  it('a crew member on overwatch shoots an enemy walking into view', () => {
    const s0 = arena(['.........', '....M....', '.........', '.........', '.........', '....g....'], 3)
    let s = doOverwatch(s0, 'mack').state
    expect(s.units.find(u => u.id === 'mack').overwatch).toBe(true)
    s = { ...s, phase: 'enemy' }
    const r = doMove(s, 'goon1', 4, 3)
    expect(r.events.some(e => e.type === 'shot' && e.watch)).toBe(true)
    const m = r.state.units.find(u => u.id === 'mack')
    expect(m.overwatch).toBe(false)
    expect(m.ammo).toBe(2)
  })
})

describe('skills', () => {
  const withRole = (s, id, role) => ({ ...s, units: s.units.map(u => (u.id === id ? { ...u, ...crewUnit({ id, name: u.name, role, leader: false, kills: 0 }), x: u.x, y: u.y } : u)) })
  it('Aim adds +20% to the next shot', () => {
    let s = withRole(arena(['..g..', '..h..', '.....', '.....', '..M..']), 'mack', 'Shooter')
    const before = shotInfo(s, s.units.find(u => u.id === 'mack'), s.units.find(u => u.id === 'goon1')).hit
    s = doSkill(s, 'mack').state
    const m = s.units.find(u => u.id === 'mack')
    expect(m.ap).toBe(1)
    expect(shotInfo(s, m, s.units.find(u => u.id === 'goon1')).hit).toBe(before + 20)
    expect(doSkill(s, 'mack').state).toBe(s) // on cooldown
  })
  it('Sprint gives an extra action, cooldown counts down each turn', () => {
    let s = withRole(arena(['..g..', '.....', '..M..']), 'mack', 'Runner')
    s = doSkill(s, 'mack').state
    expect(s.units.find(u => u.id === 'mack').ap).toBe(3)
    s = startCrewTurn({ ...s, phase: 'enemy' })
    expect(s.units.find(u => u.id === 'mack').cool).toBe(2)
  })
  it('Patch heals 4, twice per op', () => {
    let s = withRole(arena(['g....', '.....', '..M..']), 'mack', 'Fixer')
    s = { ...s, units: s.units.map(u => (u.id === 'mack' ? { ...u, hp: 1 } : u)) }
    s = doSkill(s, 'mack').state
    expect(s.units.find(u => u.id === 'mack').hp).toBe(5)
    expect(s.units.find(u => u.id === 'mack').uses).toBe(1)
  })
  it('Charge runs next to an enemy and hits, ignoring cover', () => {
    const s = withRole(arena(['..g..', '..h..', '.....', '.....', '..M..']), 'mack', 'Muscle')
    const c = chargeTargets(s, s.units.find(u => u.id === 'mack'))
    expect(c[0].info.hit).toBe(90)
    const r = doSkill(s, 'mack', 'goon1')
    const m = r.state.units.find(u => u.id === 'mack')
    expect(Math.max(Math.abs(m.x - 2), Math.abs(m.y - 0))).toBe(1)
    expect(m.ap).toBe(0)
    expect(r.events.at(-1).type).toBe('shot')
  })
})

describe('crew management', () => {
  it('hire a recruit of a chosen class', () => {
    let c = { ...newCampaign(), cash: 600 }
    c = hire(c, 'Shooter')
    expect(c.cash).toBe(350)
    expect(c.crew.at(-1).role).toBe('Shooter')
    const b = launch(toggleSquad(toggleSquad(c, 'zay'), c.crew.at(-1).id)).battle
    expect(b.units.some(u => u.role === 'Shooter')).toBe(true)
  })
  it('hurt crew sit out, then heal', () => {
    const c = launch(newCampaign())
    c.battle.units.find(u => u.id === 'mack').hp = 4
    c.battle.units.filter(u => u.side === 'enemy').forEach(u => { u.alive = false })
    c.battle.phase = 'won'
    let n = finishBattle(c).campaign
    const mack = n.crew.find(m => m.id === 'mack')
    expect(isReady(n, mack)).toBe(false)
    expect(squadFor(n).some(m => m.id === 'mack')).toBe(false)
    n = layLow(layLow(n))
    expect(isReady(n, n.crew.find(m => m.id === 'mack'))).toBe(true)
  })
  it('losing the whole crew is only game over if you cannot hire', () => {
    const c = { ...launch(newCampaign()), cash: 300 }
    c.battle.units.filter(u => u.side === 'crew').forEach(u => { u.alive = false })
    c.battle.phase = 'lost'
    expect(finishBattle(c).campaign.over).toBe(null)
  })
  it('release 1 saves still load', () => {
    const old = { v: 1, day: 4, cash: 700, mission: 1, upgrades: {}, crew: [{ id: 'mack', alive: true, kills: 3, ops: 1 }, { id: 'dlo', alive: true, kills: 0, ops: 1 }, { id: 'zay', alive: false, kills: 1, ops: 1 }], battle: null, over: null }
    const c = migrate(old)
    expect(c.v).toBe(2)
    expect(c.crew[0].name).toBe('Mack')
    expect(c.squad).toEqual(['mack', 'dlo'])
    expect(launch(c).battle.units.find(u => u.id === 'mack').rank).toBe(1)
  })
})
