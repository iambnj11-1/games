// Paperboy 3D: kart-style bike race through the suburbs.
// One track, a pack of 7 CPU riders, coins, boost pads, ramps, cones, newspaper throws.
import * as THREE from 'three'
import { makeTrack, ribbon, ROAD_W, LANES, SIDEWALK, N } from './track.js'
import {
  makeRider, animateRider, roadTexture, grassTexture, checkerTexture, arrowTexture,
  sceneryBatch, addHouse, addTree, addMailbox, addFence, addLamp, addBush, addBunting, makeSky,
  mat, makeCone, makeCoinMesh, makePaper, rampGeometry,
} from './models.js'
import { makeInput, makeSound } from './input.js'

// ---------- tuning (change numbers here) ----------
const LAPS = 3
const TOP_SPEED = 26 // units per second, no coins
const COIN_SPEED = 0.5 // extra top speed per coin
const MAX_COINS = 10
const BOOST_SPEED = 40
const BOOST_TIME = 1.3 // seconds per boost
const ACCEL = 16
const BRAKE = 34
const TURN = 1.9 // radians per second at full steer (a bit less at top speed)
const OFFROAD_SLOW = 0.55 // top speed multiplier on the grass
const GRAVITY = 30
const BOOST_PER_COIN = 8, BOOST_PER_PAPER = 20
const BAG_SIZE = 10 // papers per lap, refilled at the start line
const THROW_MIN = 3, THROW_MAX = 17 // a mailbox this far ahead is in the sweet spot (a target ring shows)
const WALL = ROAD_W / 2 + SIDEWALK + 3 // how far off the road you can ride

// How fast the pack rides. base = typical rival top speed; catch = most extra speed when behind you;
// ease = least speed when far ahead of you; boostEvery = seconds between their own boosts.
const DIFFICULTY = {
  easy: { label: 'Easy', base: 24.5, catch: 1.05, ease: 0.86, boostEvery: 12 },
  normal: { label: 'Normal', base: 28.2, catch: 1.14, ease: 0.93, boostEvery: 8 },
  hard: { label: 'Hard', base: 29.4, catch: 1.12, ease: 0.95, boostEvery: 6.5 },
}
// skill spreads the pack out: 1 = base speed
const RIVALS = [
  { name: 'Rosa', skill: 1.04, colors: { shirt: 0x3faa55, cap: 0xffd23f, bike: 0x3faa55, pants: 0x5a4632, skin: 0xb07a52 } },
  { name: 'Theo', skill: 1.02, colors: { shirt: 0x2f7de1, cap: 0x1f4fa8, bike: 0x2fbfe1, pants: 0x3c3c3c, skin: 0xe8b98f } },
  { name: 'Jaz', skill: 1.01, colors: { shirt: 0x7b3fbf, cap: 0x7b3fbf, bike: 0xff7ac8, pants: 0x2b2b44, skin: 0x6b4128 } },
  { name: 'Milo', skill: 0.99, colors: { shirt: 0xff8c1a, cap: 0x222222, bike: 0xffd23f, pants: 0x2f5d9e, skin: 0xf0c8a0 } },
  { name: 'Priya', skill: 0.98, colors: { shirt: 0xff4f8b, cap: 0xffffff, bike: 0x8e44ff, pants: 0x1d1f24, skin: 0x9a6440 } },
  { name: 'Dex', skill: 0.96, colors: { shirt: 0x1fc7b6, cap: 0x0f6b62, bike: 0x111111, pants: 0x6b4a2b, skin: 0x5a3720 } },
  { name: 'Lulu', skill: 0.94, colors: { shirt: 0xffe14d, cap: 0xff4757, bike: 0x2ed573, pants: 0x8a5a2b, skin: 0xd9a066 } },
]
const DOT_COLORS = ['#3faa55', '#2f7de1', '#a05ce6', '#ff8c1a', '#ff4f8b', '#1fc7b6', '#ffe14d']
const SAVE_KEY = 'pb3d.save.v1'

// ---------- setup ----------
const $ = id => document.getElementById(id)
const stage = $('stage')
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
stage.prepend(renderer.domElement)

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x8fd3ff)
scene.fog = new THREE.Fog(0xbfe6ff, 140, 380)
const camera = new THREE.PerspectiveCamera(68, 1, 0.3, 1000)
const sky = makeSky(); scene.add(sky)

scene.add(new THREE.HemisphereLight(0xe8f6ff, 0x5c9a3a, 1.7))
const sun = new THREE.DirectionalLight(0xffe2b0, 2.4)
sun.castShadow = true
sun.shadow.mapSize.set(1024, 1024)
Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 140 })
sun.shadow.bias = -0.0008
scene.add(sun, sun.target)

const track = makeTrack()
const L = track.length

// seeded random so the neighborhood looks the same every race
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

