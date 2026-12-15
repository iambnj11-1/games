// =====================================
// DOWNTOWN DASH: Paperboy 3D racing through the neon Downtown city.
//
// How it fits together:
//   - The city itself comes from ./city/ (copied from Block Rush FPS). loadDowntownCity()
//     hands back one THREE.Group with every building, plus a list of collision boxes.
//   - The race is a loop of glowing GATES at street corners. Ride through them in order.
//   - Riders move freely on the streets (no fixed track). They bump off buildings using
//     the city's collision boxes.
//   - Papers can be thrown LEFT (Q / LB) or RIGHT (E / RB): at mailboxes for boost,
//     or at a rival to make them wobble.
//   - Kick (F / X) hits the rider right beside you. Rivals kick back.
//
// The rider model, sounds and controls are shared with the Maple Lane race (main.js).
// =====================================
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { loadDowntownCity } from './city/downtown.js'
import { makeRider, animateRider, makePaper } from './models.js'
import { makeInput, makeSound } from './input.js'

// ---------- tuning (change numbers here) ----------
const LAPS = 3
const TOP_SPEED = 23 // meters per second when pedaling
const BOOST_SPEED = 34
const BOOST_TIME = 1.2 // seconds per boost
const ACCEL = 14
const BRAKE = 30
const TURN = 2.3 // radians per second at full steer
const BRAKE_TURN = 1.75 // steering is this much sharper while braking (swing round corners)
const RIDER_R = 0.5 // rider size for bumping into walls
const BAG_SIZE = 12 // papers per lap
const BOOST_PER_PAPER = 25, BOOST_PER_SPLAT = 10, BOOST_PER_KICK = 10
const KICK_SIDE = 2.9, KICK_ALONG = 2.4 // how close beside you someone must be to kick them
const KICK_COOLDOWN = 0.7
const STUN_TIME = 0.9 // seconds a rider wobbles after a kick or a paper
const GATE_R = 9 // how close to a gate's center counts as passing it

// How the rivals ride. base = top speed; catch = extra speed when behind you;
// ease = slower when far ahead of you; kickEvery = seconds between their kicks.
const DIFFICULTY = {
  easy: { label: 'Easy', base: 19.5, catch: 1.08, ease: 0.86, kickEvery: 6 },
  normal: { label: 'Normal', base: 21.5, catch: 1.12, ease: 0.93, kickEvery: 4 },
  hard: { label: 'Hard', base: 23.6, catch: 1.12, ease: 0.96, kickEvery: 2.6 },
}
const RIVALS = [
  { name: 'Rosa', skill: 1.03, mean: 1, colors: { shirt: 0x3faa55, cap: 0xffd23f, bike: 0x3faa55, pants: 0x5a4632, skin: 0xb07a52 } },
  { name: 'Theo', skill: 1.01, mean: 1, colors: { shirt: 0x2f7de1, cap: 0x1f4fa8, bike: 0x2fbfe1, pants: 0x3c3c3c, skin: 0xe8b98f } },
  { name: 'Jaz', skill: 0.99, mean: 1, colors: { shirt: 0x7b3fbf, cap: 0x7b3fbf, bike: 0xff7ac8, pants: 0x2b2b44, skin: 0x6b4128 } },
  // Dex is the bruiser: a bit slower, kicks a lot more
  { name: 'Dex', skill: 0.97, mean: 0.55, colors: { shirt: 0x1fc7b6, cap: 0x0f6b62, bike: 0x111111, pants: 0x6b4a2b, skin: 0x5a3720 } },
]
const DOT_COLORS = ['#3faa55', '#2f7de1', '#a05ce6', '#1fc7b6']
const SAVE_KEY = 'pb3d.downtown.v1'

// ---------- the race route ----------
// Street corners in order, as [x, z] in meters (see city/layouts.js: avenues run north-south
// at x = -66, -33, 0, 33, 66 and streets run east-west at z = -60, -30, 0, 30, 60).
// Each corner shares an x or a z with the one before it, so you always ride straight down a road.
const ROUTE = [[0, -30], [-33, -30], [-33, -60], [66, -60], [66, 0], [33, 0], [33, 60], [0, 60]]
const FINISH = [0, 45] // start/finish line on the avenue, between the last corner and the first
const GATES = [...ROUTE, FINISH].map(([x, z]) => new THREE.Vector3(x, 0, z))
const NG = GATES.length
// distance from the gate before to each gate (the first gate's "before" is the finish line)
const SEG = GATES.map((g, i) => g.distanceTo(GATES[(i + NG - 1) % NG]))
const LAP_LEN = SEG.reduce((a, b) => a + b, 0)

// ---------- setup ----------
const $ = id => document.getElementById(id)
const stage = $('stage')
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
renderer.toneMapping = THREE.ACESFilmicToneMapping
stage.prepend(renderer.domElement)

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(68, 1, 0.3, 600)

// The city, plus the dusk lighting it suggests
const city = loadDowntownCity()
bakeStatic(city.group)
scene.add(city.group)
const look = city.lighting
renderer.toneMappingExposure = look.exposure
scene.background = skyTexture(look.skyStops)
scene.fog = new THREE.FogExp2(look.fog.color, look.fog.density)
scene.add(new THREE.HemisphereLight(look.hemi.sky, look.hemi.ground, look.hemi.intensity))
const sun = new THREE.DirectionalLight(look.sun.color, look.sun.intensity)
sun.position.set(...look.sun.position)
scene.add(sun)
// city.colliders are THREE.Box3 boxes (min/max corners). Skip flat ones nobody can hit.
const boxes = city.colliders.filter(b => b.max.y > 0.3)

