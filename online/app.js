// Online board games (Connect Four, Checkers, Tic-Tac-Toe, Chess, Sea Battle): the page side.
// The room server (worker/table.js) owns the game; this page shows it and sends moves.
import { GAMES, checkersMoves, chessMoves, seaRandomFleet, seaSunk } from './rules.js'

const $ = id => document.getElementById(id)
const q = new URLSearchParams(location.search)
let game = GAMES[q.get('g')] ? q.get('g') : (localStorage.getItem('online.g') || 'c4')
let code = (q.get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)
let ws = null, view = null, seat = null, retry = 0, dead = false, pingT = null, sel = null, lastSeen = null
let draft = null, promoFor = null, resignArmed = 0
// Each online game lives inside its solo game; the back link goes there.
const HOME = { c4: '/connect-four/', checkers: '/checkers/', ttt: '/tic-tac-toe/', chess: '/chess/', sea: '/sea-battle/' }

// ---------- lobby ----------
$('name').value = localStorage.getItem('online.name') || ''
function pickGame(g) {
  game = g; localStorage.setItem('online.g', g)
  $('title').textContent = GAMES[g].name; document.title = GAMES[g].name + ' online · Games by B'
  $('back').href = HOME[g]; $('back').title = 'Back to ' + GAMES[g].name
  const u = new URL(location.href); u.searchParams.set('g', g); history.replaceState(null, '', u)
}
pickGame(game)
const myName = () => { const n = $('name').value.trim().slice(0, 16) || 'Player'; localStorage.setItem('online.name', n); return n }
function showView(id) { for (const v of ['lobby', 'wait', 'play']) $(v).classList.toggle('hidden', v !== id); $('shareBtn').classList.toggle('hidden', id === 'lobby') }
function err(t) { $('err').textContent = t || '' }
const errRed = () => { $('err').style.color = '' }

$('makeBtn').addEventListener('click', async () => {
  errRed(); myName(); err(''); $('makeBtn').disabled = true
  try {
    const r = await fetch('/api/table/new?game=' + game, { method: 'POST' })
    const j = await r.json()
    if (!r.ok || !j.code) throw new Error(j.error || 'Could not make a room.')
    enter(j.code)
  } catch (e) { err(e.message === 'Failed to fetch' ? 'No connection. Check your internet and try again.' : e.message) }
  $('makeBtn').disabled = false
})
function join() {
  errRed()
  const c = $('code').value.toUpperCase().replace(/[^A-Z]/g, '')
  if (c.length !== 4) return err('Room codes are 4 letters.')
  myName(); err(''); enter(c)
}
$('joinBtn').addEventListener('click', join)
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') join() })
$('name').addEventListener('keydown', e => { if (e.key === 'Enter') $('makeBtn').click() })

function enter(c) {
  code = c
  const u = new URL(location.href); u.searchParams.set('room', c); u.searchParams.set('g', game); history.replaceState(null, '', u)
  $('bigCode').textContent = c
  dead = false; retry = 0; connect()
}
function link() { const u = new URL(location.origin + location.pathname); u.searchParams.set('g', game); u.searchParams.set('room', code); return u.toString() }
async function share() {
  const url = link(), text = `Play ${GAMES[game].name} with me. Room code ${code}`
  try { if (navigator.share) { await navigator.share({ title: GAMES[game].name, text, url }); return } } catch { return }
  try { await navigator.clipboard.writeText(url); $('copied').textContent = 'Link copied. Paste it to your friend.'; $('status').textContent = 'Link copied.' }
  catch { $('copied').textContent = url }
}
$('shareBtn').addEventListener('click', share); $('shareBtn2').addEventListener('click', share)

