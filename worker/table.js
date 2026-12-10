// One online board-game room (Connect Four or Checkers) for two players.
// The room checks every move with online/rules.js and sends both players the new board.
// The game is saved in the room's storage, so a dropped phone can come back to it.
import { DurableObject } from 'cloudflare:workers'
import { GAMES, sameMove } from '../online/rules.js'

const ROOM_TTL = 24 * 3600 * 1000 // an untouched room code can be handed out again after a day
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n)
const tok = () => crypto.randomUUID().replace(/-/g, '')

export class TableRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.sockets = new Map() // ws -> seat (0 | 1)
    this.data = null
    ctx.blockConcurrencyWhile(async () => { this.data = (await ctx.storage.get('data')) || null })
  }

  async save() { this.data.touched = Date.now(); await this.ctx.storage.put('data', this.data) }

  async fetch(request) {
    const url = new URL(request.url)
    if (url.pathname === '/claim') {
      const game = url.searchParams.get('game')
      if (!GAMES[game]) return new Response('bad game', { status: 400 })
      if (this.data && Date.now() - this.data.touched < ROOM_TTL) return new Response('taken', { status: 409 })
      this.data = { game, seats: [null, null], starter: 0, score: [0, 0, 0], rematch: [false, false], state: GAMES[game].init(0) }
      await this.save()
      return new Response('ok')
    }
    const pair = new WebSocketPair()
    const [client, server] = Object.values(pair)
    server.accept()
    if (!this.data) {
      this.sendWs(server, { t: 'error', msg: 'No room with that code. Check the letters or make a new room.' })
      server.close(1000, 'no room')
      return new Response(null, { status: 101, webSocket: client })
    }
    server.addEventListener('message', e => { this.onMessage(server, e.data).catch(err => console.log('room error', err?.message)) })
    const gone = () => { if (this.sockets.delete(server)) this.broadcast() }
    server.addEventListener('close', gone)
    server.addEventListener('error', gone)
    return new Response(null, { status: 101, webSocket: client })
  }

  sendWs(ws, msg) { try { ws.send(JSON.stringify(msg)) } catch { /* closed */ } }

  view(seat) {
    const d = this.data, online = [false, false]
    for (const s of this.sockets.values()) online[s] = true
    return {
      t: 'state', game: d.game, you: seat, state: d.state, score: d.score, rematch: d.rematch,
      seats: d.seats.map((s, i) => s && { name: s.name, online: online[i] }),
    }
  }
  broadcast() { for (const [ws, seat] of this.sockets) this.sendWs(ws, this.view(seat)) }

  async onMessage(ws, raw) {
    let m; try { m = JSON.parse(raw) } catch { return }
    if (typeof raw !== 'string' || raw.length > 2000 || !m || typeof m !== 'object') return
    const d = this.data, rules = GAMES[d.game]
    if (m.t === 'hello') {
      const name = clean(m.name, 16) || 'Player'
      let seat = d.seats.findIndex(s => s && m.token && s.token === m.token)
      if (seat < 0) {
        seat = d.seats.findIndex(s => !s)
        if (seat < 0) { this.sendWs(ws, { t: 'error', msg: 'This room already has two players.' }); ws.close(1000, 'full'); return }
        d.seats[seat] = { name, token: tok() }
      } else d.seats[seat].name = name
      // One connection per seat: an older tab for the same seat is closed.
      for (const [other, s] of this.sockets) if (s === seat && other !== ws) { this.sockets.delete(other); try { other.close(1000, 'replaced') } catch {} }
      this.sockets.set(ws, seat)
      await this.save()
      this.sendWs(ws, { t: 'welcome', seat, token: d.seats[seat].token })
      this.broadcast()
      return
    }
    const seat = this.sockets.get(ws)
    if (seat === undefined) return
    if (m.t === 'move') {
      const s = d.state
      if (s.over || s.turn !== seat || !d.seats[0] || !d.seats[1]) return this.sendWs(ws, this.view(seat))
      if (!rules.legal(s).some(x => sameMove(x, m.move))) return this.sendWs(ws, this.view(seat))
      d.state = rules.apply(s, m.move)
      if (d.state.over) { if (d.state.over.draw) d.score[2]++; else d.score[d.state.over.winner]++ }
      await this.save(); this.broadcast()
    } else if (m.t === 'rematch') {
      if (!d.state.over) return
      d.rematch[seat] = true
      if (d.rematch[0] && d.rematch[1]) {
        d.starter = 1 - d.starter; d.rematch = [false, false]; d.state = rules.init(d.starter)
      }
      await this.save(); this.broadcast()
    } else if (m.t === 'ping') this.sendWs(ws, { t: 'pong' })
  }
}