// Merge every mesh that shares a material into one big mesh.
// The city is built from about 2,000 little boxes; the GPU is much happier drawing ~150 big ones.
// (A "draw call" is one request to the GPU. Fewer draw calls = higher frame rate.)
function bakeStatic(group) {
  group.updateMatrixWorld(true)
  const byMat = new Map()
  group.traverse(o => {
    if (!o.isMesh) return
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld) // move the shape to where it sits in the world
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k)
    if (!byMat.has(o.material)) byMat.set(o.material, [])
    byMat.get(o.material).push(g.index ? g : g.toNonIndexed())
  })
  group.clear()
  for (const [mat, geos] of byMat) {
    const indexed = geos.filter(g => g.index), loose = geos.filter(g => !g.index)
    for (const list of [indexed, loose]) if (list.length) group.add(new THREE.Mesh(mergeGeometries(list), mat))
  }
}

// Dusk sky: a vertical color gradient painted on a canvas
function skyTexture(stops) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256
  const g = c.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 256)
  for (const [at, col] of stops) grad.addColorStop(at, col)
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}

// Glowing material: MeshBasicMaterial ignores lights; toneMapped:false keeps it bright
const glow = (hex, opacity = 1) => new THREE.MeshBasicMaterial({
  color: new THREE.Color(hex).multiplyScalar(1.4), toneMapped: false, transparent: opacity < 1, opacity, depthWrite: opacity >= 1,
})

// ---------- gates (light beams at each corner) ----------
const beamGeo = new THREE.CylinderGeometry(2.4, 2.4, 60, 20, 1, true)
const ringGeo = new THREE.RingGeometry(3.6, 4.4, 32)
const gateMats = { next: glow(0xffd93d, 0.32), later: glow(0x38bdf8, 0.07), ringNext: glow(0xffd93d, 0.9), ringLater: glow(0x38bdf8, 0.35) }
const gates = GATES.map((p, i) => {
  const beam = new THREE.Mesh(beamGeo, gateMats.later)
  beam.position.set(p.x, 30, p.z)
  const ring = new THREE.Mesh(ringGeo, gateMats.ringLater)
  ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, 0.06, p.z)
  scene.add(beam, ring)
  return { pos: p, beam, ring, finish: i === NG - 1 }
})
// Checkered banner over the start/finish line
{
  const c = document.createElement('canvas'); c.width = 128; c.height = 16
  const g = c.getContext('2d')
  for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 8, y * 8, 8, 8) }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(11, 1.4), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false }))
  banner.position.set(FINISH[0], 6, FINISH[1])
  const poleM = new THREE.MeshLambertMaterial({ color: 0x27303f })
  for (const sx of [-5.6, 5.6]) {
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.25, 6.7, 0.25), poleM)
    pole.position.set(FINISH[0] + sx, 3.35, FINISH[1]); scene.add(pole)
  }
  const line = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.2), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }))
  line.rotation.x = -Math.PI / 2; line.position.set(FINISH[0], 0.05, FINISH[1])
  scene.add(banner, line)
}

// Big arrow floating over your head, pointing at the next gate
const arrow = new THREE.Group()
{
  const m = glow(0xffd93d)
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.0, 4), m)
  head.rotation.x = Math.PI / 2; head.position.z = 0.6
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.9), m)
  tail.position.z = -0.2
  arrow.add(head, tail)
  scene.add(arrow)
}

// ---------- mailboxes along the sidewalks ----------
// Placed every ~13 m down each road of the route, skipping crossings, randomly on either side.
let seed = 99
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const mailboxes = []
{
  const avenues = city.layout.avenues, streets = city.layout.streets
  const nearCrossing = (x, z) => avenues.some(a => Math.abs(x - a) < 9) && streets.some(s => Math.abs(z - s) < 9)
  for (let i = 0; i < ROUTE.length; i++) {
    const a = GATES[i], b = GATES[(i + 1) % ROUTE.length]
    const dir = new THREE.Vector3().subVectors(b, a), len = dir.length(); dir.normalize()
    const side = new THREE.Vector3(-dir.z, 0, dir.x)
    for (let d = 11; d < len - 9; d += 13) {
      for (const s of [-1, 1]) {
        if (rnd() < 0.45) continue
        const p = a.clone().addScaledVector(dir, d + (rnd() - 0.5) * 3).addScaledVector(side, s * 6.0)
        if (nearCrossing(p.x, p.z)) continue
        if (boxes.some(bx => p.x > bx.min.x - 0.5 && p.x < bx.max.x + 0.5 && p.z > bx.min.z - 0.5 && p.z < bx.max.z + 0.5)) continue
        mailboxes.push({ pos: p, delivered: false })
      }
    }
  }
}
const mbPost = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 1.1, 0.14), new THREE.MeshLambertMaterial({ color: 0x3a3f48 }), mailboxes.length)
const mbBox = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.45, 0.75), new THREE.MeshLambertMaterial({ color: 0xffffff }), mailboxes.length)
const mbFlag = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.45, 0.16), new THREE.MeshBasicMaterial({ color: 0xff3b3b, toneMapped: false }), mailboxes.length)
const dummy = new THREE.Object3D()
const MB_BLUE = new THREE.Color(0x3d7dff), MB_GREEN = new THREE.Color(0x3dff7a)
function drawMailbox(i) {
  const m = mailboxes[i]
  dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1)
  dummy.position.set(m.pos.x, 0.55, m.pos.z); dummy.updateMatrix(); mbPost.setMatrixAt(i, dummy.matrix)
  dummy.position.y = 1.3; dummy.updateMatrix(); mbBox.setMatrixAt(i, dummy.matrix)
  mbBox.setColorAt(i, m.delivered ? MB_GREEN : MB_BLUE)
  dummy.position.set(m.pos.x + 0.3, m.delivered ? 1.75 : 1.35, m.pos.z)
  dummy.rotation.z = m.delivered ? 0 : Math.PI / 2
  dummy.updateMatrix(); mbFlag.setMatrixAt(i, dummy.matrix)
  mbPost.instanceMatrix.needsUpdate = mbBox.instanceMatrix.needsUpdate = mbFlag.instanceMatrix.needsUpdate = true
  mbBox.instanceColor.needsUpdate = true
}
mailboxes.forEach((_, i) => drawMailbox(i))
scene.add(mbPost, mbBox, mbFlag)

