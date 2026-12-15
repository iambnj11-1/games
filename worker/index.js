// games Worker. Static files (menu + every game) are served straight from dist/.
// Only /api/* reaches this code (see run_worker_first in wrangler.jsonc).
// /api/rat/* is the room server for "Who's the Rat?": one Durable Object per room code.
// /api/table/* is the room server for the online board games (worker/table.js):
// Connect Four, Checkers, Tic-Tac-Toe, Chess, Sea Battle, and Dominoes (played on its own page).
export { RatRoom } from './room.js'
export { TableRoom } from './table.js'
import { GAMES } from './games.js'

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ' // no I or O, they look like 1 and 0

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
}
const roomFor = (env, code) => env.RAT_ROOMS.get(env.RAT_ROOMS.idFromName(code))
const tableFor = (env, code) => env.TABLE_ROOMS.get(env.TABLE_ROOMS.idFromName(code))
const newCode = () => { let c = ''; for (let i = 0; i < 4; i++) c += LETTERS[Math.floor(Math.random() * LETTERS.length)]; return c }

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const parts = url.pathname.split('/').filter(Boolean) // ['api','rat',...]

    if (parts[1] === 'rat') {
      // POST /api/rat/new -> { code } for an empty room
      if (parts[2] === 'new' && request.method === 'POST') {
        for (let tries = 0; tries < 8; tries++) {
          let code = ''
          for (let i = 0; i < 4; i++) code += LETTERS[Math.floor(Math.random() * LETTERS.length)]
          const res = await roomFor(env, code).fetch('https://room/claim', { method: 'POST' })
          if (res.ok) return json({ code })
        }
        return json({ error: 'Could not make a room, try again.' }, 503)
      }
      // GET /api/rat/ws/ABCD (WebSocket)
      if (parts[2] === 'ws' && /^[A-Z]{4}$/.test(parts[3] || '')) {
        if (request.headers.get('Upgrade') !== 'websocket') return json({ error: 'Expected a WebSocket' }, 426)
        return roomFor(env, parts[3]).fetch(request)
      }
    }
    if (parts[1] === 'table') {
      // POST /api/table/new?game=c4|checkers|ttt|chess|sea -> { code }
      if (parts[2] === 'new' && request.method === 'POST') {
        const game = url.searchParams.get('game')
        if (!Object.hasOwn(GAMES, game)) return json({ error: 'Unknown game' }, 400)
        for (let tries = 0; tries < 8; tries++) {
          const code = newCode()
          const res = await tableFor(env, code).fetch('https://room/claim?game=' + game, { method: 'POST' })
          if (res.ok) return json({ code })
        }
        return json({ error: 'Could not make a room, try again.' }, 503)
      }
      // GET /api/table/ws/ABCD (WebSocket)
      if (parts[2] === 'ws' && /^[A-Z]{4}$/.test(parts[3] || '')) {
        if (request.headers.get('Upgrade') !== 'websocket') return json({ error: 'Expected a WebSocket' }, 426)
        return tableFor(env, parts[3]).fetch(request)
      }
    }
    if (parts[0] === 'api') return json({ error: 'Not found' }, 404)
    return env.ASSETS.fetch(request)
  },
}
