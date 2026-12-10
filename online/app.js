// Online Connect Four and Checkers: the page side.
// The room server (worker/table.js) owns the game; this page shows it and sends moves.
import { GAMES, checkersMoves } from './rules.js'

const $ = id => document.getElementById(id)
const q = new URLSearchParams(location.search)
let game = GAMES[q.get('g')] ? q.get('g') : (localStorage.getItem('online.g') || 'c4')
let code = (q.get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)
let ws = null, view = null, seat = null, retry = 0, dead = false, pingT = null, sel = null, lastSeen = null

// ---------- lobby ----------
$('name').value = localStorage.getItem('online.name') || ''
function pickGame(g) {
  game = g; localStorage.setItem('online.g', g)
  document.querySelectorAll('#gamePick button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.g === g)))
  $('title').textContent = GAMES[g].name; document.title = GAMES[g].name + ' online · Games by B'
  const u = new URL(location.href); u.searchParams.set('g', g); history.replaceState(null, '', u)
}
document.querySelectorAll('#gamePick button').forEach(b => b.addEventListener('click', () => pickGame(b.dataset.g)))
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
    $('status').textContent = t
    $('oTitle').textContent = t
    const asked = m.rematch[seat], they = m.rematch[1 - seat]
    $('oMsg').textContent = asked ? `Waiting for ${op.name} to say yes…` : they ? `${op.name} wants a rematch.` : 'Play again? The other player goes first.'
    $('againBtn').disabled = asked; $('againBtn').textContent = asked ? 'Asked' : 'Rematch'
    setTimeout(() => { if (view === m) $('overlay').classList.remove('hidden') }, prev && !prev.state.over ? 900 : 0)
  } else {
    $('overlay').classList.add('hidden')
    const mine = s.turn === seat
    let t = mine ? 'Your turn' : `${op.name}'s turn`
    if (mine && game === 'checkers' && GAMES.checkers.legal(s)[0]?.caps.length) t += '. You must jump!'
    if (!op.online) t += ` (${op.name} is not connected right now)`
    $('status').textContent = t
  }
}
const colorClass = st => game === 'c4' ? 'c4-' + st : (view.state.colors ? view.state.colors[st] : (st ? 'b' : 'r'))
$('againBtn').addEventListener('click', () => send({ t: 'rematch' }))

function size() {
  const st = $('stage').getBoundingClientRect()
  const cell = game === 'c4'
    ? Math.floor(Math.max(28, Math.min(64, (st.width - 16 - 30) / 7, (st.height - 16 - 25) / 6)))
    : Math.floor(Math.max(28, Math.min(64, (st.width - 16) / 8, (st.height - 16) / 8)))
  $('stage').style.setProperty('--cell', cell + 'px')
}
addEventListener('resize', size)

function render() {
  size()
  if (game === 'c4') renderC4(); else renderCk()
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

window.__online = { get view() { return view }, get seat() { return seat }, send }
if (code && localStorage.getItem('online.name')) { $('code').value = code; enter(code) }
else {
  showView('lobby')
  if (code) { $('code').value = code; $('err').style.color = 'var(--gold)'; err('Type your name, then tap Join.'); $('name').focus() }
}