// Green rings that show which mailbox (or rival) a left / right throw would go to
const aimRings = [-1, 1].map(() => {
  const r = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.11, 8, 24), glow(0x3dff7a))
  r.visible = false; scene.add(r); return r
})

// ---------- "POW!" and "SPLAT!" pop-up words ----------
function wordTexture(text, fill, stroke) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128
  const g = c.getContext('2d')
  g.font = '900 72px Impact, "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.lineWidth = 12; g.strokeStyle = stroke; g.strokeText(text, 128, 66)
  g.fillStyle = fill; g.fillText(text, 128, 66)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}
const WORDS = { pow: wordTexture('POW!', '#ffd93d', '#b3122b'), splat: wordTexture('SPLAT!', '#ffffff', '#2f6fd6'), whiff: wordTexture('whiff', '#cfd8e3', '#333') }
const pops = Array.from({ length: 6 }, () => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: WORDS.pow, depthTest: false, transparent: true, toneMapped: false }))
  s.visible = false; s.renderOrder = 10; scene.add(s)
  return { s, t: 0 }
})
let popNext = 0
function pop(word, at) {
  const p = pops[popNext++ % pops.length]
  p.s.material.map = WORDS[word]; p.s.position.copy(at); p.t = 0.7; p.s.visible = true
}
function updatePops(dt) {
  for (const p of pops) {
    if (!p.s.visible) continue
    p.t -= dt
    const k = Math.min(1, (0.7 - p.t) * 8) // pop in fast
    p.s.scale.set(3 * k, 1.5 * k, 1); p.s.position.y += dt * 1.2
    p.s.material.opacity = Math.min(1, p.t * 3)
    if (p.t <= 0) p.s.visible = false
  }
}

// ---------- riders ----------
function makeRacer(colors, isPlayer) {
  const r = makeRider(colors)
  scene.add(r.group)
  return {
    ...r, isPlayer, pos: new THREE.Vector3(), push: new THREE.Vector3(), heading: Math.PI, speed: 0, steer: 0,
    boostT: 0, stunT: 0, kickT: 0, kickSide: 0, kickCd: 0, gatesDone: 0, prog: 0, finish: 0, stuckT: 0,
  }
}
const player = makeRacer({}, true)
player.name = 'You'
const rivals = RIVALS.map((c, i) => Object.assign(makeRacer(c.colors, false), { name: c.name, skill: c.skill, mean: c.mean, color: DOT_COLORS[i], lane: 0 }))
const racers = [player, ...rivals]
const papers = [] // flying newspapers

// ---------- game state ----------
const input = makeInput($('touch'))
const sound = makeSound()
const save = (() => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {} } catch { return {} } })()
save.best = save.best || {}
const writeSave = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save))
let diff = DIFFICULTY[save.diff] ? save.diff : 'normal'
const G = { mode: 'menu', paused: false, t: 0, count: 0, meter: 33.4, lap: 1, toastT: 0, bumpCd: 0, bag: BAG_SIZE, delivered: 0, kicks: 0, kicked: 0, splats: 0 }

// Start grid behind the finish line, facing north (-z). [x, z] for 5 riders; you start 4th.
const GRID = [[-1.6, 48], [1.6, 48], [-1.6, 51.5], [1.6, 51.5], [0, 55]]
const PLAYER_SLOT = 3
function placeAll() {
  const rivalSlots = GRID.map((_, i) => i).filter(i => i !== PLAYER_SLOT)
  for (const r of racers) {
    const [x, z] = GRID[r.isPlayer ? PLAYER_SLOT : rivalSlots[rivals.indexOf(r)]]
    r.pos.set(x, 0, z); r.push.set(0, 0, 0); r.heading = Math.PI
    Object.assign(r, { speed: 0, boostT: 0, stunT: 0, kickT: 0, kickCd: 2 + rnd() * 3, gatesDone: 0, prog: 0, finish: 0, stuckT: 0 })
    if (!r.isPlayer) r.lane = (rnd() - 0.5) * 2.8
  }
}
function resetRace() {
  placeAll()
  for (const p of papers) scene.remove(p.mesh)
  papers.length = 0
  mailboxes.forEach((m, i) => { m.delivered = false; drawMailbox(i) })
  Object.assign(G, { mode: 'countdown', count: 3.2, t: 0, clock: 0, meter: 33.4, lap: 1, bag: BAG_SIZE, delivered: 0, kicks: 0, kicked: 0, splats: 0, paused: false, lastBeep: 0 })
  for (const id of ['menu', 'done', 'pause']) $(id).classList.add('hidden')
  $('hud').classList.remove('hidden')
  $('touch').classList.toggle('hidden', !input.usedTouch && !matchMedia('(pointer: coarse)').matches)
  snapCamera()
}
function toast(text, t = 1.2) { $('toast').textContent = text; $('toast').classList.add('on'); G.toastT = t }

// ---------- small math helpers ----------
const fwdOf = (h, out = new THREE.Vector3()) => out.set(Math.sin(h), 0, Math.cos(h)) // the way a rider faces
const rightOf = (h, out = new THREE.Vector3()) => out.set(-Math.cos(h), 0, Math.sin(h)) // their right hand side
const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const tmpV = new THREE.Vector3(), tmpF = new THREE.Vector3(), tmpR = new THREE.Vector3()