// ---------- ground, road, sidewalks ----------
const grass = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshLambertMaterial({ map: grassTexture() }))
grass.rotation.x = -Math.PI / 2; grass.position.set(80, -0.02, 0); grass.receiveShadow = true
scene.add(grass)
const road = new THREE.Mesh(ribbon(track, -ROAD_W / 2, ROAD_W / 2, 0.02, 1 / 14), new THREE.MeshLambertMaterial({ map: roadTexture() }))
road.receiveShadow = true
scene.add(road)
const walkM = new THREE.MeshLambertMaterial({ color: 0xe6dfcf })
for (const side of [-1, 1]) {
  const a = side * ROAD_W / 2, b = side * (ROAD_W / 2 + SIDEWALK)
  const w = new THREE.Mesh(ribbon(track, Math.min(a, b), Math.max(a, b), 0.07, 1 / 3), walkM)
  w.receiveShadow = true; scene.add(w)
}
// red-white curb stripes on the inside edge
{
  const c = document.createElement('canvas'); c.width = 8; c.height = 64
  const g = c.getContext('2d'); g.fillStyle = '#ff3b3b'; g.fillRect(0, 0, 8, 32); g.fillStyle = '#fff'; g.fillRect(0, 32, 8, 32)
  const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace
  const m = new THREE.MeshLambertMaterial({ map: t })
  for (const side of [-1, 1]) {
    const a = side * (ROAD_W / 2 - 0.05), b = side * (ROAD_W / 2 + 0.55)
    scene.add(new THREE.Mesh(ribbon(track, Math.min(a, b), Math.max(a, b), 0.09, 1 / 4), m))
  }
}

// start/finish line + arch
const s0 = track.at(0)
{
  const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, 1.6), new THREE.MeshLambertMaterial({ map: checkerTexture(14, 2) }))
  line.rotation.x = -Math.PI / 2; line.rotation.z = Math.atan2(s0.tan.x, s0.tan.z) + Math.PI
  line.position.copy(s0.pos).setY(0.04); scene.add(line)
  const arch = new THREE.Group()
  const postM = new THREE.MeshLambertMaterial({ color: 0x2b2d33 })
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6.5, 0.5), postM); p.position.set(sx * (ROAD_W / 2 + 0.6), 3.25, 0); arch.add(p) }
  const banner = new THREE.Mesh(new THREE.BoxGeometry(ROAD_W + 1.7, 1.3, 0.3), new THREE.MeshLambertMaterial({ map: checkerTexture(16, 2) }))
  banner.position.y = 6.2; arch.add(banner)
  arch.position.copy(s0.pos); arch.rotation.y = Math.atan2(s0.tan.x, s0.tan.z)
  arch.traverse(o => { if (o.isMesh) o.castShadow = true })
  scene.add(arch)
}

// ---------- scenery: houses, mailboxes, trees, fences, lamps, flowers ----------
const mailboxes = []
const posts = [] // things you bump into: { pos, r }
{
  const batch = sceneryBatch()
  const clear = (p, min) => track.nearest(p).dist >= min
  const tmp = new THREE.Vector3()
  for (const side of [-1, 1]) {
    for (let s = 12 + (side > 0 ? 0 : 15); s < L - 10; s += 30) {
      const a = track.at(s)
      const r = a.right.clone().multiplyScalar(side)
      const face = Math.atan2(-r.x, -r.z)
      const hp = tmp.copy(a.pos).addScaledVector(r, 25)
      if (clear(hp, 22)) {
        addHouse(batch, hp.x, hp.z, face, rnd)
        const mp = a.pos.clone().addScaledVector(r, ROAD_W / 2 + SIDEWALK + 0.8)
        if (clear(mp, ROAD_W / 2 + SIDEWALK + 0.5)) {
          addMailbox(batch, mp.x, mp.z, face)
          mailboxes.push({ s, pos: mp.clone().setY(1.3), base: mp.clone(), face, delivered: false })
          posts.push({ pos: mp, r: 0.55 })
        }
        if (rnd() < 0.55) {
          const fp = a.pos.clone().addScaledVector(r, 18.5).addScaledVector(a.tan, 7.5)
          if (clear(fp, 17.5)) addFence(batch, fp.x, fp.z, Math.atan2(a.tan.x, a.tan.z) + Math.PI / 2, 7)
        }
        for (const k of [-3, 3]) {
          const bp = a.pos.clone().addScaledVector(r, 19.5).addScaledVector(a.tan, k)
          if (clear(bp, 18.5)) addBush(batch, bp.x, bp.z, rnd)
        }
      }
      const tp = a.pos.clone().addScaledVector(r, 17.5 + rnd() * 3).addScaledVector(a.tan, 15)
      if (clear(tp, 16.5)) addTree(batch, tp.x, tp.z, rnd)
      // street lamp between houses
      if (((s / 30) | 0) % 2 === 0) {
        const lp = a.pos.clone().addScaledVector(r, ROAD_W / 2 + SIDEWALK + 0.4).addScaledVector(a.tan, 15)
        if (clear(lp, ROAD_W / 2 + SIDEWALK)) { addLamp(batch, lp.x, lp.z, face); posts.push({ pos: lp, r: 0.45 }) }
      }
    }
  }
  // back-yard trees for depth
  for (let i = 0; i < 260; i++) {
    const p = new THREE.Vector3(-260 + rnd() * 680, 0, -380 + rnd() * 760)
    if (clear(p, 38)) addTree(batch, p.x, p.z, rnd)
  }
  // party flags across the road near the start
  for (const off of [-40, -20, 25, 45]) {
    const a = track.at(off)
    const l = a.pos.clone().addScaledVector(a.right, -(ROAD_W / 2 + SIDEWALK + 0.6)), r = a.pos.clone().addScaledVector(a.right, ROAD_W / 2 + SIDEWALK + 0.6)
    for (const p of [l, r]) { batch.add(new THREE.CylinderGeometry(0.1, 0.1, 1, 6), 0xffffff, mat(p.x, 3.5, p.z, 0, 1, 7, 1)); posts.push({ pos: p, r: 0.3 }) }
    addBunting(batch, l, r, 6.8)
  }
  // a water tower on the horizon
  batch.add(new THREE.CylinderGeometry(0.6, 0.6, 1, 8), 0x8a99a8, mat(300, 14, -40, 0, 1.6, 28, 1.6))
  batch.add(new THREE.SphereGeometry(1, 16, 10), 0xc9d6e0, mat(300, 30, -40, 0, 9, 6, 9))
  scene.add(batch.build())
}
// mailbox flags flip up when you deliver
const flagMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.45, 0.14), new THREE.MeshLambertMaterial({ color: 0xffd23f }), mailboxes.length)
const flagObj = new THREE.Object3D()
function setFlag(i, up) {
  const m = mailboxes[i], c = Math.cos(m.face), s = Math.sin(m.face)
  flagObj.position.set(m.base.x + c * 0.3, up ? 1.75 : 1.35, m.base.z - s * 0.3)
  flagObj.rotation.set(0, m.face, up ? 0 : Math.PI / 2)
  flagObj.updateMatrix(); flagMesh.setMatrixAt(i, flagObj.matrix); flagMesh.instanceMatrix.needsUpdate = true
}
mailboxes.forEach((_, i) => setFlag(i, false))
scene.add(flagMesh)
// target ring over the mailbox a throw would hit
const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.12, 8, 24), new THREE.MeshBasicMaterial({ color: 0x3dff7a }))
ring.visible = false; scene.add(ring)

