// Rules for the online board games. Used by both the room server (worker/table.js)
// and the page (online/app.js), so a move is checked the same way on both sides.
// Seats are 0 and 1. state.turn is the seat whose move it is.
// state.over is null while playing, else { winner: seat } or { draw: true }.
// Each game has init(starter), legal(state), apply(state, move, seat). Optional:
//   find(state, seat, move) -> the checked move, or null if it is not allowed
//                              (default: it must be your turn and the move must be in legal())
//   hide(state, seat)       -> what that seat may see (Sea Battle hides the other fleet)

const key = m => JSON.stringify(m)
export const sameMove = (a, b) => key(a) === key(b)

// ---------- Connect Four ----------
// b: 42 cells, row 0 on top, -1 empty, else the seat that dropped it.
const C4 = {
  name: 'Connect Four',
  init(starter) { return { b: Array(42).fill(-1), turn: starter, last: null, over: null, line: null } },
  legal(s) { if (s.over) return []; const out = []; for (let c = 0; c < 7; c++) if (s.b[c] === -1) out.push({ col: c }); return out },
  apply(s, m) {
    const b = s.b.slice(); let r = 5
    while (r >= 0 && b[r * 7 + m.col] !== -1) r--
    const i = r * 7 + m.col; b[i] = s.turn
    const n = { ...s, b, last: i, turn: 1 - s.turn }
    const line = c4Line(b, r, m.col, s.turn)
    if (line) { n.over = { winner: s.turn }; n.line = line }
    else if (b.every(x => x !== -1)) n.over = { draw: true }
    return n
  },
}
function c4Line(b, r, c, who) {
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const cells = [r * 7 + c]
    for (const sg of [1, -1]) {
      let rr = r + dr * sg, cc = c + dc * sg
      while (rr >= 0 && rr < 6 && cc >= 0 && cc < 7 && b[rr * 7 + cc] === who) { cells.push(rr * 7 + cc); rr += dr * sg; cc += dc * sg }
    }
    if (cells.length >= 4) return cells
  }
  return null
}

// ---------- Checkers ----------
// b: 64 squares, row 0 on top. null or { c: 'r'|'b', k: bool }. Red starts at the bottom and moves first.
// Jumps are required; a man that reaches the far row is crowned and its turn ends.
const on = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8
const dirs = p => p.k ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : p.c === 'r' ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]]
function jumpsFrom(bd, i, p, path, caps, out) {
  const r = i >> 3, c = i & 7; let found = false
  for (const [dr, dc] of dirs(p)) {
    const tr = r + 2 * dr, tc = c + 2 * dc
    if (!on(tr, tc)) continue
    const m = (r + dr) * 8 + c + dc, t = tr * 8 + tc
    if (bd[m] && bd[m].c !== p.c && !caps.includes(m) && !bd[t]) {
      found = true
      const crowned = !p.k && (tr === 0 || tr === 7)
      const nb = bd.slice(); nb[t] = nb[i]; nb[i] = null
      if (crowned) out.push({ path: [...path, t], caps: [...caps, m] })
      else jumpsFrom(nb, t, p, [...path, t], [...caps, m], out)
    }
  }
  if (!found && caps.length) out.push({ path, caps })
}
export function checkersMoves(bd, color) {
  const jumps = [], steps = []
  for (let i = 0; i < 64; i++) {
    const p = bd[i]; if (!p || p.c !== color) continue
    jumpsFrom(bd, i, p, [i], [], jumps)
    const r = i >> 3, c = i & 7
    for (const [dr, dc] of dirs(p)) { const tr = r + dr, tc = c + dc; if (on(tr, tc) && !bd[tr * 8 + tc]) steps.push({ path: [i, tr * 8 + tc], caps: [] }) }
  }
  return jumps.length ? jumps : steps
}
const CHECKERS = {
  name: 'Checkers',
  init(starter) {
    const b = Array(64).fill(null)
    for (let i = 0; i < 64; i++) { const r = i >> 3, c = i & 7; if ((r + c) % 2) { if (r < 3) b[i] = { c: 'b', k: false }; else if (r > 4) b[i] = { c: 'r', k: false } } }
    const colors = starter === 0 ? ['r', 'b'] : ['b', 'r']
    return { b, turn: starter, colors, last: null, quiet: 0, over: null }
  },
  legal(s) { return s.over ? [] : checkersMoves(s.b, s.colors[s.turn]) },
  apply(s, m) {
    const b = s.b.slice(), from = m.path[0], to = m.path[m.path.length - 1]
    const p = { ...b[from] }; b[from] = null
    for (const x of m.caps) b[x] = null
    let crowned = false
    if (!p.k && ((p.c === 'r' && to < 8) || (p.c === 'b' && to >= 56))) { p.k = true; crowned = true }
    b[to] = p
    const n = { ...s, b, last: m.path, turn: 1 - s.turn, quiet: m.caps.length || crowned ? 0 : s.quiet + 1 }
    if (!checkersMoves(b, s.colors[n.turn]).length) n.over = { winner: s.turn }
    else if (n.quiet >= 80) n.over = { draw: true } // 40 moves each with no jump or crowning
    return n
  },
}