// Push a rider (a circle) out of any city box it overlaps. Returns the push direction, or null.
const hitN = new THREE.Vector3()
function collideCity(p, radius) {
  let hit = null
  for (const b of boxes) {
    if (p.x < b.min.x - radius || p.x > b.max.x + radius || p.z < b.min.z - radius || p.z > b.max.z + radius) continue
    // closest point of the box to the rider
    const cx = clamp(p.x, b.min.x, b.max.x), cz = clamp(p.z, b.min.z, b.max.z)
    const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz)
    if (d >= radius) continue
    if (d > 1e-5) { p.x += (dx / d) * (radius - d); p.z += (dz / d) * (radius - d); hitN.set(dx / d, 0, dz / d) }
    else {
      // center is inside the box: leave by the nearest side
      const opts = [[b.min.x - radius - p.x, 0], [b.max.x + radius - p.x, 0], [0, b.min.z - radius - p.z], [0, b.max.z + radius - p.z]]
      const [ox, oz] = opts.reduce((m, o) => (Math.abs(o[0] + o[1]) < Math.abs(m[0] + m[1]) ? o : m))
      p.x += ox; p.z += oz; hitN.set(Math.sign(ox), 0, Math.sign(oz))
    }
    hit = hitN
  }
  return hit
}

// Ride one step: speed, steering and bumping into things. Used by you and the rivals.
function ride(r, dt, steer, top, brake) {
  if (r.boostT > 0) { r.boostT -= dt; top = BOOST_SPEED }
  if (r.stunT > 0) { r.stunT -= dt; top *= 0.55; steer += Math.sin(G.t * 22) * 0.6 } // wobbly!
  if (brake > 0) r.speed = Math.max(0, r.speed - BRAKE * brake * dt)
  else if (r.speed < top) r.speed = Math.min(top, r.speed + (r.boostT > 0 ? ACCEL * 3 : ACCEL) * dt)
  else r.speed = Math.max(top, r.speed - 18 * dt)

  // steering: a little weaker at top speed, sharper while braking
  const grip = Math.max(0.6, 1 - (r.speed / 40) * 0.3) * (brake > 0 ? BRAKE_TURN : 1)
  r.heading -= clamp(steer, -1, 1) * TURN * grip * dt
  r.steer = steer
  const f = fwdOf(r.heading, tmpF)
  r.pos.addScaledVector(f, r.speed * dt).addScaledVector(r.push, dt)
  r.push.multiplyScalar(Math.exp(-5 * dt)) // sideways knock from a kick fades out

  const n = collideCity(r.pos, RIDER_R)
  if (n) {
    const head = -f.dot(n) // 1 = rode straight into the wall, 0 = scraping along it
    if (head > 0.55 && r.speed > 9) {
      r.speed *= 0.45
      if (r.isPlayer && G.bumpCd <= 0) { sound.bump(); toast('Bonk!', 0.5); input.rumble(0.8, 0.5, 180); G.bumpCd = 0.6 }
    } else r.speed *= 1 - head * 3 * dt
    // turn the bike to slide along the wall instead of sticking to it (only while moving,
    // so a stopped rider can still steer away)
    if (r.speed > 4) {
      const along = Math.atan2(-n.z, n.x) // wall direction, one way...
      const a1 = wrapAngle(along - r.heading), a2 = wrapAngle(along + Math.PI - r.heading)
      r.heading += (Math.abs(a1) < Math.abs(a2) ? a1 : a2) * Math.min(1, dt * 6)
    }
  }
  // mailbox posts
  for (const m of mailboxes) {
    tmpV.subVectors(r.pos, m.pos).setY(0)
    const d = tmpV.length()
    if (d < RIDER_R + 0.3 && d > 1e-4) { r.pos.addScaledVector(tmpV.normalize(), RIDER_R + 0.3 - d); r.speed *= 0.8 }
  }
}

// riders bump each other apart
function separate() {
  for (let i = 0; i < racers.length; i++) for (let j = i + 1; j < racers.length; j++) {
    const a = racers[i], b = racers[j]
    tmpV.subVectors(a.pos, b.pos).setY(0)
    const d = tmpV.length(), min = 1.2
    if (d < min && d > 1e-4) {
      tmpV.multiplyScalar((min - d) / d / 2)
      a.pos.add(tmpV); b.pos.sub(tmpV)
    }
  }
}

// Gates: count them as you pass, and work out how far along the race each rider is
function updateGates(r) {
  const gi = r.gatesDone % NG
  const g = GATES[gi]
  const d = Math.hypot(r.pos.x - g.x, r.pos.z - g.z)
  // the finish line is a line across the avenue: crossing it northbound counts
  const passed = gi === NG - 1 ? r.pos.z < g.z && Math.abs(r.pos.x - g.x) < 12 && d < 20 : d < GATE_R
  if (passed && !r.finish) {
    r.gatesDone++
    if (r.isPlayer && G.mode === 'race') onPlayerGate()
    if (r.gatesDone >= LAPS * NG) r.finish = G.clock
  }
  const ng = GATES[r.gatesDone % NG]
  const lapsDone = Math.floor(r.gatesDone / NG)
  let into = 0
  for (let i = 0; i < r.gatesDone % NG; i++) into += SEG[i]
  const seg = SEG[r.gatesDone % NG]
  r.prog = lapsDone * LAP_LEN + into + Math.max(0, seg - Math.hypot(r.pos.x - ng.x, r.pos.z - ng.z))
}
function onPlayerGate() {
  sound.checkpoint()
  const lap = Math.floor(player.gatesDone / NG) + 1
  if (player.gatesDone % NG === 0 && lap <= LAPS) {
    G.lap = lap; G.bag = BAG_SIZE
    mailboxes.forEach((m, i) => { m.delivered = false; drawMailbox(i) })
    toast(lap === LAPS ? 'Final lap! Bag refilled' : `Lap ${lap}: bag refilled`, 1.4)
  }
  highlightGates()
}
function highlightGates() {
  const next = player.gatesDone % NG
  gates.forEach((g, i) => {
    const on = i === next
    g.beam.material = on ? gateMats.next : gateMats.later
    g.ring.material = on ? gateMats.ringNext : gateMats.ringLater
  })
}