// ---------- items on the road ----------
const fr = f => f * L
const PADS = [[fr(0.13), 0], [fr(0.42), 1], [fr(0.6), 2], [fr(0.86), 0]]
const RAMPS = [fr(0.3), fr(0.72)]
const CONES = [[fr(0.22), 2], [fr(0.23), 1], [fr(0.5), 0], [fr(0.51), 2], [fr(0.78), 1], [fr(0.93), 2], [fr(0.94), 0]]

const padM = new THREE.MeshBasicMaterial({ map: arrowTexture() })
for (const [s, lane] of PADS) {
  const a = track.at(s)
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 4.5), padM)
  pad.rotation.order = 'YXZ'; pad.rotation.set(-Math.PI / 2, Math.atan2(a.tan.x, a.tan.z) + Math.PI, 0)
  pad.position.copy(a.pos).addScaledVector(a.right, LANES[lane]).setY(0.05)
  scene.add(pad)
}
const RAMP_LEN = 6, RAMP_H = 1.6
const rampM = new THREE.MeshLambertMaterial({ color: 0xe0a050, side: THREE.DoubleSide })
for (const s of RAMPS) {
  const a = track.at(s)
  const ramp = new THREE.Mesh(rampGeometry(5, RAMP_LEN, RAMP_H), rampM)
  ramp.position.copy(a.pos); ramp.rotation.y = Math.atan2(a.tan.x, a.tan.z)
  ramp.castShadow = ramp.receiveShadow = true
  scene.add(ramp)
  for (const sx of [-1, 1]) {
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 0.12), new THREE.MeshLambertMaterial({ color: 0xffffff, map: arrowTexture() }))
    sign.position.copy(a.pos).addScaledVector(a.right, sx * 3.4).setY(1.0)
    sign.rotation.y = Math.atan2(a.tan.x, a.tan.z)
    scene.add(sign)
  }
}
const cones = CONES.map(([s, lane]) => {
  const a = track.at(s)
  const m = makeCone(); m.position.copy(a.pos).addScaledVector(a.right, LANES[lane])
  scene.add(m)
  return { s, lane, mesh: m, home: m.position.clone(), hit: 0, vel: new THREE.Vector3(), spin: 0 }
})

// coins: rows of 4 in one lane, every ~55 units
const coins = []
for (let s = 30; s < L - 20; s += 55) {
  if (RAMPS.some(r => Math.abs(r - s) < 18)) continue
  const lane = (rnd() * 3) | 0
  for (let k = 0; k < 4; k++) {
    const a = track.at(s + k * 3.2)
    coins.push({ pos: a.pos.clone().addScaledVector(a.right, LANES[lane]).setY(1.1), on: true, back: 0 })
  }
}
const coinMesh = makeCoinMesh(coins.length)
scene.add(coinMesh)
const dummy = new THREE.Object3D()

// ---------- particles (sparkles, dust, confetti) ----------
const PMAX = 240
const pGeo = new THREE.BufferGeometry()
const pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3)
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3))
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3))
const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.35, vertexColors: true, transparent: true, depthWrite: false }))
points.frustumCulled = false
scene.add(points)
const parts = Array.from({ length: PMAX }, () => ({ life: 0, v: new THREE.Vector3(), g: 0 }))
let pNext = 0
const pc = new THREE.Color()
function burst(at, n, colors, speed = 5, up = 4, g = 14) {
  for (let i = 0; i < n; i++) {
    const k = pNext = (pNext + 1) % PMAX, p = parts[k]
    p.life = 0.5 + Math.random() * 0.4; p.g = g
    p.v.set((Math.random() - 0.5) * speed, Math.random() * up, (Math.random() - 0.5) * speed)
    pPos.set([at.x, at.y, at.z], k * 3)
    pc.set(colors[(Math.random() * colors.length) | 0]); pCol.set([pc.r, pc.g, pc.b], k * 3)
  }
}
function updateParticles(dt) {
  for (let k = 0; k < PMAX; k++) {
    const p = parts[k]
    if (p.life <= 0) { pPos[k * 3 + 1] = -50; continue }
    p.life -= dt; p.v.y -= p.g * dt
    pPos[k * 3] += p.v.x * dt; pPos[k * 3 + 1] += p.v.y * dt; pPos[k * 3 + 2] += p.v.z * dt
  }
  pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true
}

