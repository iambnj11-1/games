// Enemy brain. enemyStep() does ONE enemy action at a time so the screen can
// show each move and shot. Call it until it returns done: true.
import {
  living, moveOptions, reachable, moveBudget, shotInfo, coverAgainst,
  doMove, doShoot, doReload, doHide, startCrewTurn, roll,
} from './rules.js'

const expected = info => (info.hit / 100) * ((info.dmg[0] + info.dmg[1]) / 2)

function bestShot(s, u, from = u) {
  let best = null
  for (const t of living(s, 'crew')) {
    const info = shotInfo(s, u, t, from)
    if (!info) continue
    let score = expected(info)
    if (t.hp <= info.dmg[1]) score += 1.5 * (info.hit / 100) // likely knock-out
    if (!best || score > best.score) best = { target: t, info, score }
  }
  return best
}

// How good is standing on (x, y)? Cover from the crew, a decent shot, not flanked.
function tileScore(s, u, x, y) {
  const spot = { x, y }
  const crew = living(s, 'crew')
  let score = 0
  for (const c of crew) {
    const cov = coverAgainst(s, spot, c)
    score += cov === 'full' ? 3 : cov === 'half' ? 1.5 : -2.5
  }
  const shot = bestShot(s, u, spot)
  score += shot ? shot.score * 1.2 : -2
  const nearest = Math.min(...crew.map(c => Math.hypot(c.x - x, c.y - y)))
  if (nearest < 2) score -= 2 // too close for a shooter
  if (nearest > 7) score -= (nearest - 7) * 0.6
  return score
}

function meleeStep(s, u) {
  const crew = living(s, 'crew')
  const adj = crew.filter(c => Math.max(Math.abs(c.x - u.x), Math.abs(c.y - u.y)) <= 1)
  if (adj.length) {
    const t = adj.sort((a, b) => a.hp - b.hp)[0]
    return doShoot(s, u.id, t.id)
  }
  // Run at the closest crew member, ending next to them if possible.
  const { near, far } = moveOptions(s, u)
  const opts = [...near.values()].map(n => ({ ...n, ap: 1 }))
  if (!opts.length) return doHide(s, u.id)
  let best = null
  for (const o of opts) {
    const d = Math.min(...crew.map(c => Math.max(Math.abs(c.x - o.x), Math.abs(c.y - o.y))))
    const score = -d + (d <= 1 ? 5 : 0) + roll(s) * 0.3
    if (!best || score > best.score) best = { ...o, score }
  }
  // If one move can't reach anyone, use the full dash.
  if (best.score < 4 && u.ap >= 2 && far.size) {
    for (const o of far.values()) {
      const d = Math.min(...crew.map(c => Math.max(Math.abs(c.x - o.x), Math.abs(c.y - o.y))))
      if (-d > best.score) best = { ...o, score: -d }
    }
  }
  return doMove(s, u.id, best.x, best.y)
}

function rangedStep(s, u) {
  if (u.ammo <= 0) return doReload(s, u.id)
  const here = bestShot(s, u)
  // Last action: shoot if it's worth it, otherwise hide.
  if (u.ap === 1) {
    if (here && here.info.hit >= 20) return doShoot(s, u.id, here.target.id)
    if (u.ammo < u.maxAmmo) return doReload(s, u.id)
    return doHide(s, u.id)
  }
  // Two actions: maybe find better cover first.
  const hereScore = tileScore(s, u, u.x, u.y)
  const opts = reachable(s, u, moveBudget(u, 1))
  let best = null
  for (const o of opts.values()) {
    if (o.x === u.x && o.y === u.y) continue
    const score = tileScore(s, u, o.x, o.y) + roll(s) * 0.5
    if (!best || score > best.score) best = { ...o, score }
  }
  const coverHere = living(s, 'crew').some(c => coverAgainst(s, u, c))
  if (here && here.info.hit >= 55 && coverHere) return doShoot(s, u.id, here.target.id)
  if (best && best.score > hereScore + 1) return doMove(s, u.id, best.x, best.y)
  if (here) return doShoot(s, u.id, here.target.id)
  if (best) return doMove(s, u.id, best.x, best.y)
  return doHide(s, u.id)
}

export function enemyStep(s) {
  if (s.phase !== 'enemy') return { state: s, events: [], done: true }
  const u = living(s, 'enemy').find(e => e.ap > 0)
  if (!u) return { state: startCrewTurn(s), events: [{ type: 'turn' }], done: true }
  const r = u.melee ? meleeStep(s, u) : rangedStep(s, u)
  // Safety: if nothing happened, end that unit's actions.
  if (r.state === s) {
    const st = structuredClone(s)
    st.units.find(x => x.id === u.id).ap = 0
    return { state: st, events: [], done: false, actor: u.id }
  }
  const done = r.state.phase === 'won' || r.state.phase === 'lost'
  return { ...r, done, actor: u.id }
}