// Stuck against a car or a wall? After a few seconds, hop back onto the middle of the road.
function unstick(r, dt, tryingToGo) {
  r.stuckT = tryingToGo && r.speed < 3 ? r.stuckT + dt : 0
  if (r.stuckT < (r.isPlayer ? 3 : 2.5)) return
  const gi = r.gatesDone % NG, g = GATES[gi], prev = GATES[(gi + NG - 1) % NG]
  // the closest spot on the road line between the last gate and the next one
  tmpV.subVectors(g, prev)
  const k = clamp(tmpV.dot(tmpR.subVectors(r.pos, prev)) / tmpV.lengthSq(), 0, 0.9)
  r.pos.copy(prev).addScaledVector(tmpV, k)
  r.heading = Math.atan2(g.x - r.pos.x, g.z - r.pos.z); r.speed = 6; r.stuckT = 0; r.push.set(0, 0, 0)
  if (r.isPlayer) { toast('Back on the road!', 1); snapCamera() }
}

// ---------- you ----------
function updatePlayer(dt, inp) {
  const racing = G.mode === 'race'
  const gas = racing ? (player.boostT > 0 ? 1 : inp.gas) : 0
  ride(player, dt, racing ? inp.steer : 0, TOP_SPEED * gas, racing ? inp.brake : (G.mode === 'done' ? 1 : 0))
  if (racing && inp.boost && G.meter >= 33.3 && player.boostT < 0.3) {
    G.meter -= 33.34; player.boostT = BOOST_TIME; sound.boost(); input.rumble(0.2, 0.8, 400)
  }
  unstick(player, dt, racing && gas > 0.2 && !inp.brake)
}

// ---------- rivals ----------
function updateRival(r, dt) {
  const racing = G.mode === 'race' || G.mode === 'done'
  const D = DIFFICULTY[diff]
  const gi = r.gatesDone % NG
  const g = GATES[gi], prev = GATES[(gi + NG - 1) % NG]
  // aim at the gate, shifted sideways into the rider's own lane
  tmpV.subVectors(g, prev).normalize()
  const tx = g.x - tmpV.z * r.lane, tz = g.z + tmpV.x * r.lane
  const want = Math.atan2(tx - r.pos.x, tz - r.pos.z)
  const err = wrapAngle(want - r.heading)
  // slow down for the corner coming up
  const next = GATES[(gi + 1) % NG]
  const turnAhead = Math.abs(wrapAngle(Math.atan2(next.x - g.x, next.z - g.z) - Math.atan2(g.x - prev.x, g.z - prev.z)))
  const dist = Math.hypot(g.x - r.pos.x, g.z - r.pos.z)
  // rubber band: catch up when behind you, ease off when far ahead
  const gap = player.prog - r.prog
  const rubber = gap > 0 ? 1 + Math.min(1, gap / 60) * (D.catch - 1) : 1 - Math.min(1, -gap / 80) * (1 - D.ease)
  let top = D.base * r.skill * rubber
  if (turnAhead > 1 && dist < 16) top *= 0.62
  if (Math.abs(err) > 0.5) top *= 0.6
  if (!racing || r.finish) top = r.finish ? 8 : 0
  // rivals use their boost now and then on long straights
  if (racing && !r.finish && G.mode === 'race' && dist > 40 && Math.abs(err) < 0.15 && rnd() < dt * 0.08) r.boostT = BOOST_TIME
  ride(r, dt, clamp(-err * 2.4, -1, 1) * (racing ? 1 : 0), top, Math.abs(err) > 1.0 && r.speed > 10 ? 0.6 : 0)

  unstick(r, dt, racing && !r.finish && G.mode === 'race')

  // kicking: when you ride right beside them, they wind up and kick
  r.kickCd -= dt
  if (G.mode === 'race' && !r.finish && r.kickCd <= 0 && r.stunT <= 0) {
    const side = besideSide(r, player)
    if (side) {
      kick(r, player, side)
      r.kickCd = D.kickEvery * r.mean * (0.7 + rnd() * 0.6)
    }
  }
}

// Is `other` close beside `r`? Returns -1 (left), 1 (right) or 0 (not in reach)
function besideSide(r, other) {
  tmpV.subVectors(other.pos, r.pos)
  const along = tmpV.dot(fwdOf(r.heading, tmpF)), side = tmpV.dot(rightOf(r.heading, tmpR))
  if (Math.abs(along) > KICK_ALONG || Math.abs(side) > KICK_SIDE || Math.abs(side) < 0.4) return 0
  return Math.sign(side)
}

// A cartoon kick: the victim wobbles, slows down and gets knocked sideways
function kick(attacker, victim, side) {
  attacker.kickT = 0.35; attacker.kickSide = side
  victim.stunT = STUN_TIME
  victim.speed *= 0.55
  victim.push.copy(rightOf(attacker.heading, tmpR)).multiplyScalar(side * 7)
  pop('pow', tmpV.addVectors(attacker.pos, victim.pos).multiplyScalar(0.5).setY(2.6))
  sound.pow()
  if (victim.isPlayer) { G.kicked++; toast(`${attacker.name} kicked you!`, 0.9); input.rumble(1, 0.8, 260) }
  if (attacker.isPlayer) { G.kicks++; G.meter = Math.min(100, G.meter + BOOST_PER_KICK); input.rumble(0.5, 0.5, 120) }
}

function playerKick() {
  if (G.mode !== 'race' || player.kickCd > 0) return
  player.kickCd = KICK_COOLDOWN
  // kick whoever is closest beside you
  let best = null, side = 0, bd = Infinity
  for (const r of rivals) {
    const s = besideSide(player, r)
    const d = r.pos.distanceToSquared(player.pos)
    if (s && d < bd) { best = r; side = s; bd = d }
  }
  if (best) kick(player, best, side)
  else {
    player.kickT = 0.3; player.kickSide = player.kickSide > 0 ? -1 : 1
    pop('whiff', tmpV.copy(player.pos).setY(2.4)); sound.whiff()
  }
}