// ---------- riders ----------
function makeRacer(colors, isPlayer) {
  const r = makeRider(colors)
  scene.add(r.group)
  return { ...r, isPlayer, pos: new THREE.Vector3(), heading: 0, speed: 0, y: 0, vy: 0, air: false, onRamp: false, boostT: 0, prog: 0, idx: 0, lat: 0, finish: 0 }
}
const player = makeRacer({}, true)
player.name = 'You'
const rivals = RIVALS.map((c, i) => Object.assign(makeRacer(c.colors, false), { name: c.name, skill: c.skill, color: DOT_COLORS[i], laneT: 0, nextLane: 0, rubber: 1, boostCd: 0 }))
const racers = [player, ...rivals]

const papers = [] // flying newspapers

// ---------- game state ----------
const input = makeInput($('touch'))
const sound = makeSound()
const save = (() => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {} } catch { return {} } })()
if (typeof save.best === 'number') save.best = { normal: save.best } // older saves kept one best time
save.best = save.best || {}
const writeSave = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save))
let diff = DIFFICULTY[save.diff] ? save.diff : 'normal'

const G = { mode: 'menu', paused: false, t: 0, count: 0, coins: 0, papers: 0, meter: 0, lap: 1, wrongT: 0, toastT: 0, bumpCd: 0, bag: BAG_SIZE }

function placeOnGrid(r, s, lat) {
  const a = track.at(s)
  r.pos.copy(a.pos).addScaledVector(a.right, lat)
  r.heading = Math.atan2(a.tan.x, a.tan.z)
  r.speed = 0; r.y = 0; r.vy = 0; r.air = false; r.onRamp = false; r.boostT = 0; r.finish = 0
  r.prog = s; r.lat = lat
  r.idx = track.nearest(r.pos).idx
}
// 2 riders per row, player starts 7th, near the back of the pack
const GRID = [[-6, -3], [-6, 3], [-12, -3], [-12, 3], [-18, -3], [-18, 3], [-24, -3], [-24, 3]]
const PLAYER_SLOT = 6
function placeAll() {
  let k = 0
  GRID.forEach(([s, lat], i) => {
    if (i === PLAYER_SLOT) { placeOnGrid(player, s, lat); player.pIdx = (s / L) * N }
    else placeOnGrid(rivals[k++], s, lat)
  })
}

function resetRace() {
  placeAll()
  const D = DIFFICULTY[diff]
  for (const r of rivals) { r.laneT = r.lat; r.nextLane = 2 + Math.random() * 3; r.rubber = 1; r.boostCd = D.boostEvery * (0.5 + Math.random()) }
  for (const c of coins) c.on = true
  mailboxes.forEach((m, i) => { m.delivered = false; setFlag(i, false) })
  for (const c of cones) { c.hit = 0; c.mesh.position.copy(c.home); c.mesh.rotation.set(0, 0, 0) }
  for (const p of papers) scene.remove(p.mesh)
  papers.length = 0
  Object.assign(G, { t: 0, count: 3.999, coins: 0, papers: 0, meter: 0, lap: 1, wrongT: 0, toastT: 0, bag: BAG_SIZE })
  G.mode = 'countdown'; G.lastBeep = 4
  G.paused = false
  for (const id of ['menu', 'done', 'pause']) $(id).classList.add('hidden')
  $('hud').classList.remove('hidden')
  $('touch').classList.toggle('hidden', !(input.usedTouch || matchMedia('(pointer: coarse)').matches))
  snapCamera()
}

function toast(text, t = 1.2) { $('toast').textContent = text; $('toast').classList.add('on'); G.toastT = t }

// ---------- physics ----------
const fwd = new THREE.Vector3(), tmpV = new THREE.Vector3(), tmpW = new THREE.Vector3()
const rampHeight = (prog, lat) => {
  const s = ((prog % L) + L) % L
  for (const r of RAMPS) { const d = s - r; if (d >= 0 && d <= RAMP_LEN && Math.abs(lat) < 2.6) return (d / RAMP_LEN) * RAMP_H }
  return -1
}
const onPad = (prog, lat) => {
  const s = ((prog % L) + L) % L
  return PADS.some(([p, lane]) => Math.abs(s - p) < 2.3 && Math.abs(lat - LANES[lane]) < 1.9)
}

function verticalStep(r, dt) {
  const h = rampHeight(r.prog, r.lat)
  if (!r.air) {
    if (h >= 0) { r.y = h; r.onRamp = true }
    else if (r.onRamp) { r.onRamp = false; r.air = true; r.vy = 6 + r.speed * 0.22; if (r.isPlayer) sound.jump() }
    else r.y = 0
  } else {
    r.vy -= GRAVITY * dt; r.y += r.vy * dt
    if (r.y <= 0) {
      r.y = 0; r.air = false; r.vy = 0
      r.boostT = Math.max(r.boostT, 0.6)
      burst(tmpV.copy(r.pos).setY(0.3), 14, [0xd9c7a3, 0xbfae8c, 0xffffff], 7, 2.5, 8)
      if (r.isPlayer) { toast('Nice air!', 0.8); input.rumble(0.6, 0.4, 160) }
    }
  }
}