// ---------- connection ----------
function connect() {
  clearInterval(pingT)
  const proto = location.protocol === 'https:' ? 'wss' : 'ws'
  try { ws = new WebSocket(`${proto}://${location.host}/api/table/ws/${code}`) } catch { return later() }
  const me = ws
  ws.onopen = () => { retry = 0; me.send(JSON.stringify({ t: 'hello', name: myName(), token: localStorage.getItem('online.tok.' + code) || '' })); pingT = setInterval(() => send({ t: 'ping' }), 25000) }
  ws.onmessage = e => {
    let m; try { m = JSON.parse(e.data) } catch { return }
    if (m.t === 'error') { dead = true; errRed(); showView('lobby'); err(m.msg); const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u); return }
    if (m.t === 'welcome') { seat = m.seat; localStorage.setItem('online.tok.' + code, m.token) }
    if (m.t === 'state') onState(m)
  }
  ws.onclose = () => { if (me !== ws) return; clearInterval(pingT); if (!dead) later() }
}
function later() {
  retry++; $('status').textContent = 'Connection lost. Reconnecting…'
  setTimeout(() => { if (!dead) connect() }, Math.min(8000, 600 * retry))
}
function send(m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)) }
document.addEventListener('visibilitychange', () => { if (!document.hidden && code && !dead && (!ws || ws.readyState > 1)) connect() })

// ---------- game ----------
function onState(m) {
  const prev = view; view = m; seat = m.you
  if (m.game !== game) pickGame(m.game)
  const op = m.seats[1 - seat]
  if (!op) { showView('wait'); $('status').textContent = ''; return }
  showView('play')
  const s = m.state
  if (!prev || prev.state !== s) sel = null
  $('nmMe').textContent = (m.seats[seat]?.name || 'You') + ' (you)'
  $('nmOp').textContent = op.name
  $('netOp').classList.toggle('off', !op.online); $('netOp').title = op.online ? 'Connected' : 'Not connected'
  $('score').textContent = `${m.score[seat]} – ${m.score[1 - seat]}`
  const myColor = colorClass(seat), opColor = colorClass(1 - seat)
  $('dotMe').className = 'dot ' + myColor; $('dotOp').className = 'dot ' + opColor
  $('plMe').classList.toggle('turnnow', !s.over && s.turn === seat); $('plOp').classList.toggle('turnnow', !s.over && s.turn !== seat)
  render()
  // status + end panel
  if (s.over) {
    const won = s.over.winner === seat, draw = s.over.draw
    const t = draw ? 'Draw' : won ? 'You win!' : op.name + ' wins'
    const why = s.over.resigned !== undefined ? (s.over.resigned === seat ? 'You resigned.' : op.name + ' resigned.') : (s.over.why || '')
    $('status').textContent = why ? t + (/[!.]$/.test(t) ? ' ' : '. ') + why : t
    $('oTitle').textContent = t
    const asked = m.rematch[seat], they = m.rematch[1 - seat]
    $('oMsg').textContent = (why ? why + ' ' : '') + (asked ? `Waiting for ${op.name} to say yes…` : they ? `${op.name} wants a rematch.` : 'Play again? The other player goes first.')
    $('againBtn').disabled = asked; $('againBtn').textContent = asked ? 'Asked' : 'Rematch'
    setTimeout(() => { if (view === m) $('overlay').classList.remove('hidden') }, prev && !prev.state.over ? 900 : 0)
  } else {
    $('overlay').classList.add('hidden')
    const mine = s.turn === seat
    let t = mine ? 'Your turn' : `${op.name}'s turn`
    if (mine && game === 'checkers' && GAMES.checkers.legal(s)[0]?.caps.length) t += '. You must jump!'
    if (game === 'chess' && s.check) t += mine ? '. Check!' : ' (check)'
    if (game === 'sea') t = seaStatus(s, op)
    if (!op.online) t += ` (${op.name} is not connected right now)`
    $('status').textContent = t
  }
}
function colorClass(st) {
  const s = view.state
  if (game === 'c4') return 'c4-' + st
  if (game === 'ttt') return st === s.x ? 'tx' : 'to'
  if (game === 'sea') return 's' + st
  return s.colors ? s.colors[st] : (st ? 'b' : 'r')
}
$('againBtn').addEventListener('click', () => send({ t: 'rematch' }))