// ---------- newspapers (left or right) ----------
const PAPER_T = 0.55 // seconds in the air
// What would a throw to this side hit? A rival beside you first, then the nearest mailbox.
function throwTarget(side) {
  const f = fwdOf(player.heading, tmpF), rt = rightOf(player.heading, tmpR)
  let best = null, bd = Infinity
  for (const r of rivals) {
    tmpV.subVectors(r.pos, player.pos)
    const along = tmpV.dot(f), lat = tmpV.dot(rt) * side
    if (lat > 0.8 && lat < 9 && along > -3 && along < 10) { const d = tmpV.lengthSq(); if (d < bd) { bd = d; best = { rival: r, pos: r.pos } } }
  }
  if (best) return best
  for (const m of mailboxes) {
    if (m.delivered) continue
    tmpV.subVectors(m.pos, player.pos)
    const along = tmpV.dot(f), lat = tmpV.dot(rt) * side
    if (lat > 1.2 && lat < 10 && along > 1 && along < 18) { const d = tmpV.lengthSq(); if (d < bd) { bd = d; best = { mailbox: m, pos: m.pos } } }
  }
  return best
}
function throwPaper(side) {
  if (G.mode !== 'race') return
  if (G.bag <= 0) { toast('Bag empty!', 0.7); return }
  if ((G.throwCd || 0) > 0) return
  G.throwCd = 0.25; G.bag--
  sound.throw()
  const t = throwTarget(side)
  const start = player.pos.clone().setY(1.5)
  let land
  if (t?.rival) land = t.rival.pos.clone().addScaledVector(fwdOf(t.rival.heading), t.rival.speed * PAPER_T).setY(1.2)
  else if (t?.mailbox) land = t.mailbox.pos.clone().setY(1.4)
  else land = player.pos.clone().addScaledVector(rightOf(player.heading), side * 7).addScaledVector(fwdOf(player.heading), player.speed * PAPER_T).setY(0.15)
  // velocity so it arcs up and lands right on the spot after PAPER_T seconds (g = 20)
  const vel = land.clone().sub(start).divideScalar(PAPER_T)
  vel.y += 0.5 * 20 * PAPER_T
  const mesh = makePaper()
  mesh.position.copy(start); scene.add(mesh)
  papers.push({ mesh, vel, t: 0, target: t, landed: false })
}
function updatePapers(dt) {
  for (let i = papers.length - 1; i >= 0; i--) {
    const p = papers[i]
    if (p.landed) { p.t += dt; if (p.t > 6) { scene.remove(p.mesh); papers.splice(i, 1) } continue }
    p.t += dt
    p.vel.y -= 20 * dt
    p.mesh.position.addScaledVector(p.vel, dt)
    p.mesh.rotation.x += dt * 14; p.mesh.rotation.y += dt * 5
    if (p.t < PAPER_T) continue
    // it has arrived: did it hit?
    const t = p.target
    if (t?.mailbox && !t.mailbox.delivered) {
      t.mailbox.delivered = true; drawMailbox(mailboxes.indexOf(t.mailbox))
      G.delivered++; G.meter = Math.min(100, G.meter + BOOST_PER_PAPER)
      sound.deliver(); toast('Delivered! +Boost', 0.8)
      scene.remove(p.mesh); papers.splice(i, 1); continue
    }
    if (t?.rival && t.rival.pos.distanceTo(tmpV.copy(p.mesh.position).setY(0)) < 2.2) {
      t.rival.stunT = STUN_TIME * 0.8; t.rival.speed *= 0.7
      G.splats++; G.meter = Math.min(100, G.meter + BOOST_PER_SPLAT)
      pop('splat', tmpV.copy(t.rival.pos).setY(2.4)); sound.pow()
      scene.remove(p.mesh); papers.splice(i, 1); continue
    }
    p.landed = true; p.t = 0
    p.mesh.position.y = 0.15; p.mesh.rotation.set(0, p.mesh.rotation.y, Math.PI / 2)
  }
  // show where each side's throw would go
  for (const [k, side] of [[0, -1], [1, 1]]) {
    const t = G.mode === 'race' && G.bag > 0 ? throwTarget(side) : null
    aimRings[k].visible = !!t
    if (t) { aimRings[k].position.copy(t.pos).setY(2.6 + Math.sin(G.t * 6) * 0.15); aimRings[k].rotation.set(Math.PI / 2, 0, G.t * 3) }
    $(k ? 'aimR' : 'aimL').classList.toggle('on', !!t)
  }
}

// ---------- camera ----------
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3()
function cameraGoal() {
  const f = fwdOf(player.heading, tmpF)
  camPos.copy(player.pos).addScaledVector(f, -8).setY(4.4)
  camLook.copy(player.pos).addScaledVector(f, 6).setY(1.6)
  // keep the camera out of buildings: slide it toward the rider until it's in open air
  for (let k = 0; k < 8 && insideBox(camPos); k++) camPos.lerp(tmpV.copy(player.pos).setY(4.4), 0.25)
}
const insideBox = p => boxes.some(b => p.y < b.max.y && p.x > b.min.x - 0.4 && p.x < b.max.x + 0.4 && p.z > b.min.z - 0.4 && p.z < b.max.z + 0.4)
function snapCamera() { cameraGoal(); camera.position.copy(camPos); camera.lookAt(camLook); G.look = camLook.clone() }
function updateCamera(dt) {
  cameraGoal()
  camera.position.lerp(camPos, 1 - Math.exp(-7 * dt))
  G.look = (G.look || camLook.clone()).lerp(camLook, 1 - Math.exp(-12 * dt))
  camera.lookAt(G.look)
  const fov = player.boostT > 0 ? 82 : 68 + Math.min(6, player.speed / 6)
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 5)
  camera.updateProjectionMatrix()
}

