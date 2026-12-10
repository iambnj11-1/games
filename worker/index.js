// games Worker. Static files (menu + every game) are served straight from dist/.
// Only /api/* reaches this code (see run_worker_first in wrangler.jsonc).
// /api/rat/* is the room server for "Who's the Rat?": one Durable Object per room code.
export { RatRoom } from './room.js'

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ' // no I or O, they look like 1 and 0

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
}
const roomFor = (env, code) => env.RAT_ROOMS.get(env.RAT_ROOMS.idFromName(code))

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
    if (parts[0] === 'api') return json({ error: 'Not found' }, 404)
    return env.ASSETS.fetch(request)
  },
}
