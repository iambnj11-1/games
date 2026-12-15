// Spades for the online room server (worker/table.js): two friends plus two computer
// players at one table of four. Mode 'team': the friends are partners (they sit across).
// Mode 'vs': the friends play against each other, each with a computer partner.
// Positions go round the table 0..3; partners are 0+2 and 1+3. Seats are the two people.
// Moves: { type: 'bid', n } | { type: 'play', card: { s, r } } | { type: 'next' }
// Card: { s: 0 spades | 1 hearts | 2 diamonds | 3 clubs, r: 2-14 }

export const TARGET = 300
const clone = x => JSON.parse(JSON.stringify(x))
const order = s => [0, 1, 3, 2][s]
export const team = p => p % 2

export function cpuBid(h) {
  let n = 0
  const sp = h.filter(c => c.s === 0)
  for (const c of h) {
    if (c.s === 0) { if (c.r >= 12) n += 1; else if (c.r === 11 && sp.length >= 3) n += .7 }
    else { const len = h.filter(x => x.s === c.s).length; if (c.r === 14) n += len <= 5 ? 1 : .7; else if (c.r === 13 && len >= 2 && len <= 4) n += .6 }
  }
  n += Math.max(0, sp.length - 3) * .8
  for (let s = 1; s < 4; s++) { const len = h.filter(c => c.s === s).length; if (len <= 1 && sp.length >= 2) n += len === 0 ? 1 : .5 }
  return Math.max(1, Math.min(13, Math.round(n)))
}
export function legal(h, trick, broken) {
  if (trick.length) { const lead = trick[0].c.s; const f = h.filter(c => c.s === lead); return f.length ? f : h }
  const non = h.filter(c => c.s !== 0)
  return broken || !non.length ? h : non
}
export function winning(t) {
  let w = t[0]
  for (const x of t.slice(1)) {
    if (x.c.s === w.c.s && x.c.r > w.c.r) w = x
    else if (x.c.s === 0 && w.c.s !== 0) w = x
  }
  return w
}
function cpuPlay(s, p) {
  const L = legal(s.hands[p], s.trick, s.broken).slice().sort((a, b) => a.r - b.r)
  const low = arr => arr.slice().sort((a, b) => (a.s === 0) - (b.s === 0) || a.r - b.r)[0]
  const trick = s.trick
  if (!trick.length) {
    const aces = L.filter(c => c.s !== 0 && c.r === 14)
    if (aces.length) return aces[0]
    const need = s.bids[p] + s.bids[(p + 2) % 4] - s.tricks[p] - s.tricks[(p + 2) % 4]
    if (need > 0 && s.broken) { const sp = L.filter(c => c.s === 0 && c.r >= 13); if (sp.length) return sp[sp.length - 1] }
    return low(L)
  }
  const w = winning(trick), partnerWins = team(w.p) === team(p)
  const beats = L.filter(c => winning([...trick, { p, c }]).p === p)
  if (partnerWins && (trick.length === 3 || w.c.r >= 13 || w.c.s === 0)) return low(L)
  if (beats.length) {
    if (trick.length === 3) return beats.sort((a, b) => (a.s === 0) - (b.s === 0) || a.r - b.r)[0]
    const sameSuit = beats.filter(c => c.s === trick[0].c.s)
    if (sameSuit.length) return sameSuit[sameSuit.length - 1].r >= 13 ? sameSuit[sameSuit.length - 1] : sameSuit[0]
    return beats.sort((a, b) => a.r - b.r)[0]
  }
  return low(L)
}

export function init(mode, starter = 0) {
  const s = { mode, pos: mode === 'team' ? [0, 2] : [0, 1], score: [0, 0], bags: [0, 0], dealer: starter === 0 ? 3 : 0, handNo: 0, over: null }
  deal(s)
  return s
}
const seatAt = (s, p) => s.pos.indexOf(p) // -1 for a computer player