function updatePlayer(dt, inp) {
  const p = player
  const near = track.nearest(p.pos, p.idx)
  // progress along the loop, unwrapped so laps count up
  let d = near.idx - p.idx
  if (d > N / 2) d -= N; else if (d < -N / 2) d += N
  p.idx = near.idx; p.pIdx += d; p.prog = (p.pIdx / N) * L; p.lat = near.lat

  const offroad = Math.abs(near.lat) > ROAD_W / 2 + SIDEWALK
  let top = TOP_SPEED + Math.min(G.coins, MAX_COINS) * COIN_SPEED
  if (offroad) top *= OFFROAD_SLOW
  if (p.boostT > 0) { top = BOOST_SPEED; p.boostT -= dt }
  const racing = G.mode === 'race'
  const gas = racing ? (p.boostT > 0 ? 1 : inp.gas) : 0
  top *= gas
  if (inp.brake > 0 && racing) p.speed = Math.max(0, p.speed - BRAKE * inp.brake * dt)
  else if (p.speed < top) p.speed = Math.min(top, p.speed + (p.boostT > 0 ? ACCEL * 3 : ACCEL) * dt)
  else p.speed = Math.max(top, p.speed - (gas > 0 ? 22 : 9) * dt)

  const grip = p.air ? 0.35 : Math.min(1, 0.35 + p.speed / 14) * (1 - Math.min(p.speed, 40) / 40 * 0.22)
  p.heading -= inp.steer * TURN * grip * dt
  fwd.set(Math.sin(p.heading), 0, Math.cos(p.heading))
  p.pos.addScaledVector(fwd, p.speed * dt)

  // wall at the front lawns (trees, fences and houses sit past it)
  if (Math.abs(near.lat) > WALL) {
    const r = track.right[near.idx]
    p.pos.addScaledVector(r, (Math.abs(near.lat) - WALL) * -Math.sign(near.lat))
    p.speed *= 1 - 2 * dt
  }
  // mailboxes, lamp posts, flag poles
  if (!p.air && racing) for (const o of posts) {
    tmpV.subVectors(p.pos, o.pos).setY(0)
    const dd = tmpV.length(), min = o.r + 0.45
    if (dd < min && dd > 1e-4) {
      p.pos.addScaledVector(tmpV.normalize(), min - dd)
      if (p.speed > 8 && G.bumpCd <= 0) { p.speed *= 0.6; sound.bump(); toast('Bonk!', 0.5); input.rumble(0.8, 0.5, 180); G.bumpCd = 0.6 }
    }
  }

  if (racing && !p.air && onPad(p.prog, p.lat) && p.boostT < 0.9) { p.boostT = 1.0; sound.boost(); toast('Boost!', 0.6); input.rumble(0.2, 0.7, 300) }
  if (racing && inp.boost && G.meter >= 33.3 && p.boostT < 0.3) { G.meter -= 33.34; p.boostT = BOOST_TIME; sound.boost(); input.rumble(0.2, 0.8, 400) }
  verticalStep(p, dt)

  // wrong way
  const t = track.tan[p.idx]
  G.wrongT = (racing && p.speed > 4 && fwd.dot(t) < -0.2) ? G.wrongT + dt : 0
  $('warn').classList.toggle('hidden', G.wrongT < 1)
}

// a rival looks ahead for cones in its lane and changes lane before them
function coneAhead(r, lat) {
  const s = ((r.prog % L) + L) % L
  return cones.some(c => c.hit <= 0 && c.s - s > 0 && c.s - s < 26 && Math.abs(LANES[c.lane] - lat) < 2.2)
}
function updateRival(r, dt) {
  const racing = G.mode === 'race' || G.mode === 'done' // the pack keeps riding after you finish
  const D = DIFFICULTY[diff]
  const gap = r.prog - player.prog // + = ahead of you
  // catch-up: full speed-up when 30+ behind, slow-down when 45+ ahead
  const want = gap < 0 ? 1 + Math.min(1, -gap / 30) * (D.catch - 1) : 1 - Math.min(1, gap / 45) * (1 - D.ease)
  r.rubber += (want - r.rubber) * Math.min(1, dt * 2)
  let top = racing ? D.base * r.skill * r.rubber : 0
  if (r.boostT > 0) { top = BOOST_SPEED * 0.95; r.boostT -= dt }
  if (racing && r.finish) top = Math.min(top, 14)
  r.speed += Math.sign(top - r.speed) * Math.min(Math.abs(top - r.speed), (r.boostT > 0 ? 40 : ACCEL) * dt)
  r.prog += r.speed * dt
  // their own boosts, a bit more often when behind
  if (racing && !r.finish && (r.boostCd -= dt * (gap < -20 ? 1.5 : 1)) <= 0) { r.boostT = 1.1; r.boostCd = D.boostEvery * (0.6 + Math.random() * 0.8) }
  r.nextLane -= dt
  if (r.nextLane <= 0) { r.laneT = LANES[(Math.random() * 3) | 0] + (Math.random() - 0.5); r.nextLane = 2.5 + Math.random() * 3 }
  if (coneAhead(r, r.laneT)) { const free = LANES.filter(l => !coneAhead(r, l)); if (free.length) r.laneT = free.reduce((a, b) => Math.abs(b - r.lat) < Math.abs(a - r.lat) ? b : a) }
  const latPrev = r.lat
  r.lat += Math.sign(r.laneT - r.lat) * Math.min(Math.abs(r.laneT - r.lat), 3.4 * dt)
  // don't ride through each other
  for (const o of rivals) {
    if (o === r) continue
    const ds = o.prog - r.prog, dl = r.lat - o.lat
    if (Math.abs(ds) < 1.7 && Math.abs(dl) < 1.3) r.lat += Math.sign(dl || 1) * (1.3 - Math.abs(dl)) * 0.5
  }
  r.lat = Math.max(-ROAD_W / 2 + 0.8, Math.min(ROAD_W / 2 - 0.8, r.lat))
  const a = track.at(r.prog)
  r.pos.copy(a.pos).addScaledVector(a.right, r.lat)
  r.heading = Math.atan2(a.tan.x, a.tan.z) - (r.lat - latPrev) / Math.max(dt, 1e-4) * 0.04
  r.steer = Math.max(-1, Math.min(1, (r.lat - latPrev) / Math.max(dt, 1e-4) / 3))
  if (racing && !r.air && onPad(r.prog, r.lat) && r.boostT <= 0) r.boostT = 1.0
  verticalStep(r, dt)
  if (G.mode === 'race' && !r.finish && r.prog >= LAPS * L) r.finish = G.t

  // bump with the player
  tmpV.subVectors(player.pos, r.pos).setY(0)
  const dist = tmpV.length()
  if (dist < 1.5 && Math.abs(player.y - r.y) < 1) {
    tmpV.normalize().multiplyScalar(1.5 - dist)
    player.pos.add(tmpV)
    r.lat -= tmpV.dot(a.right) * 0.6
    player.speed *= 0.97
    if (G.bumpCd <= 0) { sound.bump(); input.rumble(0.5, 0.3, 120); G.bumpCd = 0.5 }
  }
}