function size() {
  const st = $('stage').getBoundingClientRect(), fit = (lo, hi, w, h) => Math.floor(Math.max(lo, Math.min(hi, w, h)))
  let cell
  if (game === 'c4') cell = fit(28, 64, (st.width - 16 - 30) / 7, (st.height - 16 - 25) / 6)
  else if (game === 'ttt') cell = fit(60, 130, (st.width - 32) / 3, (st.height - 32) / 3)
  else if (game === 'chess') cell = fit(28, 72, (st.width - 12) / 8, (st.height - 12 - 44) / 8)
  else cell = fit(28, 64, (st.width - 16) / 8, (st.height - 16) / 8)
  $('stage').style.setProperty('--cell', cell + 'px')
  if (game === 'sea') {
    const placing = view && view.state.phase === 'place'
    const big = placing ? fit(18, 40, (st.width - 30) / 10 - 2, (st.height - 80) / 10 - 2) : fit(16, 42, (st.width - 30) / 10 - 2, (st.height - 140) / 15 - 2)
    $('stage').style.setProperty('--big', big + 'px'); $('stage').style.setProperty('--small', Math.max(9, Math.floor(big * .45)) + 'px')
  }
}
addEventListener('resize', size)

function render() {
  size()
  if (game === 'c4') renderC4(); else if (game === 'ttt') renderTtt(); else if (game === 'chess') renderChess(); else if (game === 'sea') renderSea(); else renderCk()
  const canResign = view && !view.state.over && (game === 'chess' || (game === 'sea' && view.state.phase === 'play'))
  $('resignBtn').classList.toggle('hidden', !canResign)
  if (!canResign) disarmResign()
}
function myTurn() { return view && !view.state.over && view.state.turn === seat }

function renderC4() {
  const s = view.state, el = $('board')
  if (el.className !== 'c4') { el.className = 'c4'; el.innerHTML = ''; for (let c = 0; c < 7; c++) { const b = document.createElement('button'); b.className = 'col'; b.dataset.c = c; b.setAttribute('aria-label', 'Column ' + (c + 1)); for (let r = 0; r < 6; r++) { const h = document.createElement('div'); h.className = 'hole e'; b.append(h) } b.addEventListener('click', () => drop(c)); el.append(b) } }
  const legal = new Set(GAMES.c4.legal(s).map(m => m.col))
  ;[...el.children].forEach((col, c) => {
    col.disabled = !myTurn() || !legal.has(c)
    ;[...col.children].forEach((h, r) => {
      const i = r * 7 + c, v = s.b[i]
      h.className = 'hole ' + (v === -1 ? 'e' : 'p' + v) + (i === s.last && lastSeen !== s ? ' new' : '') + (s.line && s.line.includes(i) ? ' win' : '')
    })
  })
  lastSeen = s
}
function drop(c) { if (!myTurn()) return; send({ t: 'move', move: { col: c } }) }

function renderCk() {
  const s = view.state, el = $('board'), flip = s.colors[seat] === 'b'
  if (el.className !== 'ck' || el.dataset.flip !== String(flip)) {
    el.className = 'ck'; el.dataset.flip = String(flip); el.innerHTML = ''
    for (let k = 0; k < 64; k++) {
      const i = flip ? 63 - k : k, r = i >> 3, c = i & 7, dark = (r + c) % 2 === 1
      const b = document.createElement('button'); b.className = 'sq' + (dark ? ' dark' : ''); b.dataset.i = i
      if (!dark) { b.disabled = true; b.tabIndex = -1 } else b.addEventListener('click', () => tap(i))
      el.append(b)
    }
  }
  const moves = myTurn() ? checkersMoves(s.b, s.colors[seat]) : []
  const froms = new Set(moves.map(m => m.path[0]))
  const tos = sel != null ? moves.filter(m => m.path[0] === sel).map(m => m.path[m.path.length - 1]) : []
  const mustJump = !!(moves[0] && moves[0].caps.length > 0)
  for (const b of el.children) {
    const i = +b.dataset.i, p = s.b[i]
    const html = p ? `<div class="pc ${p.c}${p.k ? ' k' : ''}"></div>` : ''
    if (b.dataset.h !== html) { b.innerHTML = html; b.dataset.h = html }
    b.classList.toggle('from', i === sel); b.classList.toggle('to', tos.includes(i))
    b.classList.toggle('can', sel == null && mustJump && froms.has(i))
    b.classList.toggle('last', !!s.last && s.last.includes(i) && i !== sel)
    if (b.classList.contains('dark')) b.setAttribute('aria-label', (p ? (p.c === 'r' ? 'Red' : 'Black') + (p.k ? ' king' : '') : 'Empty') + ' square')
  }
}
function tap(i) {
  if (!myTurn()) return
  const s = view.state, moves = checkersMoves(s.b, s.colors[seat])
  if (sel != null) {
    const ms = moves.filter(m => m.path[0] === sel && m.path[m.path.length - 1] === i)
    if (ms.length) { const m = ms.sort((a, b) => b.caps.length - a.caps.length)[0]; sel = null; send({ t: 'move', move: m }); return }
  }
  sel = moves.some(m => m.path[0] === i) ? (sel === i ? null : i) : null
  renderCk()
}