function deal(s) {
  const deck = []; for (let su = 0; su < 4; su++) for (let r = 2; r <= 14; r++) deck.push({ s: su, r })
  for (let i = 51; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]] }
  s.hands = [0, 1, 2, 3].map(p => deck.slice(p * 13, p * 13 + 13).sort((a, b) => (a.s === b.s ? a.r - b.r : order(a.s) - order(b.s))))
  s.bids = [null, null, null, null]; s.tricks = [0, 0, 0, 0]; s.trick = []; s.lastTrick = null; s.broken = false
  s.dealer = (s.dealer + 1) % 4; s.at = (s.dealer + 1) % 4; s.phase = 'bid'; s.ready = [false, false]; s.summary = null
  s.handNo++
  run(s)
}

// Let the computer players act until it is a person's turn (or the hand ends).
function run(s) {
  for (let guard = 0; guard < 80; guard++) {
    if (s.phase === 'bid') {
      if (s.bids.every(b => b !== null)) { s.phase = 'play'; s.at = (s.dealer + 1) % 4; continue }
      if (seatAt(s, s.at) >= 0) break
      s.bids[s.at] = cpuBid(s.hands[s.at]); s.at = (s.at + 1) % 4; continue
    }
    if (s.phase === 'play') {
      if (s.trick.length === 4) {
        const w = winning(s.trick)
        s.tricks[w.p]++; s.lastTrick = { cards: s.trick, winner: w.p, n: s.tricks.reduce((a, b) => a + b, 0) }
        s.trick = []; s.at = w.p
        if (!s.hands[0].length) { endHand(s); break }
        continue
      }
      if (seatAt(s, s.at) >= 0) break
      playCard(s, s.at, cpuPlay(s, s.at)); continue
    }
    break
  }
  s.turn = s.phase === 'done' ? -1 : seatAt(s, s.at)
}
function playCard(s, p, c) {
  s.hands[p] = s.hands[p].filter(x => !(x.s === c.s && x.r === c.r))
  if (c.s === 0) s.broken = true
  s.trick.push({ p, c: { s: c.s, r: c.r } }); s.at = (s.at + 1) % 4
}
function endHand(s) {
  const lines = []
  for (const t of [0, 1]) {
    const bid = s.bids[t] + s.bids[t + 2], got = s.tricks[t] + s.tricks[t + 2]
    let pts
    if (got >= bid) { const over = got - bid; pts = bid * 10 + over; s.bags[t] += over; if (s.bags[t] >= 10) { s.bags[t] -= 10; pts -= 100 } }
    else pts = -bid * 10
    s.score[t] += pts
    lines.push({ team: t, bid, got, pts })
  }
  s.summary = lines
  s.phase = 'done'
  if ((s.score[0] >= TARGET || s.score[1] >= TARGET) && s.score[0] !== s.score[1]) {
    const wt = s.score[0] > s.score[1] ? 0 : 1
    if (s.mode === 'team') s.over = { draw: true, team: wt } // both people are on the same side
    else s.over = { winner: s.pos.findIndex(p => team(p) === wt), team: wt }
  }
}

export function act(s, seat, m) {
  if (!m || typeof m !== 'object' || (seat !== 0 && seat !== 1) || s.over) return null
  const n = clone(s), p = n.pos[seat]
  if (m.type === 'next') {
    if (n.phase !== 'done' || n.ready[seat]) return null
    n.ready[seat] = true
    if (n.ready[0] && n.ready[1]) deal(n)
    return n
  }
  if (n.at !== p) return null
  if (m.type === 'bid') {
    const b = Math.floor(Number(m.n))
    if (n.phase !== 'bid' || n.bids[p] !== null || !(b >= 1 && b <= 13)) return null
    n.bids[p] = b; n.at = (p + 1) % 4
    run(n); return n
  }
  if (m.type === 'play') {
    if (n.phase !== 'play' || !m.card) return null
    const ok = legal(n.hands[p], n.trick, n.broken).find(c => c.s === m.card.s && c.r === m.card.r)
    if (!ok) return null
    playCard(n, p, ok)
    run(n); return n
  }
  return null
}

// A person sees their own cards; the other three hands become card counts.
export function hide(s, seat) {
  const n = clone(s), me = n.pos[seat]
  n.hands = n.hands.map((h, p) => (p === me ? h : h.length))
  return n
}

export const tableGame = mode => ({
  name: 'Spades',
  init: starter => init(mode, starter),
  legal: () => [],
  find: (s, seat, m) => (act(s, seat, m) ? m : null),
  apply: (s, m, seat) => act(s, seat, m),
  hide,
})