// ---------- Tic-Tac-Toe ----------
// b: 9 cells, -1 empty, else the seat. The starter of each game plays X (state.x).
const LINES3 = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]
const TTT = {
  name: 'Tic-Tac-Toe',
  init(starter) { return { b: Array(9).fill(-1), turn: starter, x: starter, last: null, over: null, line: null } },
  legal(s) { if (s.over) return []; const out = []; for (let i = 0; i < 9; i++) if (s.b[i] === -1) out.push({ i }); return out },
  apply(s, m) {
    const b = s.b.slice(); b[m.i] = s.turn
    const n = { ...s, b, last: m.i, turn: 1 - s.turn }
    const line = LINES3.find(l => b[l[0]] === s.turn && b[l[1]] === s.turn && b[l[2]] === s.turn)
    if (line) { n.over = { winner: s.turn }; n.line = line }
    else if (b.every(x => x !== -1)) n.over = { draw: true }
    return n
  },
}

// ---------- Chess ----------
// b: 64 squares, index = rank*8 + file, rank 0 = black's back rank (top). 'K','Q'... white, lowercase black, '' empty.
// state.side is the color to move ('w'|'b'); state.colors[seat] is each seat's color. The starter plays white.
// A move is { from, to, promo? }; the page sends one, the room finds the full legal move that matches.
const isW = p => p && p === p.toUpperCase()
const pcol = p => !p ? null : isW(p) ? 'w' : 'b'
const rk = i => i >> 3, fl = i => i & 7
const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]
const KG = [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]
function chessAttacked(b, sq, by) {
  const r = rk(sq), f = fl(sq), pr = by === 'w' ? 1 : -1
  for (const df of [-1, 1]) { const rr = r + pr, ff = f + df; if (on(rr, ff) && b[rr * 8 + ff] === (by === 'w' ? 'P' : 'p')) return true }
  for (const [dr, df] of KN) { const rr = r + dr, ff = f + df; if (on(rr, ff) && b[rr * 8 + ff] === (by === 'w' ? 'N' : 'n')) return true }
  for (const [dr, df] of KG) { const rr = r + dr, ff = f + df; if (on(rr, ff) && b[rr * 8 + ff] === (by === 'w' ? 'K' : 'k')) return true }
  const slide = (ds, kinds) => {
    for (const [dr, df] of ds) {
      let rr = r + dr, ff = f + df
      while (on(rr, ff)) { const p = b[rr * 8 + ff]; if (p) { if (pcol(p) === by && kinds.includes(p.toLowerCase())) return true; break } rr += dr; ff += df }
    }
    return false
  }
  return slide(KG.slice(0, 4), 'bq') || slide(KG.slice(4), 'rq')
}
export const chessInCheck = (s, c) => { const k = s.b.indexOf(c === 'w' ? 'K' : 'k'); return k >= 0 && chessAttacked(s.b, k, c === 'w' ? 'b' : 'w') }
function chessPseudo(s) {
  const out = [], b = s.b, me = s.side, them = me === 'w' ? 'b' : 'w'
  for (let i = 0; i < 64; i++) {
    const p = b[i]; if (!p || pcol(p) !== me) continue
    const t = p.toLowerCase(), r = rk(i), f = fl(i)
    const add = (to, extra = {}) => out.push({ from: i, to, p, cap: b[to], ...extra })
    if (t === 'p') {
      const dir = me === 'w' ? -1 : 1, startR = me === 'w' ? 6 : 1, lastR = me === 'w' ? 0 : 7
      const push = (to, extra) => { if (rk(to) === lastR) for (const q of 'qrbn') add(to, { ...extra, promo: me === 'w' ? q.toUpperCase() : q }); else add(to, extra) }
      const one = (r + dir) * 8 + f
      if (on(r + dir, f) && !b[one]) { push(one); const two = (r + 2 * dir) * 8 + f; if (r === startR && !b[two]) add(two, { dbl: true }) }
      for (const df of [-1, 1]) {
        if (!on(r + dir, f + df)) continue
        const to = (r + dir) * 8 + f + df
        if (b[to] && pcol(b[to]) === them) push(to)
        else if (to === s.ep) add(to, { epCap: r * 8 + f + df, cap: me === 'w' ? 'p' : 'P' })
      }
    } else if (t === 'n' || t === 'k') {
      for (const [dr, df] of t === 'n' ? KN : KG) { const rr = r + dr, ff = f + df; if (!on(rr, ff)) continue; const to = rr * 8 + ff; if (!b[to] || pcol(b[to]) === them) add(to) }
      if (t === 'k') {
        const home = me === 'w' ? 60 : 4, K = me === 'w' ? 'K' : 'k', Q = me === 'w' ? 'Q' : 'q', R = me === 'w' ? 'R' : 'r'
        if (i === home && !chessAttacked(b, home, them)) {
          if (s.castle[K] && !b[home + 1] && !b[home + 2] && b[home + 3] === R && !chessAttacked(b, home + 1, them) && !chessAttacked(b, home + 2, them)) add(home + 2, { castle: 'k' })
          if (s.castle[Q] && !b[home - 1] && !b[home - 2] && !b[home - 3] && b[home - 4] === R && !chessAttacked(b, home - 1, them) && !chessAttacked(b, home - 2, them)) add(home - 2, { castle: 'q' })
        }
      }
    } else {
      const ds = t === 'b' ? KG.slice(0, 4) : t === 'r' ? KG.slice(4) : KG
      for (const [dr, df] of ds) {
        let rr = r + dr, ff = f + df
        while (on(rr, ff)) { const to = rr * 8 + ff; if (b[to]) { if (pcol(b[to]) === them) add(to); break } add(to); rr += dr; ff += df }
      }
    }
  }
  return out
}
function chessMake(s, m) {
  const b = s.b.slice(), castle = { ...s.castle }
  b[m.to] = m.promo || m.p; b[m.from] = ''
  if (m.epCap !== undefined) b[m.epCap] = ''
  if (m.castle === 'k') { b[m.from + 1] = b[m.from + 3]; b[m.from + 3] = '' }
  if (m.castle === 'q') { b[m.from - 1] = b[m.from - 4]; b[m.from - 4] = '' }
  if (m.p === 'K') castle.K = castle.Q = false
  if (m.p === 'k') castle.k = castle.q = false
  for (const [sq, k] of [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) if (m.from === sq || m.to === sq) castle[k] = false
  return {
    ...s, b, castle, side: s.side === 'w' ? 'b' : 'w', turn: 1 - s.turn, last: { from: m.from, to: m.to },
    ep: m.dbl ? (m.from + m.to) / 2 : -1, half: (m.p.toLowerCase() === 'p' || m.cap) ? 0 : s.half + 1,
    caps: m.cap ? [...s.caps, m.cap] : s.caps,
  }
}
export function chessMoves(s) { return chessPseudo(s).filter(m => !chessInCheck(chessMake(s, m), s.side)) }
const CHESS = {
  name: 'Chess',
  init(starter) {
    const b = Array(64).fill('')
    'rnbqkbnr'.split('').forEach((p, i) => { b[i] = p; b[56 + i] = p.toUpperCase(); b[8 + i] = 'p'; b[48 + i] = 'P' })
    return { b, side: 'w', turn: starter, colors: starter === 0 ? ['w', 'b'] : ['b', 'w'], castle: { K: true, Q: true, k: true, q: true }, ep: -1, half: 0, last: null, caps: [], seen: {}, check: false, over: null }
  },
  legal(s) { return s.over ? [] : chessMoves(s) },
  find(s, seat, m) {
    if (s.over || s.turn !== seat || !m || typeof m !== 'object') return null
    return chessMoves(s).find(x => x.from === m.from && x.to === m.to && (x.promo || '') === (m.promo || '')) || null
  },
  apply(s, m) {
    const n = chessMake(s, m)
    // Count each position (pieces + side + castling + en passant) for the three-times-repeated draw.
    const key = n.b.map(p => p || '.').join('') + n.side + Object.entries(n.castle).filter(e => e[1]).map(e => e[0]).join('') + n.ep
    n.seen = n.half === 0 ? { [key]: 1 } : { ...s.seen, [key]: (s.seen[key] || 0) + 1 }
    n.check = chessInCheck(n, n.side)
    const ps = n.b.filter(p => p && p.toLowerCase() !== 'k').map(p => p.toLowerCase())
    if (!chessMoves(n).length) n.over = n.check ? { winner: s.turn, why: 'Checkmate.' } : { draw: true, why: 'Stalemate: no legal moves, but no check.' }
    else if (n.half >= 100) n.over = { draw: true, why: '50 moves with no capture or pawn move.' }
    else if (n.seen[key] >= 3) n.over = { draw: true, why: 'The same position came up three times.' }
    else if (ps.length === 0 || (ps.length === 1 && (ps[0] === 'n' || ps[0] === 'b'))) n.over = { draw: true, why: 'Not enough pieces left to checkmate.' }
    return n
  },
}

// ---------- Sea Battle ----------
// Each player places 5 ships (no touching, not even corners), then players take turns firing.
// fleets[seat] = { ships: [{ name, len, cells }], shot: 100 cells (0 not shot, 1 miss, 2 hit) }.
// The room keeps both fleets; hide() strips the other player's ships so they never reach the page
// until the game is over (sunk ships are shown, like in the single-device game).
export const SEA_SHIPS = [['Carrier', 5], ['Battleship', 4], ['Cruiser', 3], ['Submarine', 3], ['Destroyer', 2]]
function seaCheckFleet(place) {
  if (!Array.isArray(place) || place.length !== SEA_SHIPS.length) return null
  const owner = Array(100).fill(-1)
  for (let id = 0; id < SEA_SHIPS.length; id++) {
    const cells = place[id], len = SEA_SHIPS[id][1]
    if (!Array.isArray(cells) || cells.length !== len) return null
    if (!cells.every(i => Number.isInteger(i) && i >= 0 && i < 100)) return null
    const c = cells.slice().sort((a, b) => a - b)
    const horiz = c.every(i => Math.floor(i / 10) === Math.floor(c[0] / 10)) && c.every((i, k) => i === c[0] + k)
    const vert = c.every((i, k) => i === c[0] + k * 10)
    if (!horiz && !vert) return null
    for (const i of c) {
      const r = Math.floor(i / 10), cc = i % 10
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const r2 = r + dr, c2 = cc + dc
        if (r2 >= 0 && r2 < 10 && c2 >= 0 && c2 < 10 && owner[r2 * 10 + c2] >= 0 && owner[r2 * 10 + c2] !== id) return null
      }
      if (owner[i] >= 0) return null
      owner[i] = id
    }
  }
  return place.map((cells, id) => ({ name: SEA_SHIPS[id][0], len: SEA_SHIPS[id][1], cells: cells.slice().sort((a, b) => a - b) }))
}
export const seaSunk = (f, ship) => ship.cells.every(i => f.shot[i] === 2)
export function seaRandomFleet() {
  const owner = Array(100).fill(-1), out = []
  SEA_SHIPS.forEach(([, len], id) => {
    for (;;) {
      const h = Math.random() < 0.5, r = Math.floor(Math.random() * (h ? 10 : 11 - len)), c = Math.floor(Math.random() * (h ? 11 - len : 10))
      const cells = Array.from({ length: len }, (_, k) => (r + (h ? 0 : k)) * 10 + c + (h ? k : 0))
      const near = cells.some(i => { const rr = Math.floor(i / 10), cc = i % 10; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const r2 = rr + dr, c2 = cc + dc; if (r2 >= 0 && r2 < 10 && c2 >= 0 && c2 < 10 && owner[r2 * 10 + c2] >= 0) return true } return false })
      if (near) continue
      cells.forEach(i => { owner[i] = id }); out.push(cells); break
    }
  })
  return out
}
const SEA = {
  name: 'Sea Battle',
  init(starter) { return { phase: 'place', fleets: [null, null], turn: starter, last: null, over: null } },
  legal() { return [] },
  find(s, seat, m) {
    if (s.over || !m || typeof m !== 'object') return null
    if (m.place !== undefined) {
      if (s.phase !== 'place' || s.fleets[seat]) return null
      const ships = seaCheckFleet(m.place)
      return ships && { place: ships.map(x => x.cells) }
    }
    if (m.shot !== undefined) {
      const f = s.fleets[1 - seat]
      if (s.phase !== 'play' || s.turn !== seat || !Number.isInteger(m.shot) || m.shot < 0 || m.shot > 99 || f.shot[m.shot]) return null
      return { shot: m.shot }
    }
    return null
  },
  apply(s, m, seat) {
    if (m.place) {
      const fleets = s.fleets.slice()
      fleets[seat] = { ships: seaCheckFleet(m.place), shot: Array(100).fill(0) }
      return { ...s, fleets, phase: fleets[0] && fleets[1] ? 'play' : 'place' }
    }
    const fleets = s.fleets.slice(), f = { ...fleets[1 - seat], shot: fleets[1 - seat].shot.slice() }
    fleets[1 - seat] = f
    const ship = f.ships.find(x => x.cells.includes(m.shot))
    f.shot[m.shot] = ship ? 2 : 1
    const sunk = ship && seaSunk(f, ship) ? ship.name : null
    const n = { ...s, fleets, turn: 1 - s.turn, last: { by: seat, i: m.shot, hit: !!ship, sunk } }
    if (f.ships.every(x => seaSunk(f, x))) n.over = { winner: seat }
    return n
  },
  hide(s, seat) {
    if (s.over) return s
    const them = s.fleets[1 - seat]
    const fleets = s.fleets.slice()
    // While placing, only "ready or not". While playing, only shots and sunk ships.
    fleets[1 - seat] = them && {
      ready: true, shot: them.shot,
      ships: them.ships.map(x => seaSunk(them, x) ? x : { name: x.name, len: x.len, cells: [] }),
    }
    return { ...s, fleets }
  },
}

export const GAMES = { c4: C4, checkers: CHECKERS, ttt: TTT, chess: CHESS, sea: SEA }