function updateCoins(dt) {
  const spin = G.t * 4 + performance.now() / 1000 * (G.mode === 'menu' ? 4 : 0)
  coins.forEach((c, i) => {
    if (!c.on && G.mode === 'race' && (c.back -= dt) <= 0) c.on = true
    if (c.on && G.mode === 'race') {
      const dx = c.pos.x - player.pos.x, dz = c.pos.z - player.pos.z
      if (dx * dx + dz * dz < 2.6 && Math.abs(c.pos.y - 1.1 - player.y) < 2.2) {
        c.on = false; c.back = 10
        G.coins++; G.meter = Math.min(100, G.meter + BOOST_PER_COIN); sound.coin()
        burst(c.pos, 10, [0xffe14d, 0xfff6b0, 0xffb300], 4, 4, 6)
      }
    }
    dummy.position.copy(c.pos); dummy.position.y += Math.sin(spin + i) * 0.12
    dummy.rotation.set(0, spin + i * 0.3, 0)
    dummy.scale.setScalar(c.on ? 1 : 0)
    dummy.updateMatrix()
    coinMesh.setMatrixAt(i, dummy.matrix)
  })
  coinMesh.instanceMatrix.needsUpdate = true
}

function updateCones(dt) {
  for (const c of cones) {
    if (c.hit > 0) {
      c.hit -= dt
      c.vel.y -= GRAVITY * 0.6 * dt
      c.mesh.position.addScaledVector(c.vel, dt)
      if (c.mesh.position.y < 0) { c.mesh.position.y = 0; c.vel.multiplyScalar(0.5); c.vel.y = 0 }
      c.mesh.rotation.x += c.spin * dt
      if (c.hit <= 0) { c.mesh.position.copy(c.home); c.mesh.rotation.set(0, 0, 0) }
      continue
    }
    if (G.mode !== 'race') continue
    const dx = c.home.x - player.pos.x, dz = c.home.z - player.pos.z
    if (dx * dx + dz * dz < 1.4 && player.y < 0.8) {
      c.hit = 6; c.spin = 9
      c.vel.set(Math.sin(player.heading), 0.6, Math.cos(player.heading)).multiplyScalar(player.speed * 0.6)
      player.speed *= 0.45; player.boostT = 0
      sound.bump(); toast('Bonk!', 0.6); input.rumble(1, 0.6, 250)
      burst(tmpV.copy(c.home).setY(0.6), 12, [0xff7a1a, 0xffffff], 6, 4)
    }
  }
}

// ---------- newspapers ----------
// The mailbox in the sweet spot ahead (3 to 17 units in front, either side), or null.
function throwTarget() {
  fwd.set(Math.sin(player.heading), 0, Math.cos(player.heading))
  const right = tmpW.set(-fwd.z, 0, fwd.x)
  let target = null, bd = Infinity
  for (const m of mailboxes) {
    if (m.delivered) continue
    const dx = m.pos.x - player.pos.x, dz = m.pos.z - player.pos.z
    const ahead = dx * fwd.x + dz * fwd.z, side = Math.abs(dx * right.x + dz * right.z)
    if (ahead > THROW_MIN && ahead < THROW_MAX && side < 15 && ahead < bd) { bd = ahead; target = m }
  }
  return target
}
function throwPaper() {
  if (G.mode !== 'race' || (G.throwCd || 0) > 0) return
  if (G.bag <= 0) { toast('Bag empty! Refill at the start line', 1.2); G.throwCd = 0.5; return }
  G.throwCd = 0.5; G.bag--
  const target = throwTarget()
  fwd.set(Math.sin(player.heading), 0, Math.cos(player.heading))
  const right = tmpW.set(-fwd.z, 0, fwd.x)
  const mesh = makePaper(); scene.add(mesh)
  const from = player.pos.clone().setY(player.y + 1.8)
  let to
  if (target) to = target.pos.clone()
  else { // a miss: lands on the nearest lawn
    const side = Math.sign(player.lat || 1)
    to = player.pos.clone().addScaledVector(fwd, player.speed * 0.5 + 4).addScaledVector(right, side * 9).setY(0.15)
  }
  papers.push({ mesh, from, to, t: 0, dur: target ? 0.45 : 0.6, target, life: 2.5 })
  if (target) target.delivered = true // reserve so two throws don't pick the same box
  else toast('Missed! Throw when the green ring shows', 1)
  sound.throw()
}

