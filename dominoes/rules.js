// Dominoes rules, shared by the solo game (index.html) and, later, the online room.
// Pure functions on a plain JSON state, so the same rules can run on the server.
//
// Seats are 0 and 1. A tile is [a, b]. Double-six set, 7 tiles each.
// Modes:
//   classic: match an open end. First to empty their hand wins the round and scores
//            the pips left in the other hand. Play to the target score.
//   fives:   "All Fives". After every play, add up the open ends. If the total is a
//            multiple of 5 (5, 10, 15, 20...) you score it. A double on an end counts
//            both halves. The first double played is the spinner: once both its sides
//            are covered you can also play off its top and bottom. Going out scores the
//            other hand's pips, rounded to the nearest 5. First to the target wins.

export const MODES = {
  classic: { name: 'Classic', targets: [50, 100, 150], def: 100 },
  fives: { name: 'Fives', targets: [100, 150, 250], def: 150 },
}

export const isDouble = t => t[0] === t[1]
export const pips = t => t[0] + t[1]
export const total = h => h.reduce((s, t) => s + pips(t), 0)
export const same = (a, b) => (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0])
export const round5 = n => Math.round(n / 5) * 5

function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

// A whole new game (scores at 0).
export function newGame(mode = 'classic', target = MODES[mode].def, starter = 0, rnd = Math.random) {
  return deal({ mode, target, scores: [0, 0], over: null }, starter, rnd)
}

// Deal a new round, keeping mode, target and scores.
export function deal(s, starter = 0, rnd = Math.random) {
  const all = []
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) all.push([a, b])
  shuffle(all, rnd)
  const hands = [all.splice(0, 7), all.splice(0, 7)]
  for (const h of hands) h.sort((x, y) => pips(x) - pips(y))
  return {
    mode: s.mode, target: s.target, scores: s.scores.slice(),
    hands, bone: all, line: [], up: [], down: [], spin: null, leftN: 0,
    turn: starter, starter, passes: 0, last: null, over: null, gameOver: null,
  }
}

const spinIndex = s => (s.spin === null ? -1 : s.line.findIndex(t => t[0] === s.spin && t[1] === s.spin))

// The open ends: { side, v, tile } where tile is the tile sitting on that end (null for an
// empty spinner arm). side is 'L', 'R', 'U' or 'D'.
export function ends(s) {
  if (!s.line.length) return []
  const L = s.line[0], R = s.line[s.line.length - 1]
  const out = [{ side: 'L', v: L[0], tile: L }, { side: 'R', v: R[1], tile: R }]
  const i = spinIndex(s)
  if (i > 0 && i < s.line.length - 1) {
    out.push({ side: 'U', v: s.up.length ? s.up[s.up.length - 1][1] : s.spin, tile: s.up.length ? s.up[s.up.length - 1] : null })
    out.push({ side: 'D', v: s.down.length ? s.down[s.down.length - 1][1] : s.spin, tile: s.down.length ? s.down[s.down.length - 1] : null })
  }
  return out
}

// What the open ends add up to (the number Fives scores on).
export function endSum(s) {
  if (!s.line.length) return 0
  if (s.line.length === 1 && !s.up.length && !s.down.length) return pips(s.line[0])
  let n = 0
  for (const e of ends(s)) if (e.tile) n += isDouble(e.tile) ? e.v * 2 : e.v
  return n
}

// Sides a tile can go on. On an empty table: ['R'].
export function sidesFor(s, t) {
  if (!s.line.length) return ['R']
  return ends(s).filter(e => t[0] === e.v || t[1] === e.v).map(e => e.side)
}

export const handOf = (s, seat) => s.hands[seat]
export const movesFor = (s, seat) => {
  const out = []
  for (const t of s.hands[seat]) for (const side of sidesFor(s, t)) out.push({ tile: t, side })
  return out
}

// Put a tile down without checking whose turn it is (used for previews too).
function lay(s, t, side) {
  t = t.slice()
  if (!s.line.length) s.line.push(t)
  else if (side === 'L') { const v = s.line[0][0]; if (t[1] !== v) t.reverse(); s.line.unshift(t); s.leftN = (s.leftN || 0) + 1 }
  else if (side === 'R') { const v = s.line[s.line.length - 1][1]; if (t[0] !== v) t.reverse(); s.line.push(t) }
  else {
    const arm = side === 'U' ? s.up : s.down
    const v = arm.length ? arm[arm.length - 1][1] : s.spin
    if (t[0] !== v) t.reverse(); arm.push(t)
  }
  if (s.mode === 'fives' && s.spin === null && isDouble(t) && (side === 'L' || side === 'R')) s.spin = t[0]
  return t
}

const clone = s => JSON.parse(JSON.stringify(s))

// Points a play would score right away (Fives only; 0 in Classic).
export function previewPoints(s, t, side) {
  if (s.mode !== 'fives') return 0
  const n = clone(s); lay(n, t, side)
  const sum = endSum(n)
  return sum > 0 && sum % 5 === 0 ? sum : 0
}

// Can this seat act? Returns the legal choices for the page to show.
export function canAct(s, seat) {
  if (s.over || s.gameOver || s.turn !== seat) return { play: false, draw: false, pass: false }
  const any = movesFor(s, seat).length > 0
  return { play: any, draw: !any && s.bone.length > 0, pass: !any && !s.bone.length }
}

function checkTarget(n) {
  const [a, b] = n.scores
  if (a >= n.target || b >= n.target) n.gameOver = { winner: a === b ? null : a > b ? 0 : 1 }
}

