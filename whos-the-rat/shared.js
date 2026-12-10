// Shared by the game page and the room server (worker/room.js).
// The hotel map is built from rooms + hallways on a tile grid. 1 unit = 1 tile.

export const W = 48, H = 32
export const SPEED = 4.2          // tiles per second
export const RADIUS = 0.38        // player body radius in tiles
export const KO_RANGE = 1.6
export const REPORT_RANGE = 2.2
export const USE_RANGE = 1.6
export const KO_COOLDOWN = 25     // seconds
export const MEETING_SECONDS = 80
export const MIN_PLAYERS = 4
export const MAX_PLAYERS = 8
export const TASKS_EACH = 4

export const ROOMS = [
  { name: 'Kitchen',     x: 2,  y: 2,  w: 10, h: 7, color: '#2b2a24' },
  { name: 'Ballroom',    x: 17, y: 2,  w: 14, h: 8, color: '#2e2430' },
  { name: 'Bar',         x: 36, y: 2,  w: 10, h: 7, color: '#2c2119' },
  { name: 'Office',      x: 2,  y: 13, w: 10, h: 7, color: '#1f2a26' },
  { name: 'Lobby',       x: 17, y: 13, w: 14, h: 8, color: '#30281a' },
  { name: 'Vault',       x: 36, y: 13, w: 10, h: 7, color: '#1e2433' },
  { name: 'Boiler Room', x: 2,  y: 24, w: 10, h: 6, color: '#2f1f1c' },
  { name: 'Garage',      x: 17, y: 25, w: 14, h: 6, color: '#23262b' },
  { name: 'Laundry',     x: 36, y: 24, w: 10, h: 6, color: '#212a31' },
]
const HALLS = [
  [12, 4, 5, 3], [31, 4, 5, 3], [12, 15, 5, 3], [31, 15, 5, 3], [12, 26, 5, 3], [31, 26, 5, 3],
  [5, 9, 3, 4], [39, 9, 3, 4], [22, 10, 3, 3], [22, 21, 3, 4], [5, 20, 3, 4], [39, 20, 3, 4],
]
export const HALL_COLOR = '#1a1b20'

// 0 = wall, 1 = hallway, 2+ = room index + 2
export const GRID = (() => {
  const g = new Uint8Array(W * H)
  HALLS.forEach(([x, y, w, h]) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j * W + i] = 1 })
  ROOMS.forEach((r, k) => { for (let j = r.y; j < r.y + r.h; j++) for (let i = r.x; i < r.x + r.w; i++) g[j * W + i] = k + 2 })
  return g
})()

export function tileAt(x, y) {
  const i = Math.floor(x), j = Math.floor(y)
  if (i < 0 || j < 0 || i >= W || j >= H) return 0
  return GRID[j * W + i]
}
export function open(x, y, r = RADIUS) {
  return tileAt(x - r, y - r) && tileAt(x + r, y - r) && tileAt(x - r, y + r) && tileAt(x + r, y + r)
}
export function roomName(x, y) {
  const t = tileAt(x, y)
  return t >= 2 ? ROOMS[t - 2].name : 'Hallway'
}

// Chore stations. kind: wires | code | hold | order
export const STATIONS = [
  { id: 'coffee',   x: 3.5,  y: 3.2,  kind: 'hold',  label: 'Brew the coffee' },
  { id: 'chairs',   x: 29.5, y: 3.2,  kind: 'order', label: 'Stack the chairs' },
  { id: 'register', x: 44.5, y: 3.2,  kind: 'code',  label: 'Open the register' },
  { id: 'files',    x: 3.5,  y: 18.6, kind: 'order', label: 'File the papers' },
  { id: 'switch',   x: 18.5, y: 14.2, kind: 'wires', label: 'Fix the switchboard' },
  { id: 'safe',     x: 44.5, y: 18.6, kind: 'code',  label: 'Check the safe' },
  { id: 'fuses',    x: 3.5,  y: 28.6, kind: 'wires', label: 'Fix the fuse box' },
  { id: 'car',      x: 29.5, y: 29.6, kind: 'hold',  label: 'Fill up the car' },
  { id: 'washer',   x: 44.5, y: 28.6, kind: 'hold',  label: 'Run the washer' },
]
export const BELL = { x: 24, y: 16.6, label: 'Front desk bell' }
export const SPAWN = { x: 24, y: 18.2 }
export function spawnPoint(i, n) {
  const a = (i / Math.max(1, n)) * Math.PI * 2
  return { x: SPAWN.x + Math.cos(a) * 2.2, y: SPAWN.y - 0.6 + Math.sin(a) * 1.4 }
}

export const COLORS = [
  { name: 'Red', hex: '#d9534f' }, { name: 'Blue', hex: '#4a7fd9' }, { name: 'Green', hex: '#58b368' },
  { name: 'Gold', hex: '#e2b54a' }, { name: 'Pink', hex: '#e07ab8' }, { name: 'Teal', hex: '#3fb7b0' },
  { name: 'Orange', hex: '#e08a3c' }, { name: 'White', hex: '#e8e4da' },
]