function updatePapers(dt) {
  for (let i = papers.length - 1; i >= 0; i--) {
    const p = papers[i]
    if (p.t < 1) {
      p.t = Math.min(1, p.t + dt / p.dur)
      p.mesh.position.lerpVectors(p.from, p.to, p.t)
      p.mesh.position.y += Math.sin(p.t * Math.PI) * 2.5
      p.mesh.rotation.set(p.t * 12, p.t * 4, 0)
      if (p.t >= 1 && p.target) {
        G.papers++; G.meter = Math.min(100, G.meter + BOOST_PER_PAPER)
        setFlag(mailboxes.indexOf(p.target), true)
        burst(p.target.pos, 18, [0xff4757, 0xffd23f, 0x2ed573, 0x1e90ff, 0xffffff], 6, 6, 10)
        sound.deliver(); toast('Delivered! +boost', 0.9); input.rumble(0, 0.5, 80)
      }
    } else if ((p.life -= dt) <= 0) { scene.remove(p.mesh); papers.splice(i, 1) }
  }
  // show where a throw would land
  const t = G.mode === 'race' && G.bag > 0 ? throwTarget() : null
  ring.visible = !!t
  if (t) { ring.position.copy(t.pos).setY(2.6 + Math.sin(G.t * 6) * 0.15); ring.rotation.set(Math.PI / 2, 0, G.t * 3) }
}

// ---------- camera ----------
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3()
function cameraGoal() {
  fwd.set(Math.sin(player.heading), 0, Math.cos(player.heading))
  camPos.copy(player.pos).addScaledVector(fwd, -8.5).setY(player.y * 0.6 + 4.2)
  camLook.copy(player.pos).addScaledVector(fwd, 6).setY(player.y * 0.8 + 1.6)
}
function snapCamera() { cameraGoal(); camera.position.copy(camPos); camera.lookAt(camLook); G.look = camLook.clone() }
function updateCamera(dt) {
  cameraGoal()
  const k = 1 - Math.exp(-7 * dt)
  camera.position.lerp(camPos, k)
  G.look = (G.look || camLook.clone()).lerp(camLook, 1 - Math.exp(-12 * dt))
  camera.lookAt(G.look)
  const fov = player.boostT > 0 ? 84 : 68 + Math.min(6, player.speed / 6)
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 5)
  camera.updateProjectionMatrix()
  sun.position.copy(player.pos).add(tmpV.set(35, 60, 20)); sun.target.position.copy(player.pos)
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

// minimap (track drawn once, dots move)
const mini = (() => {
  const xs = track.pos.map(p => p.x), zs = track.pos.map(p => p.z)
  const minX = Math.min(...xs) - 10, maxX = Math.max(...xs) + 10, minZ = Math.min(...zs) - 10, maxZ = Math.max(...zs) + 10
  const W = 100, H = (W * (maxZ - minZ)) / (maxX - minX)
  // flip x so the map matches the view from above with the camera's left on the left
  const tx = x => ((maxX - x) / (maxX - minX)) * W, tz = z => ((maxZ - z) / (maxZ - minZ)) * H
  let d = ''
  for (let i = 0; i < N; i += 10) d += (i ? 'L' : 'M') + tx(track.pos[i].x).toFixed(1) + ' ' + tz(track.pos[i].z).toFixed(1)
  const svg = $('minimap')
  svg.setAttribute('viewBox', `-6 -6 ${W + 12} ${H + 12}`)
  svg.innerHTML = `<path d="${d}Z" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="7" stroke-linejoin="round"/><path d="${d}Z" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>` +
    `<rect x="${tx(s0.pos.x) - 3}" y="${tz(s0.pos.z) - 3}" width="6" height="6" fill="#111" stroke="#fff"/>` +
    rivals.map(r => `<circle r="3.4" fill="${r.color}" stroke="#111" stroke-width="1"/>`).join('') +
    `<circle r="4.6" fill="#ff3b3b" stroke="#fff" stroke-width="1.6"/>`
  const dots = [...svg.querySelectorAll('circle')]
  return () => racers.forEach((r, i) => {
    const dot = dots[i === 0 ? dots.length - 1 : i - 1]
    dot.setAttribute('cx', tx(r.pos.x).toFixed(1)); dot.setAttribute('cy', tz(r.pos.z).toFixed(1))
  })
})()

