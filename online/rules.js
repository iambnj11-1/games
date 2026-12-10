// Rules for the online board games. Used by both the room server (worker/table.js)
// and the page (online/app.js), so a move is checked the same way on both sides.
// Seats are 0 and 1. state.turn is the seat whose move it is.
// state.over is null while playing, else { winner: seat } or { draw: true }.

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

export const GAMES = { c4: C4, checkers: CHECKERS }