// ---------- HUD ----------
const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`
const ord = n => n + ([, 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th')
function standings() {
  return [...racers].sort((a, b) => {
    if (a.finish && b.finish) return a.finish - b.finish
    if (a.finish || b.finish) return a.finish ? -1 : 1
    return b.prog - a.prog
  })
}
const place = () => standings().indexOf(player) + 1

// minimap: the street grid, the route in yellow, gates and riders as dots (north is up)
const mini = (() => {
  const H = city.layout.half + 1, W = 100, s = W / (2 * H)
  const tx = x => ((x + H) * s).toFixed(1), tz = z => ((z + H) * s).toFixed(1)
  let svg = `<rect x="0" y="0" width="${W}" height="${W}" rx="6" fill="rgba(11,12,16,.55)"/>`
  for (const x of city.layout.avenues) svg += `<line x1="${tx(x)}" y1="0" x2="${tx(x)}" y2="${W}" stroke="rgba(255,255,255,.18)" stroke-width="3"/>`
  for (const z of city.layout.streets) svg += `<line x1="0" y1="${tz(z)}" x2="${W}" y2="${tz(z)}" stroke="rgba(255,255,255,.18)" stroke-width="3"/>`
  const pts = GATES.map(g => `${tx(g.x)},${tz(g.z)}`).join(' ')
  svg += `<polygon points="${pts}" fill="none" stroke="#ffd93d" stroke-width="2.2" stroke-linejoin="round"/>`
  svg += `<circle id="mmGate" r="4" fill="none" stroke="#fff" stroke-width="1.6"/>`
  svg += rivals.map(r => `<circle r="3" fill="${r.color}" stroke="#111" stroke-width="1"/>`).join('')
  svg += `<circle r="4" fill="#ff3b3b" stroke="#fff" stroke-width="1.5"/>`
  const el = $('minimap')
  el.setAttribute('viewBox', `-2 -2 ${W + 4} ${W + 4}`)
  el.innerHTML = svg
  const dots = [...el.querySelectorAll('circle:not(#mmGate)')], gate = el.querySelector('#mmGate')
  return () => {
    racers.forEach((r, i) => {
      const dot = dots[i === 0 ? dots.length - 1 : i - 1]
      dot.setAttribute('cx', tx(r.pos.x)); dot.setAttribute('cy', tz(r.pos.z))
    })
    const g = GATES[player.gatesDone % NG]
    gate.setAttribute('cx', tx(g.x)); gate.setAttribute('cy', tz(g.z))
  }
})()

function updateHud() {
  $('lap').textContent = `${Math.min(LAPS, G.lap)}/${LAPS}`
  $('time').textContent = fmt(G.t)
  $('papers').textContent = G.bag
  $('gate').textContent = `${(player.gatesDone % NG) + 1}/${NG}`
  const n = place()
  $('place').innerHTML = `${n}<sup>${ord(n).slice(String(n).length)}</sup>`
  $('boostBar').style.width = G.meter + '%'
  const charges = Math.floor(G.meter / 33.3)
  $('boostN').textContent = charges ? `BOOST ×${charges}` : 'BOOST'
  $('boostN').classList.toggle('ready', charges > 0)
  mini()
}
function updateArrow() {
  const g = GATES[player.gatesDone % NG]
  arrow.visible = G.mode === 'race' || G.mode === 'countdown'
  arrow.position.copy(player.pos).setY(3.2 + Math.sin(G.t * 4) * 0.1)
  arrow.rotation.y = Math.atan2(g.x - player.pos.x, g.z - player.pos.z)
}

function finishRace() {
  G.mode = 'done'
  updateHud()
  sound.cheer(); sound.wind(0)
  const n = place()
  const prev = save.best[diff]
  const best = prev && prev < G.t ? prev : G.t
  save.best[diff] = best; save.races = (save.races || 0) + 1; if (n === 1) save.wins = (save.wins || 0) + 1
  writeSave()
  $('doneTitle').textContent = n === 1 ? 'You won Downtown!' : `${ord(n)} place`
  const avg = (LAPS * LAP_LEN) / Math.max(1, G.t)
  $('doneList').innerHTML = standings().map((r, i) => {
    const t = r.finish ? fmt(r.finish) : `+${((player.prog - r.prog) / avg).toFixed(1)}s`
    return `<li class="${r === player ? 'me' : ''}"><b>${i + 1}</b><span>${r.name}</span><em>${t}</em></li>`
  }).join('')
  $('doneStats').innerHTML = `
    <span>Time</span><b>${fmt(G.t)}${best === G.t ? ' (best!)' : ''}</b>
    <span>Best (${DIFFICULTY[diff].label})</span><b>${fmt(best)}</b>
    <span>Papers delivered</span><b>${G.delivered}</b>
    <span>Rivals splatted</span><b>${G.splats}</b>
    <span>Kicks landed / taken</span><b>${G.kicks} / ${G.kicked}</b>
    <span>Wins</span><b>${save.wins || 0} of ${save.races}</b>`
  setTimeout(() => { if (G.mode === 'done') $('done').classList.remove('hidden') }, 1400)
}

function showMenu() {
  G.mode = 'menu'; G.paused = false
  sound.wind(0)
  $('pauseBtn').textContent = 'Pause'
  for (const id of ['done', 'pause', 'hud']) $(id).classList.add('hidden')
  $('menu').classList.remove('hidden')
  refreshMenu()
}
function refreshMenu() {
  for (const b of document.querySelectorAll('[data-diff]')) b.setAttribute('aria-pressed', String(b.dataset.diff === diff))
  const b = save.best[diff]
  $('best').textContent = b ? `Best on ${DIFFICULTY[diff].label}: ${fmt(b)} · Wins: ${save.wins || 0}` : ''
}
function setPaused(on) {
  if (G.mode !== 'race' && G.mode !== 'countdown') return
  G.paused = on
  if (on) sound.wind(0)
  $('pause').classList.toggle('hidden', !on)
  $('pauseBtn').textContent = on ? 'Resume' : 'Pause'
}

// Test helper: drives your bike like a rival would (window.__dd.G.autopilot = true)
function autopilot() {
  const g = GATES[player.gatesDone % NG]
  const err = wrapAngle(Math.atan2(g.x - player.pos.x, g.z - player.pos.z) - player.heading)
  const prev = GATES[(player.gatesDone + NG - 1) % NG], next = GATES[(player.gatesDone + 1) % NG]
  const turnAhead = Math.abs(wrapAngle(Math.atan2(next.x - g.x, next.z - g.z) - Math.atan2(g.x - prev.x, g.z - prev.z)))
  const dist = Math.hypot(g.x - player.pos.x, g.z - player.pos.z)
  const slow = (turnAhead > 1 && dist < 18 && player.speed > 14) || (Math.abs(err) > 0.7 && player.speed > 10)
  return {
    steer: clamp(-err * 2.4, -1, 1), gas: 1, brake: slow ? 0.7 : 0,
    boost: G.meter > 34 && dist > 40 && Math.abs(err) < 0.1,
    throwL: !!throwTarget(-1), throwR: !!throwTarget(1), kick: rivals.some(r => besideSide(player, r)),
  }
}

// ---------- main loop ----------
let lastT = performance.now()
let menuSpin = 0
function frame() {
  const now = performance.now(), dt = Math.min((now - lastT) / 1000, 1 / 20)
  lastT = now
  let inp = input.poll(dt)
  if (inp.pause) setPaused(!G.paused)
  if (G.autopilot && G.mode === 'race') inp = { ...inp, ...autopilot() }
  for (let i = 0; i < (G.steps || 1); i++) step(dt, i ? { ...inp, boost: false, throwL: false, throwR: false, kick: false } : inp)
  renderer.render(scene, camera)
  requestAnimationFrame(frame)
}

function step(dt, inp) {
  if (G.mode === 'menu') {
    // slow fly-around high above the city behind the menu
    menuSpin += dt * 0.12
    camera.position.set(Math.sin(menuSpin) * 95, 55, Math.cos(menuSpin) * 95)
    camera.lookAt(0, 0, 0)
    gates.forEach(g => (g.ring.rotation.z += dt))
  } else if (!G.paused) {
    if (G.mode === 'countdown') {
      G.count -= dt
      const n = Math.ceil(G.count)
      if (n !== G.lastBeep) { G.lastBeep = n; if (n > 0) sound.beep(false) }
      $('center').textContent = n > 0 ? n : 'GO!'
      if (G.count <= 0) { G.mode = 'race'; sound.beep(true); highlightGates(); setTimeout(() => { if (G.mode === 'race') $('center').textContent = '' }, 700) }
    } else if (G.mode === 'race') G.t += dt
    if (G.mode === 'race' || G.mode === 'done') G.clock += dt // keeps ticking after you finish
    G.bumpCd -= dt; G.throwCd = (G.throwCd || 0) - dt
    if (inp.throwL) throwPaper(-1)
    if (inp.throwR) throwPaper(1)
    if (inp.kick) playerKick()
    player.kickCd -= dt
    updatePlayer(dt, inp)
    for (const r of rivals) updateRival(r, dt)
    separate()
    for (const r of racers) updateGates(r)
    updatePapers(dt)
    if (G.mode === 'race' && player.finish) finishRace()
    if (G.mode === 'race' || G.mode === 'countdown') updateHud()
    if (G.toastT > 0 && (G.toastT -= dt) <= 0) $('toast').classList.remove('on')
    if (G.mode === 'race') sound.wind(Math.min(1, player.speed / BOOST_SPEED), player.boostT > 0)
    updateCamera(dt)
    updateArrow()
    gates.forEach(g => (g.ring.rotation.z += dt))
  }
  updatePops(dt)

  for (const r of racers) {
    r.group.position.copy(r.pos)
    r.group.rotation.y = r.heading
    r.group.visible = r.isPlayer || camera.position.distanceToSquared(r.pos) > 14
    animateRider(r, G.paused ? 0 : dt, r.speed, r.isPlayer ? input.steer : r.steer || 0, false, r.boostT > 0 && G.mode !== 'menu')
    // kick pose: lean hard to the side and swing a leg out
    if (r.kickT > 0) {
      if (!G.paused) r.kickT -= dt
      const k = Math.sin(Math.min(1, r.kickT / 0.35) * Math.PI)
      r.lean.rotation.z = -r.kickSide * 0.45 * k
      r.legs[r.kickSide > 0 ? 1 : 0].rotation.z = -r.kickSide * 1.3 * k
    } else for (const l of r.legs) l.rotation.z = 0
  }
}

// ---------- UI wiring ----------
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight
  renderer.setSize(w, h, false)
  camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix()
}
new ResizeObserver(resize).observe(stage)
resize()

const start = () => { sound.unlock(); resetRace() }
$('startBtn').onclick = start
$('againBtn').onclick = start
$('restartBtn').onclick = start
$('menuBtn').onclick = showMenu
$('done2menu').onclick = showMenu
$('resumeBtn').onclick = () => setPaused(false)
$('pauseBtn').onclick = () => setPaused(!G.paused)
for (const b of document.querySelectorAll('[data-diff]')) b.onclick = () => { diff = b.dataset.diff; save.diff = diff; writeSave(); refreshMenu() }
const soundLabel = on => { $('soundBtn').textContent = on ? 'Sound' : 'Muted'; $('soundBtn').setAttribute('aria-pressed', String(!on)) }
soundLabel(sound.on)
$('soundBtn').onclick = () => soundLabel(sound.toggle())
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true) })

placeAll()
highlightGates()
showMenu()
frame()

// test hook for automated checks
// __dd.sim(seconds) runs the game that long right away (no drawing), with the autopilot driving you
const NO_INPUT = { steer: 0, gas: 1, brake: 0 }
window.__dd = {
  G, player, rivals, mailboxes, start, standings, renderer, GATES, LAP_LEN,
  setDiff: d => { diff = d },
  sim(seconds, dt = 1 / 60) {
    for (let i = 0; i < seconds / dt; i++) step(dt, G.mode === 'race' ? { ...NO_INPUT, ...autopilot() } : NO_INPUT)
  },
}