function updateHud() {
  const lap = Math.min(LAPS, Math.max(1, Math.floor(player.prog / L) + 1))
  if (lap > G.lap && G.mode === 'race') {
    G.lap = lap; G.bag = BAG_SIZE
    mailboxes.forEach((m, i) => { m.delivered = false; setFlag(i, false) })
    toast(lap === LAPS ? 'Final lap! Bag refilled' : `Lap ${lap}: bag refilled`, 1.3)
  }
  $('lap').textContent = `${lap}/${LAPS}`
  $('time').textContent = fmt(G.t)
  $('coins').textContent = G.coins >= MAX_COINS ? 'MAX' : `${G.coins}/${MAX_COINS}`
  $('papers').textContent = G.bag
  const n = place()
  $('place').innerHTML = `${n}<sup>${ord(n).slice(String(n).length)}</sup>`
  $('boostBar').style.width = G.meter + '%'
  const charges = Math.floor(G.meter / 33.3)
  $('boostN').textContent = charges ? `BOOST ×${charges}` : 'BOOST'
  $('boostN').classList.toggle('ready', charges > 0)
  mini()
}

function finishRace() {
  player.finish = G.t
  updateHud()
  G.mode = 'done'
  sound.cheer(); sound.wind(0)
  const n = place()
  const prev = save.best[diff]
  const best = prev && prev < G.t ? prev : G.t
  const newBest = best === G.t
  save.best[diff] = best; save.races = (save.races || 0) + 1; if (n === 1) save.wins = (save.wins || 0) + 1
  writeSave()
  burst(tmpV.copy(player.pos).setY(3), 60, [0xff4757, 0xffd23f, 0x2ed573, 0x1e90ff, 0xffffff], 10, 9, 9)
  $('doneTitle').textContent = n === 1 ? 'You won!' : `${ord(n)} place`
  // final order: finished riders by time, the rest by how far they are behind
  const rows = standings().map((r, i) => {
    const avg = (LAPS * L) / Math.max(1, G.t) // your average speed, to turn distance behind into seconds
    const t = r.finish ? fmt(r.finish) : `+${((player.prog - r.prog) / avg).toFixed(1)}s`
    return `<li class="${r === player ? 'me' : ''}"><b>${i + 1}</b><span>${r.name}</span><em>${t}</em></li>`
  }).join('')
  $('doneList').innerHTML = rows
  $('doneStats').innerHTML = `
    <span>Time</span><b>${fmt(G.t)}${newBest ? ' (best!)' : ''}</b>
    <span>Best (${DIFFICULTY[diff].label})</span><b>${fmt(best)}</b>
    <span>Coins</span><b>${G.coins}</b>
    <span>Papers delivered</span><b>${G.papers}</b>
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

// ---------- main loop ----------
let lastT = performance.now()
let menuSpin = 0
function frame() {
  const now = performance.now(), dt = Math.min((now - lastT) / 1000, 1 / 20)
  lastT = now
  const inp = input.poll(dt)
  if (inp.pause) setPaused(!G.paused)
  for (let i = 0; i < (G.steps || 1); i++) step(dt, inp, i)
  sky.position.copy(camera.position).setY(0)
  renderer.render(scene, camera)
  requestAnimationFrame(frame)
}

function step(dt, inp, sub) {
  if (sub > 0) inp = { ...inp, boost: false, throw: false }
  if (G.mode === 'menu') {
    // slow fly-around behind the menu
    menuSpin += dt * 12
    const a = track.at(menuSpin)
    camera.position.copy(a.pos).addScaledVector(a.right, 10).setY(7)
    camera.lookAt(track.at(menuSpin + 25).pos)
    updateCoins(dt)
  } else if (!G.paused) {
    if (G.mode === 'countdown') {
      G.count -= dt
      const n = Math.ceil(G.count)
      if (n !== G.lastBeep) { G.lastBeep = n; if (n > 0) sound.beep(false) }
      $('center').textContent = n > 0 ? n : 'GO!'
      if (G.count <= 0) { G.mode = 'race'; sound.beep(true); setTimeout(() => { if (G.mode === 'race') $('center').textContent = '' }, 700) }
    } else if (G.mode === 'race') G.t += dt
    G.bumpCd -= dt; G.throwCd = (G.throwCd || 0) - dt
    if (inp.throw) throwPaper()
    updatePlayer(dt, G.mode === 'done' ? { steer: 0, brake: 1, gas: 0 } : inp)
    for (const r of rivals) updateRival(r, dt)
    updateCoins(dt); updateCones(dt); updatePapers(dt)
    if (G.mode === 'race' && player.prog >= LAPS * L) finishRace()
    if (G.mode === 'race' || G.mode === 'countdown') updateHud()
    if (G.toastT > 0 && (G.toastT -= dt) <= 0) $('toast').classList.remove('on')
    if (sub === 0 && G.mode === 'race') sound.wind(Math.min(1, player.speed / BOOST_SPEED), player.boostT > 0)
    updateCamera(dt)
  }
  updateParticles(dt)

  for (const r of racers) {
    r.group.position.copy(r.pos).setY(r.y)
    r.group.rotation.y = r.heading
    // hide a rider that would fill the screen when it is right at the camera
    r.group.visible = r.isPlayer || camera.position.distanceToSquared(r.group.position) > 14
    animateRider(r, G.paused ? 0 : dt, r.speed, r.isPlayer ? input.steer : r.steer || 0, r.air, r.boostT > 0 && G.mode !== 'menu')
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

// start positions for the menu background
placeAll()
showMenu()
frame()

// test hook for automated checks
window.__pb = { G, player, rivals, track, mailboxes, coins, start, finishRace, L, LAPS, setDiff: d => { diff = d }, standings, throwTarget }