// ---------- Tic-Tac-Toe ----------
const X_SVG = '<svg viewBox="0 0 100 100"><path class="x" d="M15 15 L85 85 M85 15 L15 85"/></svg>'
const O_SVG = '<svg viewBox="0 0 100 100"><circle class="o" cx="50" cy="50" r="36"/></svg>'
function renderTtt() {
  const s = view.state, el = $('board')
  if (el.className !== 'ttt') {
    el.className = 'ttt'; el.innerHTML = ''
    for (let i = 0; i < 9; i++) { const b = document.createElement('button'); b.className = 'cell'; el.append(b) }
  }
  ;[...el.children].forEach((b, i) => {
    const v = s.b[i], mark = v === -1 ? '' : v === s.x ? 'X' : 'O'
    if (b.dataset.v !== mark) { b.innerHTML = mark === 'X' ? X_SVG : mark === 'O' ? O_SVG : ''; b.dataset.v = mark; b.classList.toggle('new', !!mark) }
    b.onclick = () => { if (myTurn() && view.state.b[i] === -1) send({ t: 'move', move: { i } }) }
    b.disabled = !myTurn() || v !== -1
    b.classList.toggle('win', !!(s.line && s.line.includes(i)))
    b.setAttribute('aria-label', 'Square ' + (i + 1) + (mark ? ', ' + mark : ''))
  })
}

