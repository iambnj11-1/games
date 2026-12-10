// One "Who's the Rat?" room. Holds the whole game in memory while anyone is connected.
// Players move on their own screens and send their position about 8 times a second;
// the room checks it, runs the rules, and sends everyone a snapshot 10 times a second.
import { DurableObject } from 'cloudflare:workers'
import {
  SPEED, KO_RANGE, REPORT_RANGE, USE_RANGE, KO_COOLDOWN, MEETING_SECONDS, MIN_PLAYERS, MAX_PLAYERS,
  TASKS_EACH, STATIONS, BELL, COLORS, open, tileAt, spawnPoint,
} from '../whos-the-rat/shared.js'

const GRACE_MS = 90_000        // how long a dropped phone keeps its seat
const RESULT_MS = 6_000
const ROLE_MS = 4_000
const MEETING_COOLDOWN_MS = 15_000
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const rid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16)
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, n)

export class RatRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.reset()
    this.claimedAt = 0
    this.timer = null
  }

  reset() {
    this.phase = 'lobby'          // lobby | play | meeting | result | over
    this.players = new Map()      // id -> player
    this.hostId = null
    this.rats = 1
    this.bodies = []
    this.meeting = null
    this.result = null
    this.winner = null
    this.publicDead = new Set()
    this.meetingReadyAt = 0
    this.phaseEndsAt = 0
    this.roleUntil = 0
  }

  async fetch(request) {
    const url = new URL(request.url)
    if (url.pathname === '/claim') {
      // A brand-new code is only handed out if nobody is in this room.
      if (this.players.size || Date.now() - this.claimedAt < 120_000) return new Response('taken', { status: 409 })
      this.claimedAt = Date.now()
      return new Response('ok')
    }
    const pair = new WebSocketPair()
    const [client, server] = Object.values(pair)
    server.accept()
    server.addEventListener('message', e => { try { this.onMessage(server, JSON.parse(e.data)) } catch (err) { console.log('bad message', err?.message) } })
    const gone = () => this.onClose(server)
    server.addEventListener('close', gone)
    server.addEventListener('error', gone)
    return new Response(null, { status: 101, webSocket: client })
  }

  // ---------- helpers ----------
  send(p, msg) { if (p?.ws) { try { p.ws.send(JSON.stringify(msg)) } catch { /* closed */ } } }
  sendWs(ws, msg) { try { ws.send(JSON.stringify(msg)) } catch { /* closed */ } }
  list() { return [...this.players.values()] }
  living() { return this.list().filter(p => p.alive && !p.left) }
  isRat(p) { return p.role === 'rat' }
  byWs(ws) { return this.list().find(p => p.ws === ws) }

  taskTotals() {
    let done = 0, total = 0
    for (const p of this.list()) {
      if (p.role !== 'crew' || p.left) continue
      total += p.tasks.length
      done += p.tasks.filter(t => t.done).length
    }
    return { done, total }
  }

  // Personal view of the game for one player.
  view(me) {
    const seesAll = !me.alive || this.phase === 'over'
    const players = this.list().filter(p => !p.left || this.phase !== 'lobby').map(p => ({
      id: p.id, name: p.name, color: p.color, host: p.id === this.hostId, online: !!p.ws,
      left: !!p.left,
      alive: seesAll || this.isRat(me) || p.id === me.id ? p.alive : !this.publicDead.has(p.id),
      rat: (this.phase === 'over' || (this.isRat(me) && me.role)) ? this.isRat(p) : undefined,
    }))
    const v = {
      t: 'state', phase: this.phase, you: me.id, host: this.hostId, rats: this.rats, players,
      role: me.role, alive: me.alive, meetingsLeft: me.meetingsLeft,
      tasks: me.tasks.map(t => ({ id: t.id, done: t.done })),
      progress: this.taskTotals(), roleUntil: this.roleUntil, now: Date.now(),
      koReadyAt: me.koReadyAt, meetingReadyAt: this.meetingReadyAt,
    }
    if (this.phase === 'meeting') {
      const m = this.meeting
      v.meeting = {
        caller: m.caller, body: m.body, endsAt: m.endsAt, chat: m.chat,
        voted: [...m.votes.keys()], myVote: m.votes.get(me.id) ?? null,
      }
    }
    if (this.phase === 'result') v.result = { ...this.result, endsAt: this.phaseEndsAt }
    if (this.phase === 'over') v.winner = this.winner
    return v
  }

  broadcast() { for (const p of this.list()) if (p.ws) this.send(p, this.view(p)) }

  // ---------- connection ----------
  onMessage(ws, m) {
    if (m.t === 'hello') return this.hello(ws, m)
    const me = this.byWs(ws)
    if (!me) return
    const now = Date.now()
    switch (m.t) {
      case 'pos': return this.move(me, m, now)
      case 'rats': if (me.id === this.hostId && this.phase === 'lobby') { this.rats = m.n === 2 ? 2 : 1; this.broadcast() } return
      case 'color': return this.pickColor(me, m.c)
      case 'start': return this.start(me)
      case 'ko': return this.knockOut(me, m.id, now)
      case 'report': return this.report(me, m.id)
      case 'bell': return this.bell(me, now)
      case 'task': return this.task(me, m.id)
      case 'vote': return this.vote(me, m.id)
      case 'chat': return this.chat(me, m.text, now)
      case 'lobby': if (me.id === this.hostId && this.phase === 'over') this.backToLobby(); return
      case 'leave': return this.leave(me)
      case 'ping': return this.send(me, { t: 'pong' })
    }
  }

  hello(ws, m) {
    const token = clean(m.token, 40)
    let me = token && this.list().find(p => p.token === token && !p.left)
    if (me) {
      if (me.ws && me.ws !== ws) { try { me.ws.close(4000, 'Opened somewhere else') } catch { /* */ } }
      me.ws = ws; me.lostAt = 0
    } else {
      if (this.phase !== 'lobby') { this.sendWs(ws, { t: 'error', text: 'That game has already started. Wait for the next round.' }); return ws.close(4001, 'started') }
      const seats = this.list().filter(p => !p.left)
      if (seats.length >= MAX_PLAYERS) { this.sendWs(ws, { t: 'error', text: 'That room is full (8 players).' }); return ws.close(4002, 'full') }
      let name = clean(m.name, 14) || 'Guest'
      const taken = new Set(seats.map(p => p.name.toLowerCase()))
      for (let n = 2; taken.has(name.toLowerCase()); n++) name = clean(m.name, 12) + ' ' + n
      const used = new Set(seats.map(p => p.color))
      me = {
        id: rid(), token: rid() + rid(), name, color: COLORS.findIndex((_, i) => !used.has(i)),
        ws, x: 24, y: 18, alive: true, role: null, tasks: [], meetingsLeft: 1, koReadyAt: 0, lastPosAt: 0, lostAt: 0, left: false,
      }
      this.players.set(me.id, me)
      if (!this.hostId || !this.players.get(this.hostId) || this.players.get(this.hostId).left) this.hostId = me.id
    }
    this.send(me, { t: 'welcome', id: me.id, token: me.token })
    this.ensureTimer()
    this.broadcast()
  }

  onClose(ws) {
    const me = this.byWs(ws)
    if (!me) return
    me.ws = null
    me.lostAt = Date.now()
    if (this.phase === 'lobby') { this.players.delete(me.id); this.fixHost() }
    this.broadcast()
    this.ensureTimer()
  }

  leave(me) {
    try { me.ws?.close(1000, 'left') } catch { /* */ }
    me.ws = null
    this.drop(me)
  }

  drop(me) {
    if (this.phase === 'lobby') this.players.delete(me.id)
    else { me.left = true; me.alive = false; this.publicDead.add(me.id); if (this.meeting) this.meeting.votes.delete(me.id) }
    this.fixHost()
    if (this.phase !== 'lobby' && this.phase !== 'over') this.checkWin()
    this.broadcast()
  }

  fixHost() {
    const h = this.players.get(this.hostId)
    if (h && !h.left && (h.ws || this.phase !== 'lobby')) return
    const next = this.list().find(p => !p.left && p.ws)
    this.hostId = next ? next.id : null
  }

  pickColor(me, c) {
    if (this.phase !== 'lobby' || !Number.isInteger(c) || c < 0 || c >= COLORS.length) return
    if (this.list().some(p => p !== me && p.color === c)) return
    me.color = c
    this.broadcast()
  }

  // ---------- game flow ----------
  start(me) {
    const seats = this.list().filter(p => !p.left)
    if (me.id !== this.hostId || this.phase !== 'lobby' || seats.length < MIN_PLAYERS) return
    const ratCount = seats.length >= 6 ? this.rats : 1
    const order = shuffle(seats.slice())
    const now = Date.now()
    seats.forEach((p, i) => {
      p.role = order.indexOf(p) < ratCount ? 'rat' : 'crew'
      p.alive = true; p.meetingsLeft = 1; p.koReadyAt = now + ROLE_MS + 12_000
      p.tasks = shuffle(STATIONS.slice()).slice(0, TASKS_EACH).map(s => ({ id: s.id, done: false }))
      Object.assign(p, spawnPoint(i, seats.length)); p.lastPosAt = now
    })
    this.bodies = []; this.publicDead = new Set(); this.winner = null
    this.roleUntil = now + ROLE_MS
    this.meetingReadyAt = now + ROLE_MS + MEETING_COOLDOWN_MS
    this.phase = 'play'
    this.broadcast()
    this.ensureTimer()
  }

  move(me, m, now) {
    if (this.phase !== 'play' || me.left || now < this.roleUntil) return
    const x = Number(m.x), y = Number(m.y)
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    const dt = Math.min(1.5, (now - (me.lastPosAt || now)) / 1000)
    const ok = Math.hypot(x - me.x, y - me.y) <= SPEED * dt * 1.6 + 0.7 && (me.alive ? open(x, y, 0.2) : tileAt(x, y) !== undefined && x > 0 && y > 0 && x < 48 && y < 32)
    me.lastPosAt = now
    if (ok) { me.x = x; me.y = y } else this.send(me, { t: 'fix', x: me.x, y: me.y })
  }

  knockOut(me, id, now) {
    const v = this.players.get(id)
    if (this.phase !== 'play' || !this.isRat(me) || !me.alive || now < me.koReadyAt || now < this.roleUntil) return
    if (!v || !v.alive || this.isRat(v) || dist(me, v) > KO_RANGE + 0.5) return
    v.alive = false
    this.bodies.push({ id: v.id, x: v.x, y: v.y })
    me.koReadyAt = now + KO_COOLDOWN * 1000
    this.send(v, { t: 'ko', by: me.id })
    if (!this.checkWin()) this.broadcast()
  }

  report(me, id) {
    const b = this.bodies.find(b => b.id === id)
    if (this.phase !== 'play' || !me.alive || !b || dist(me, b) > REPORT_RANGE + 0.5) return
    this.startMeeting(me, id)
  }

  bell(me, now) {
    if (this.phase !== 'play' || !me.alive || me.meetingsLeft < 1 || now < this.meetingReadyAt || dist(me, BELL) > USE_RANGE + 0.6) return
    me.meetingsLeft--
    this.startMeeting(me, null)
  }

  task(me, id) {
    if (this.phase !== 'play' || me.role !== 'crew') return
    const t = me.tasks.find(t => t.id === id)
    const s = STATIONS.find(s => s.id === id)
    if (!t || t.done || !s || dist(me, s) > USE_RANGE + 0.8) return
    t.done = true
    if (!this.checkWin()) this.broadcast()
  }

  startMeeting(caller, body) {
    const now = Date.now()
    for (const p of this.list()) if (!p.alive) this.publicDead.add(p.id)
    this.meeting = { caller: caller.id, body, endsAt: now + MEETING_SECONDS * 1000, votes: new Map(), chat: [], allVotedAt: 0 }
    this.bodies = []
    this.phase = 'meeting'
    this.broadcast()
  }

  vote(me, id) {
    const m = this.meeting
    if (this.phase !== 'meeting' || !me.alive || m.votes.has(me.id)) return
    if (id !== 'skip') { const t = this.players.get(id); if (!t || !t.alive) return }
    m.votes.set(me.id, id)
    if (this.living().every(p => m.votes.has(p.id))) m.endsAt = Math.min(m.endsAt, Date.now() + 3000)
    this.broadcast()
  }

  chat(me, text, now) {
    const m = this.meeting
    text = clean(text, 140)
    if (this.phase !== 'meeting' || !text || !me.alive || now - (me.lastChat || 0) < 700) return
    me.lastChat = now
    m.chat.push({ id: me.id, text })
    if (m.chat.length > 60) m.chat.shift()
    this.broadcast()
  }

  endMeeting() {
    const counts = new Map()
    for (const v of this.meeting.votes.values()) counts.set(v, (counts.get(v) || 0) + 1)
    let top = null, best = 0, tie = false
    for (const [id, n] of counts) { if (n > best) { top = id; best = n; tie = false } else if (n === best) tie = true }
    const tally = Object.fromEntries(counts)
    let out = null
    if (top && top !== 'skip' && !tie) {
      out = this.players.get(top)
      out.alive = false
      this.publicDead.add(out.id)
    }
    this.result = { out: out ? out.id : null, wasRat: out ? this.isRat(out) : null, tie, tally, votes: Object.fromEntries(this.meeting.votes) }
    this.meeting = null
    this.phase = 'result'
    this.phaseEndsAt = Date.now() + RESULT_MS
    this.broadcast()
  }

  resumePlay() {
    if (this.checkWin()) return
    const now = Date.now()
    const here = this.list().filter(p => !p.left)
    here.forEach((p, i) => { Object.assign(p, spawnPoint(i, here.length)); p.lastPosAt = now; if (this.isRat(p)) p.koReadyAt = now + 15_000 })
    this.meetingReadyAt = now + MEETING_COOLDOWN_MS
    this.phase = 'play'
    this.broadcast()
  }

  checkWin() {
    if (this.phase === 'lobby' || this.phase === 'over') return false
    const alive = this.living()
    const rats = alive.filter(p => this.isRat(p)).length
    const crew = alive.length - rats
    const { done, total } = this.taskTotals()
    let winner = null
    if (rats === 0) winner = { side: 'crew', why: 'Every Rat was caught.' }
    else if (rats >= crew) winner = { side: 'rat', why: rats > 1 ? 'The Rats took over the hotel.' : 'The Rat took over the hotel.' }
    else if (total > 0 && done >= total) winner = { side: 'crew', why: 'The crew finished every chore.' }
    // A result screen finishes showing before the game ends.
    if (!winner || this.phase === 'result' && Date.now() < this.phaseEndsAt) return false
    this.winner = winner
    this.phase = 'over'
    this.meeting = null
    this.broadcast()
    return true
  }

  backToLobby() {
    for (const [id, p] of this.players) if (p.left || !p.ws) this.players.delete(id)
    for (const p of this.players.values()) { p.role = null; p.alive = true; p.tasks = []; p.meetingsLeft = 1 }
    this.phase = 'lobby'; this.bodies = []; this.publicDead = new Set(); this.winner = null; this.meeting = null
    this.fixHost()
    this.broadcast()
  }

  // ---------- clock ----------
  ensureTimer() {
    if (this.timer) return
    this.timer = setInterval(() => this.tick(), 100)
  }

  tick() {
    const now = Date.now()
    // Seats of phones that dropped and never came back.
    for (const p of this.list()) if (!p.ws && !p.left && p.lostAt && now - p.lostAt > GRACE_MS) this.drop(p)
    if (!this.list().some(p => p.ws)) {
      clearInterval(this.timer); this.timer = null
      if (this.list().every(p => !p.ws && (p.left || now - p.lostAt > GRACE_MS))) this.reset()
      return
    }
    if (this.phase === 'meeting' && now >= this.meeting.endsAt) return this.endMeeting()
    if (this.phase === 'result' && now >= this.phaseEndsAt) return this.resumePlay()
    if (this.phase !== 'play') return
    // Position snapshot. Living players don't see ghosts.
    const all = this.list().filter(p => !p.left)
    const living = all.filter(p => p.alive).map(p => [p.id, +p.x.toFixed(2), +p.y.toFixed(2)])
    const everyone = all.map(p => [p.id, +p.x.toFixed(2), +p.y.toFixed(2), p.alive ? 1 : 0])
    const bodies = this.bodies.map(b => [b.id, +b.x.toFixed(2), +b.y.toFixed(2)])
    const forLiving = JSON.stringify({ t: 'p', p: living, b: bodies })
    const forGhosts = JSON.stringify({ t: 'p', p: everyone, b: bodies })
    for (const p of all) if (p.ws) { try { p.ws.send(p.alive ? forLiving : forGhosts) } catch { /* */ } }
  }
}