// Apply an action { type: 'play', tile, side } | { type: 'draw' } | { type: 'pass' }.
// Returns the new state, or null if the action is not allowed.
export function act(s, seat, a) {
  const can = canAct(s, seat)
  const n = clone(s)
  if (a.type === 'play') {
    if (!can.play) return null
    const hand = n.hands[seat]
    const idx = hand.findIndex(t => same(t, a.tile))
    if (idx < 0 || !sidesFor(n, hand[idx]).includes(a.side)) return null
    const [t] = hand.splice(idx, 1)
    const placed = lay(n, t, a.side)
    let pts = 0
    if (n.mode === 'fives') { const sum = endSum(n); if (sum > 0 && sum % 5 === 0) pts = sum }
    n.scores[seat] += pts
    n.passes = 0
    n.last = { seat, type: 'play', tile: placed, side: a.side, pts, sum: endSum(n) }
    checkTarget(n)
    if (!n.gameOver && !hand.length) endRound(n, seat, 'domino')
    else if (!n.gameOver) n.turn = 1 - seat
    return n
  }
  if (a.type === 'draw') {
    if (!can.draw) return null
    const t = n.bone.pop()
    n.hands[seat].push(t)
    n.last = { seat, type: 'draw', tile: t }
    return n
  }
  if (a.type === 'pass') {
    if (!can.pass) return null
    n.passes++
    n.last = { seat, type: 'pass' }
    if (n.passes >= 2) {
      const [x, y] = [total(n.hands[0]), total(n.hands[1])]
      endRound(n, x < y ? 0 : y < x ? 1 : null, 'blocked')
    } else n.turn = 1 - seat
    return n
  }
  return null
}

function endRound(n, winner, how) {
  let pts = 0
  if (winner !== null) {
    const left = total(n.hands[1 - winner])
    pts = n.mode === 'fives' ? round5(left) : left
    n.scores[winner] += pts
  }
  n.over = { winner, how, pts, left: [total(n.hands[0]), total(n.hands[1])] }
  checkTarget(n)
}

// Next round after a round ends: the round winner starts (or the other player on a tie).
export function nextRound(s, rnd = Math.random) {
  if (s.gameOver) return newGame(s.mode, s.target, s.gameOver.winner === null ? 1 - s.starter : 1 - s.gameOver.winner, rnd)
  const w = s.over ? s.over.winner : null
  return deal(s, w === null ? 1 - s.starter : w, rnd)
}

// What one seat may see: the other hand and the boneyard become counts.
export function hide(s, seat) {
  const n = clone(s)
  const showAll = !!(s.over || s.gameOver)
  n.hands = n.hands.map((h, i) => (i === seat || showAll ? h : h.length))
  n.bone = n.bone.length
  if (n.last && n.last.type === 'draw' && n.last.seat !== seat) n.last = { seat: n.last.seat, type: 'draw' }
  return n
}

// Computer player: in Fives take the most points; else dump the heaviest tile.
// Doubles go first on ties, and it keeps ends that match more of its own tiles.
export function cpuMove(s, seat) {
  const moves = movesFor(s, seat)
  if (!moves.length) return null
  const hand = s.hands[seat]
  let best = null, bestScore = -Infinity
  for (const m of moves) {
    const pts = previewPoints(s, m.tile, m.side)
    const n = clone(s); lay(n, m.tile, m.side)
    const rest = hand.filter(t => !same(t, m.tile))
    const reach = rest.filter(t => sidesFor(n, t).length).length
    // what the other player could score next if we leave this board
    let danger = 0
    if (s.mode === 'fives') { const sum = endSum(n); for (const d of [1, 2, 3, 4, 5, 6]) if ((sum + d) % 5 === 0) danger = Math.max(danger, sum + d) }
    const score = pts * 10 + pips(m.tile) + (isDouble(m.tile) ? 2 : 0) + reach * 1.5 - danger * 0.4
    if (score > bestScore) { bestScore = score; best = m }
  }
  return best
}

// ---------- online room adapter ----------
// The room server (worker/table.js) wants init/find/apply/hide and a top-level
// { turn, over } where over means the whole game is finished. Rounds live inside `d`.
// Moves: { type: 'play', tile, side } | { type: 'draw' } | { type: 'pass' } | { type: 'next' }
// ('next' deals the next round once a round is over; either player can send it).
const wrapTable = d => ({ d, turn: d.turn, over: d.gameOver ? (d.gameOver.winner === null ? { draw: true } : { winner: d.gameOver.winner }) : null })
export function tableGame(mode, target) {
  return {
    name: `Dominoes ${MODES[mode].name}`,
    init: starter => wrapTable(newGame(mode, target, starter)),
    legal: () => [],
    find(s, seat, m) {
      if (!m || typeof m !== 'object') return null
      if (m.type === 'next') return s.d.over && !s.d.gameOver ? { type: 'next' } : null
      let a
      if (m.type === 'play') {
        if (!Array.isArray(m.tile) || !['L', 'R', 'U', 'D'].includes(m.side)) return null
        a = { type: 'play', tile: [m.tile[0] | 0, m.tile[1] | 0], side: m.side }
      } else if (m.type === 'draw' || m.type === 'pass') a = { type: m.type }
      else return null
      return act(s.d, seat, a) ? a : null
    },
    apply: (s, m, seat) => wrapTable(m.type === 'next' ? nextRound(s.d) : act(s.d, seat, m)),
    hide: (s, seat) => ({ ...s, d: hide(s.d, seat) }),
  }
}
