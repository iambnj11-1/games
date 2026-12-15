// Mini golf with a friend, for the online room server (worker/table.js).
// Both balls are on the same hole and players take turns. The player who putts runs
// the ball on their own page and sends where it stopped; the other page replays the
// same putt (same fixed-step physics) and then snaps to that spot.
// Moves: { type: 'shot', vx, vy, x, y, sunk, water }
// Players alternate putts, and
// a player whose ball is in the cup is skipped. A hole is picked up at MAX strokes.

export const PARS = [2, 3, 2, 3, 2, 3, 2, 3, 3]
export const TEES = [[150, 380], [90, 385], [150, 390], [80, 395], [150, 400], [80, 395], [150, 405], [80, 390], [150, 400]]
export const MAX = 10
const clone = x => JSON.parse(JSON.stringify(x))
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi

export function init(starter = 0) {
  const s = { hole: 0, cards: [[], []], first: starter, shotId: 0, last: null, lastHole: null, over: null }
  startHole(s, starter)
  return s
}
function startHole(s, first) {
  const t = TEES[s.hole]
  s.balls = [{ x: t[0], y: t[1] }, { x: t[0], y: t[1] }]
  s.cur = [0, 0]; s.in = [false, false]; s.turn = first; s.first = first
}

export function act(s, seat, m) {
  if (!m || typeof m !== 'object' || (seat !== 0 && seat !== 1) || s.over) return null
  if (m.type !== 'shot' || s.turn !== seat || s.in[seat]) return null
  if (!num(m.vx, -700, 700) || !num(m.vy, -700, 700) || !num(m.x, 0, 300) || !num(m.y, 0, 460)) return null
  const n = clone(s)
  const from = { ...n.balls[seat] }
  n.cur[seat] += 1 + (m.water ? 1 : 0)
  n.balls[seat] = { x: m.x, y: m.y }
  if (m.sunk) n.in[seat] = true
  if (!n.in[seat] && n.cur[seat] >= MAX) { n.in[seat] = true; n.cur[seat] = MAX } // pick up
  n.last = { id: ++n.shotId, seat, from, vx: m.vx, vy: m.vy, to: { x: m.x, y: m.y }, sunk: !!m.sunk, water: !!m.water, picked: !m.sunk && n.in[seat] }
  if (n.in[0] && n.in[1]) {
    n.cards[0].push(n.cur[0]); n.cards[1].push(n.cur[1])
    n.lastHole = { hole: n.hole, strokes: n.cur.slice() }
    const tot = n.cards.map(c => c.reduce((a, b) => a + b, 0))
    if (n.hole === PARS.length - 1) {
      n.over = tot[0] === tot[1] ? { draw: true } : { winner: tot[0] < tot[1] ? 0 : 1 }
      n.turn = -1
    } else {
      n.hole++
      // the better score on the last hole putts first; a tie keeps taking turns
      const next = n.cur[0] === n.cur[1] ? 1 - n.first : n.cur[0] < n.cur[1] ? 0 : 1
      startHole(n, next)
    }
  } else n.turn = n.in[1 - seat] ? seat : 1 - seat
  return n
}

export const tableGame = {
  name: 'Mini Golf',
  init,
  legal: () => [],
  find: (s, seat, m) => (act(s, seat, m) ? m : null),
  apply: (s, m, seat) => act(s, seat, m),
}