// ---------- Chess ----------
const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
const PVAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const PNAME = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }
const pc = p => p === p.toUpperCase() ? 'w' : 'b'
function renderChess() {
  const s = view.state, el = $('board'), me = s.colors[seat], flip = me === 'b'
  if (el.className !== 'chwrap' || el.dataset.flip !== String(flip)) {
    el.className = 'chwrap'; el.dataset.flip = String(flip)
    el.innerHTML = '<div class="caps" id="capOp"></div><div class="chs" id="chs"></div><div class="caps" id="capMe"></div>'
    const g = $('chs')
    for (let v = 0; v < 64; v++) {
      const i = flip ? 63 - v : v, b = document.createElement('button')
      b.className = 'csq' + (((i >> 3) + (i & 7)) % 2 ? ' d' : ''); b.dataset.i = i
      b.addEventListener('click', () => tapChess(i)); g.append(b)
    }
  }
  const moves = myTurn() ? chessMoves(s) : []
  const tos = sel != null ? moves.filter(m => m.from === sel) : []
  const king = s.check ? s.b.indexOf(s.side === 'w' ? 'K' : 'k') : -1
  for (const b of $('chs').children) {
    const i = +b.dataset.i, p = s.b[i], r = i >> 3, f = i & 7
    const vr = flip ? 7 - r : r, vf = flip ? 7 - f : f
    let html = p ? `<span class="cp ${pc(p)}">${GLYPH[p.toLowerCase()]}︎</span>` : ''
    if (vr === 7) html += `<span class="coord f">${'abcdefgh'[f]}</span>`
    if (vf === 0) html += `<span class="coord r">${8 - r}</span>`
    if (b.dataset.h !== html) { b.innerHTML = html; b.dataset.h = html }
    b.classList.toggle('sel', i === sel)
    b.classList.toggle('last', !!s.last && (s.last.from === i || s.last.to === i))
    b.classList.toggle('chk', i === king)
    const t = tos.find(m => m.to === i)
    b.classList.toggle('to', !!t); b.classList.toggle('cap', !!t && !!t.cap)
    b.setAttribute('aria-label', 'abcdefgh'[f] + (8 - r) + (p ? ' ' + (pc(p) === 'w' ? 'white ' : 'black ') + PNAME[p.toLowerCase()] : ''))
  }
  // Pieces each player has taken, best first.
  const took = c => s.caps.filter(p => pc(p) !== c).sort((a, b) => PVAL[b.toLowerCase()] - PVAL[a.toLowerCase()]).map(p => GLYPH[p.toLowerCase()] + '︎').join('')
  $('capMe').textContent = took(me); $('capOp').textContent = took(me === 'w' ? 'b' : 'w')
  if (promoFor && (!myTurn() || view.state !== promoFor.state)) closePromo()
}
function tapChess(i) {
  if (!myTurn() || promoFor) return
  const s = view.state, moves = chessMoves(s)
  if (sel != null) {
    const c = moves.filter(m => m.from === sel && m.to === i)
    if (c.length > 1) return askPromo(c)
    if (c.length) { sel = null; send({ t: 'move', move: { from: c[0].from, to: c[0].to } }); return renderChess() }
  }
  sel = s.b[i] && sel !== i && moves.some(m => m.from === i) ? i : null
  renderChess()
}
function askPromo(cands) {
  promoFor = { state: view.state }
  const box = document.createElement('div'); box.className = 'promo'; box.id = 'promo'
  const row = document.createElement('div'); box.append(row)
  for (const q of 'qrbn') {
    const m = cands.find(c => c.promo.toLowerCase() === q)
    const b = document.createElement('button'); b.innerHTML = `<span class="cp ${view.state.side}">${GLYPH[q]}︎</span>`
    b.setAttribute('aria-label', { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[q])
    if (q === 'q') b.dataset.padDefault = ''
    b.addEventListener('click', () => { closePromo(); sel = null; send({ t: 'move', move: { from: m.from, to: m.to, promo: m.promo } }); renderChess() })
    row.append(b)
  }
  const back = document.createElement('button'); back.className = 'hidden'; back.dataset.padBack = ''
  back.addEventListener('click', () => { closePromo(); renderChess() }); row.append(back)
  box.addEventListener('click', e => { if (e.target === box) { closePromo(); renderChess() } })
  $('chs').append(box); row.firstChild.focus()
}
function closePromo() { promoFor = null; $('promo')?.remove() }

// ---------- Sea Battle ----------
function seaStatus(s, op) {
  const mine = s.fleets[seat], theirs = s.fleets[1 - seat]
  if (s.phase === 'place') return !mine ? 'Place your fleet. Shuffle until you like it, then tap Ready.' : theirs ? 'Starting…' : `Waiting for ${op.name} to place ships…`
  let t = ''
  if (s.last) {
    const byMe = s.last.by === seat
    t = s.last.sunk ? (byMe ? `You sank their ${s.last.sunk}! ` : `${op.name} sank your ${s.last.sunk}! `)
      : s.last.hit ? (byMe ? 'Hit! ' : `${op.name} hit your ship! `) : (byMe ? 'Miss. ' : `${op.name} missed. `)
  }
  return t + (s.turn === seat ? 'Your turn. Tap a square in enemy waters to fire.' : `${op.name} is aiming…`)
}
function seaBoard(id, enemy) {
  const wrap = document.createElement('div'); wrap.className = 'wrap'
  wrap.innerHTML = `<div class="label"><span>${enemy ? 'Enemy waters' : 'Your fleet'}</span><span id="${id}Left"></span></div>`
  const g = document.createElement('div'); g.className = 'sea' + (enemy ? ' enemy' : ''); g.id = id; g.setAttribute('role', 'grid')
  for (let i = 0; i < 100; i++) {
    const t = document.createElement('button'); t.className = 't'; t.setAttribute('aria-label', 'ABCDEFGHIJ'[i % 10] + (Math.floor(i / 10) + 1))
    if (enemy) t.addEventListener('click', () => { const s = view.state; if (myTurn() && s.phase === 'play' && !s.fleets[1 - seat].shot[i]) send({ t: 'move', move: { shot: i } }) })
    else { t.disabled = true; t.tabIndex = -1 }
    g.append(t)
  }
  wrap.append(g)
  if (enemy) { const fl = document.createElement('div'); fl.className = 'fleet'; fl.id = 'seaFleet'; wrap.append(fl) }
  return wrap
}
function paintSea(g, f, ships, reveal, newI) {
  const owner = Array(100).fill(-1)
  ships.forEach((sh, k) => sh.cells.forEach(i => { owner[i] = k }))
  ;[...g.children].forEach((t, i) => {
    const shot = f ? f.shot[i] : 0, o = owner[i], sunk = o >= 0 && f && seaSunk(f, ships[o])
    t.className = 't' + (shot ? ' shot' : '') + (shot === 1 ? ' miss' : '') + (shot === 2 ? ' hit' : '') + (sunk ? ' sunk' : '') + (!shot && o >= 0 && reveal ? ' ship' : '') + (i === newI ? ' new' : '')
    if (g.classList.contains('enemy')) t.disabled = shot > 0 || !!view.state.over // stays pressable on their turn so the controller ring stays on the board
  })
}
function renderSea() {
  const s = view.state, el = $('board'), mine = s.fleets[seat], theirs = s.fleets[1 - seat]
  const layout = s.phase === 'place' ? (mine ? 'wait' : 'place') : 'play'
  if (el.className !== 'seaw' || el.dataset.layout !== layout) {
    el.className = 'seaw'; el.dataset.layout = layout; el.innerHTML = ''
    if (layout === 'play') {
      el.append(seaBoard('seaE', true))
      if (window.Pad?.connected()) requestAnimationFrame(() => window.Pad.focus($('seaE').children[44])) // controller: start mid enemy waters
    }
    const me = seaBoard('seaM', false); el.append(me)
    if (layout === 'place') {
      const acts = document.createElement('div'); acts.className = 'acts'
      acts.innerHTML = '<button class="ghost" id="seaShuffle">Shuffle ships</button><button class="btn" id="seaReady" data-pad-default>Ready</button>'
      el.append(acts)
      $('seaShuffle').addEventListener('click', () => { draft = seaRandomFleet(); renderSea() })
      $('seaReady').addEventListener('click', () => { if (draft) send({ t: 'move', move: { place: draft } }) })
      if (window.Pad?.connected()) window.Pad.focus($('seaReady')) // controller: start on Ready
    }
  }
  size()
  const big = 'var(--big)', small = 'var(--small)'
  $('seaM').style.setProperty('--c', layout === 'play' ? small : big)
  const fresh = lastSeen !== s && s.last ? s.last : null
  if (layout === 'place') {
    if (!draft) draft = seaRandomFleet()
    paintSea($('seaM'), null, draft.map(cells => ({ cells })), true, -1)
  } else {
    draft = null
    paintSea($('seaM'), mine, mine.ships, true, fresh && fresh.by !== seat ? fresh.i : -1)
    $('seaMLeft').textContent = layout === 'play' ? mine.ships.filter(x => !seaSunk(mine, x)).length + ' ships left' : 'Ready'
  }
  if (layout === 'play') {
    $('seaE').style.setProperty('--c', big)
    paintSea($('seaE'), theirs, theirs.ships, !!s.over, fresh && fresh.by === seat ? fresh.i : -1)
    const alive = theirs.ships.filter(x => !(x.cells.length && seaSunk(theirs, x)))
    $('seaELeft').textContent = alive.length + ' ships left'
    $('seaFleet').innerHTML = theirs.ships.map(x => `<span class="${x.cells.length && seaSunk(theirs, x) ? 'gone' : ''}">${x.name} ${x.len}</span>`).join('')
  }
  lastSeen = s
}

// ---------- resign (chess, sea battle) ----------
function disarmResign() { clearTimeout(resignArmed); resignArmed = 0; $('resignBtn').textContent = 'Resign' }
$('resignBtn').addEventListener('click', () => {
  if (!view || view.state.over) return
  if (resignArmed) { disarmResign(); send({ t: 'resign' }); return }
  $('resignBtn').textContent = 'Tap again to resign'
  resignArmed = setTimeout(disarmResign, 3000)
})

window.__online = { get view() { return view }, get seat() { return seat }, send }
if (code && localStorage.getItem('online.name')) { $('code').value = code; enter(code) }
else {
  showView('lobby')
  if (code) { $('code').value = code; $('err').style.color = 'var(--gold)'; err('Type your name, then tap Join.'); $('name').focus() }
}
