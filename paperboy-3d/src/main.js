// Paperboy 3D: kart-style bike race through the suburbs.
// Prototype: one track, 3 CPU rivals, coins, boost pads, ramps, cones, newspaper throws.
import * as THREE from 'three'
import { makeTrack, ribbon, ROAD_W, LANES, SIDEWALK, N } from './track.js'
import {
  makeRider, animateRider, roadTexture, grassTexture, checkerTexture, arrowTexture,
  sceneryBatch, addHouse, addTree, addMailbox, addFence, mat, makeCone, makeCoinMesh, makePaper, rampGeometry,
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
const TURN = 1.9 // radians per second at full steer
const OFFROAD_SLOW = 0.55 // top speed multiplier on the grass
const GRAVITY = 30
const BOOST_PER_COIN = 8, BOOST_PER_PAPER = 20
const BAG_SIZE = 10 // papers per lap, refilled at the start line
const THROW_RANGE = 22
const RIVALS = [
  { name: 'Jaz', speed: 25.2, colors: { shirt: 0x7b3fbf, cap: 0x7b3fbf, bike: 0xff7ac8, pants: 0x2b2b44, skin: 0x6b4128 } },
  { name: 'Theo', speed: 25.8, colors: { shirt: 0x2f7de1, cap: 0x1f4fa8, bike: 0x2fbfe1, pants: 0x3c3c3c, skin: 0xe8b98f } },
  { name: 'Rosa', speed: 26.4, colors: { shirt: 0x3faa55, cap: 0xffd23f, bike: 0x3faa55, pants: 0x5a4632, skin: 0xb07a52 } },
]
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
scene.background = new THREE.Color(0x9fd8ff)
scene.fog = new THREE.Fog(0x9fd8ff, 110, 320)
const camera = new THREE.PerspectiveCamera(68, 1, 0.3, 420)

scene.add(new THREE.HemisphereLight(0xdff1ff, 0x5c8a3a, 1.6))
const sun = new THREE.DirectionalLight(0xfff1d6, 2.2)
sun.castShadow = true
sun.shadow.mapSize.set(1024, 1024)
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 140 })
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
const walkM = new THREE.MeshLambertMaterial({ color: 0xd8d2c4 })
for (const side of [-1, 1]) {
  const a = side * ROAD_W / 2, b = side * (ROAD_W / 2 + SIDEWALK)
  const w = new THREE.Mesh(ribbon(track, Math.min(a, b), Math.max(a, b), 0.07, 1 / 3), walkM)
  w.receiveShadow = true; scene.add(w)
}

// start/finish line + arch
{
  const s0 = track.at(0)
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

// ---------- scenery: houses, mailboxes, trees, fences ----------
const mailboxes = []
{
  const batch = sceneryBatch()
  const clear = (p, min) => track.nearest(p).dist >= min
  const tmp = new THREE.Vector3()
  for (const side of [-1, 1]) {
    for (let s = 12 + (side > 0 ? 0 : 15); s < L - 10; s += 30) {
      const a = track.at(s)
      const r = a.right.clone().multiplyScalar(side)
      const hp = tmp.copy(a.pos).addScaledVector(r, 25)
      if (clear(hp, 22)) {
        addHouse(batch, hp.x, hp.z, Math.atan2(-r.x, -r.z), rnd)
        const mp = a.pos.clone().addScaledVector(r, ROAD_W / 2 + SIDEWALK + 0.8)
        if (clear(mp, ROAD_W / 2 + SIDEWALK + 0.5)) {
          addMailbox(batch, mp.x, mp.z, Math.atan2(-r.x, -r.z))
          mailboxes.push({ s, pos: mp.setY(1.3), delivered: false })
        }
        if (rnd() < 0.55) {
          const fp = a.pos.clone().addScaledVector(r, 16).addScaledVector(a.tan, 7.5)
          if (clear(fp, 15)) addFence(batch, fp.x, fp.z, Math.atan2(a.tan.x, a.tan.z) + Math.PI / 2, 7)
        }
      }
      const tp = a.pos.clone().addScaledVector(r, 14 + rnd() * 3).addScaledVector(a.tan, 15)
      if (clear(tp, 13)) addTree(batch, tp.x, tp.z, rnd)
    }
  }
  // back-yard trees for depth
  for (let i = 0; i < 260; i++) {
    const p = new THREE.Vector3(-260 + rnd() * 680, 0, -380 + rnd() * 760)
    if (clear(p, 38)) addTree(batch, p.x, p.z, rnd)
  }
  // a water tower on the horizon
  batch.add(new THREE.CylinderGeometry(0.6, 0.6, 1, 8), 0x8a99a8, mat(300, 14, -40, 0, 1.6, 28, 1.6))
  batch.add(new THREE.SphereGeometry(1, 16, 10), 0xc9d6e0, mat(300, 30, -40, 0, 9, 6, 9))
  scene.add(batch.build())
}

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
const rampM = new THREE.MeshLambertMaterial({ color: 0xc98a4b, side: THREE.DoubleSide })
for (const s of RAMPS) {
  const a = track.at(s)
  const ramp = new THREE.Mesh(rampGeometry(5, RAMP_LEN, RAMP_H), rampM)
  ramp.position.copy(a.pos); ramp.rotation.y = Math.atan2(a.tan.x, a.tan.z)
  ramp.castShadow = ramp.receiveShadow = true
  scene.add(ramp)
  // striped warning signs on both sides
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
  return { mesh: m, home: m.position.clone(), hit: 0, vel: new THREE.Vector3(), spin: 0 }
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

// ---------- riders ----------
function makeRacer(colors, isPlayer) {
  const r = makeRider(colors)
  scene.add(r.group)
  return { ...r, isPlayer, pos: new THREE.Vector3(), heading: 0, speed: 0, y: 0, vy: 0, air: false, onRamp: false, boostT: 0, prog: 0, idx: 0, lat: 0, finish: 0 }
}
const player = makeRacer({}, true)
const rivals = RIVALS.map(c => Object.assign(makeRacer(c.colors, false), { name: c.name, base: c.speed, laneT: 0, nextLane: 0, rubber: 1 }))

const papers = [] // flying newspapers

// ---------- game state ----------
const input = makeInput($('touch'))
const sound = makeSound()
const save = (() => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {} } catch { return {} } })()
const writeSave = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save))

const G = { mode: 'menu', paused: false, t: 0, count: 0, coins: 0, papers: 0, meter: 0, lap: 1, wrongT: 0, toastT: 0, bumpCd: 0 }

function placeOnGrid(r, s, lat) {
  const a = track.at(s)
  r.pos.copy(a.pos).addScaledVector(a.right, lat)
  r.heading = Math.atan2(a.tan.x, a.tan.z)
  r.speed = 0; r.y = 0; r.vy = 0; r.air = false; r.onRamp = false; r.boostT = 0; r.finish = 0
  r.prog = s; r.lat = lat
  r.idx = track.nearest(r.pos).idx
}

function resetRace() {
  placeOnGrid(rivals[0], -6, -4.6)
  placeOnGrid(rivals[1], -6, 4.6)
  placeOnGrid(player, -13, -2.3)
  placeOnGrid(rivals[2], -13, 2.3)
  player.pIdx = (-13 / L) * N
  for (const r of rivals) { r.laneT = r.lat; r.nextLane = 2 + Math.random() * 3 }
  for (const c of coins) c.on = true
  for (const m of mailboxes) m.delivered = false
  for (const c of cones) { c.hit = 0; c.mesh.position.copy(c.home); c.mesh.rotation.set(0, 0, 0) }
  for (const p of papers) scene.remove(p.mesh)
  papers.length = 0
  Object.assign(G, { t: 0, count: 3.999, coins: 0, papers: 0, bag: BAG_SIZE, meter: 0, lap: 1, wrongT: 0, toastT: 0 })
  G.mode = 'countdown'; G.lastBeep = 4
  G.paused = false
  for (const id of ['menu', 'done', 'pause']) $(id).classList.add('hidden')
  $('hud').classList.remove('hidden')
  $('touch').classList.toggle('hidden', !(input.usedTouch || matchMedia('(pointer: coarse)').matches))
  snapCamera()
}

function toast(text, t = 1.2) { $('toast').textContent = text; $('toast').classList.add('on'); G.toastT = t }

// ---------- physics ----------
const fwd = new THREE.Vector3(), tmpV = new THREE.Vector3()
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
      if (r.isPlayer) toast('Nice air!', 0.8)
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
  if (!racing) top = 0
  if (inp.brake && racing) p.speed = Math.max(0, p.speed - BRAKE * dt)
  else if (p.speed < top) p.speed = Math.min(top, p.speed + (p.boostT > 0 ? ACCEL * 3 : ACCEL) * dt)
  else p.speed = Math.max(top, p.speed - 22 * dt)

  const grip = p.air ? 0.35 : Math.min(1, 0.35 + p.speed / 14)
  p.heading -= inp.steer * TURN * grip * dt
  fwd.set(Math.sin(p.heading), 0, Math.cos(p.heading))
  p.pos.addScaledVector(fwd, p.speed * dt)

  // soft wall at the front lawns
  const limit = ROAD_W / 2 + SIDEWALK + 5
  if (Math.abs(near.lat) > limit) {
    const r = track.right[near.idx]
    p.pos.addScaledVector(r, (Math.abs(near.lat) - limit) * -Math.sign(near.lat))
    p.speed *= 1 - 2 * dt
  }

  if (racing && !p.air && onPad(p.prog, p.lat) && p.boostT < 0.9) { p.boostT = 1.0; sound.boost(); toast('Boost!', 0.6) }
  if (racing && inp.boost && G.meter >= 33.3 && p.boostT < 0.3) { G.meter -= 33.34; p.boostT = BOOST_TIME; sound.boost() }
  verticalStep(p, dt)

  // wrong way
  const t = track.tan[p.idx]
  G.wrongT = (racing && p.speed > 4 && fwd.dot(t) < -0.2) ? G.wrongT + dt : 0
  $('warn').classList.toggle('hidden', G.wrongT < 1)
}

function updateRival(r, dt) {
  const racing = G.mode === 'race'
  const gap = r.prog - player.prog
  const want = gap > 40 ? 0.9 : gap < -40 ? 1.12 : 1 + (-gap / 40) * 0.06 // rubber band
  r.rubber += (want - r.rubber) * dt
  let top = racing ? r.base * r.rubber : 0
  if (r.boostT > 0) { top = BOOST_SPEED * 0.92; r.boostT -= dt }
  if (racing && r.finish) top = Math.min(top, 12)
  r.speed += Math.sign(top - r.speed) * Math.min(Math.abs(top - r.speed), (r.boostT > 0 ? 40 : ACCEL) * dt)
  r.prog += r.speed * dt
  r.nextLane -= dt
  if (r.nextLane <= 0) { r.laneT = LANES[(Math.random() * 3) | 0] + (Math.random() - 0.5); r.nextLane = 2.5 + Math.random() * 3 }
  const latPrev = r.lat
  r.lat += Math.sign(r.laneT - r.lat) * Math.min(Math.abs(r.laneT - r.lat), 3.2 * dt)
  const a = track.at(r.prog)
  r.pos.copy(a.pos).addScaledVector(a.right, r.lat)
  r.heading = Math.atan2(a.tan.x, a.tan.z) - (r.lat - latPrev) / Math.max(dt, 1e-4) * 0.04
  r.steer = Math.max(-1, Math.min(1, (r.lat - latPrev) / Math.max(dt, 1e-4) / 3))
  if (racing && !r.air && onPad(r.prog, r.lat) && r.boostT <= 0) r.boostT = 1.0
  verticalStep(r, dt)
  if (racing && !r.finish && r.prog >= LAPS * L) r.finish = G.t

  // bump with the player
  tmpV.subVectors(player.pos, r.pos).setY(0)
  const dist = tmpV.length()
  if (dist < 1.5 && Math.abs(player.y - r.y) < 1) {
    tmpV.normalize().multiplyScalar(1.5 - dist)
    player.pos.add(tmpV)
    r.lat -= tmpV.dot(a.right) * 0.6
    player.speed *= 0.97
    if (G.bumpCd <= 0) { sound.bump(); G.bumpCd = 0.5 }
  }
}

function updateCoins(dt) {
  const spin = G.t * 4
  coins.forEach((c, i) => {
    if (!c.on && G.mode === 'race' && (c.back -= dt) <= 0) c.on = true
    if (c.on && G.mode === 'race') {
      const dx = c.pos.x - player.pos.x, dz = c.pos.z - player.pos.z
      if (dx * dx + dz * dz < 2.6 && Math.abs(c.pos.y - 1.1 - player.y) < 2.2) {
        c.on = false; c.back = 10
        G.coins++; G.meter = Math.min(100, G.meter + BOOST_PER_COIN); sound.coin()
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
      sound.bump(); toast('Bonk!', 0.6)
    }
  }
}

// ---------- newspapers ----------
function throwPaper() {
  if (G.mode !== 'race' || (G.throwCd || 0) > 0) return
  if (G.bag <= 0) { toast('Bag empty! Refill at the start line', 1.2); G.throwCd = 0.5; return }
  G.throwCd = 0.5; G.bag--
  fwd.set(Math.sin(player.heading), 0, Math.cos(player.heading))
  const right = tmpV.set(-fwd.z, 0, fwd.x)
  let target = null, bd = Infinity
  for (const m of mailboxes) {
    if (m.delivered) continue
    const dx = m.pos.x - player.pos.x, dz = m.pos.z - player.pos.z
    const ahead = dx * fwd.x + dz * fwd.z, side = Math.abs(dx * right.x + dz * right.z)
    const dist = Math.hypot(dx, dz)
    if (ahead > -2 && ahead < THROW_RANGE && side < 16 && dist < bd) { bd = dist; target = m }
  }
  const mesh = makePaper(); scene.add(mesh)
  const from = player.pos.clone().setY(player.y + 1.8)
  let to
  if (target) to = target.pos.clone()
  else to = player.pos.clone().addScaledVector(fwd, player.speed * 0.5 + 4).addScaledVector(right, 9).setY(0.15)
  papers.push({ mesh, from, to, t: 0, dur: target ? 0.45 : 0.6, target, life: 2.5 })
  if (target) target.delivered = true // reserve so two throws don't pick the same box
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
        sound.deliver(); toast('Delivered! +boost', 0.9)
      }
    } else if ((p.life -= dt) <= 0) { scene.remove(p.mesh); papers.splice(i, 1) }
  }
}

// ---------- camera ----------
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3()
function cameraGoal() {
  fwd.set(Math.sin(player.heading), 0, Math.cos(player.heading))
  camPos.copy(player.pos).addScaledVector(fwd, -8.5).setY(player.y * 0.6 + 4.2)
  camLook.copy(player.pos).addScaledVector(fwd, 6).setY(player.y * 0.8 + 1.6)
}
function snapCamera() { cameraGoal(); camera.position.copy(camPos); camera.lookAt(camLook) }
function updateCamera(dt) {
  cameraGoal()
  const k = 1 - Math.exp(-7 * dt)
  camera.position.lerp(camPos, k)
  G.look = (G.look || camLook.clone()).lerp(camLook, 1 - Math.exp(-12 * dt))
  camera.lookAt(G.look)
  const fov = player.boostT > 0 ? 82 : 68 + Math.min(6, player.speed / 6)
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 5)
  camera.updateProjectionMatrix()
  sun.position.copy(player.pos).add(tmpV.set(35, 60, 20)); sun.target.position.copy(player.pos)
}

// ---------- HUD ----------
const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`
const ord = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th')
function place() {
  return 1 + rivals.filter(r => (r.finish && (!player.finish || r.finish < player.finish)) || (!r.finish && !player.finish && r.prog > player.prog)).length
}
function updateHud() {
  const lap = Math.min(LAPS, Math.max(1, Math.floor(player.prog / L) + 1))
  if (lap > G.lap && G.mode === 'race') { G.lap = lap; for (const m of mailboxes) m.delivered = false; G.bag = BAG_SIZE; toast(lap === LAPS ? 'Final lap! Bag refilled' : `Lap ${lap}: bag refilled`, 1.3) }
  $('lap').textContent = `${lap}/${LAPS}`
  $('time').textContent = fmt(G.t)
  $('coins').textContent = G.coins
  $('papers').textContent = G.bag
  const n = place()
  $('place').innerHTML = `${n}<sup>${ord(n).slice(String(n).length)}</sup>`
  $('boostBar').style.width = G.meter + '%'
}

function finishRace() {
  player.finish = G.t
  G.mode = 'done'
  const n = place()
  const best = save.best && save.best < G.t ? save.best : G.t
  const newBest = best === G.t
  save.best = best; save.races = (save.races || 0) + 1; if (n === 1) save.wins = (save.wins || 0) + 1
  writeSave()
  $('doneTitle').textContent = n === 1 ? 'You won!' : `${ord(n)} place`
  $('doneStats').innerHTML = `
    <span>Time</span><b>${fmt(G.t)}${newBest ? ' (best!)' : ''}</b>
    <span>Best time</span><b>${fmt(best)}</b>
    <span>Coins</span><b>${G.coins}</b>
    <span>Papers delivered</span><b>${G.papers}</b>
    <span>Wins</span><b>${save.wins || 0} of ${save.races}</b>`
  setTimeout(() => { if (G.mode === 'done') $('done').classList.remove('hidden') }, 1200)
}

function showMenu() {
  G.mode = 'menu'; G.paused = false
  $('pauseBtn').textContent = 'Pause'
  for (const id of ['done', 'pause', 'hud']) $(id).classList.add('hidden')
  $('menu').classList.remove('hidden')
  $('best').textContent = save.best ? `Best time: ${fmt(save.best)} · Wins: ${save.wins || 0}` : ''
}

function setPaused(on) {
  if (G.mode !== 'race' && G.mode !== 'countdown') return
  G.paused = on
  $('pause').classList.toggle('hidden', !on)
  $('pauseBtn').textContent = on ? 'Resume' : 'Pause'
}

// ---------- main loop ----------
const clock = new THREE.Clock()
let menuSpin = 0
function frame() {
  const dt = Math.min(clock.getDelta(), 1 / 20)
  const inp = input.poll()
  if (inp.pause) setPaused(!G.paused)
  for (let i = 0; i < (G.steps || 1); i++) step(dt, inp, i)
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
    updatePlayer(dt, G.mode === 'done' ? { steer: 0, brake: true } : inp)
    for (const r of rivals) updateRival(r, dt)
    updateCoins(dt); updateCones(dt); updatePapers(dt)
    if (G.mode === 'race' && player.prog >= LAPS * L) finishRace()
    if (G.mode === 'race' || G.mode === 'countdown') updateHud()
    if (G.toastT > 0 && (G.toastT -= dt) <= 0) $('toast').classList.remove('on')
    updateCamera(dt)
  }

  for (const r of [player, ...rivals]) {
    r.group.position.copy(r.pos).setY(r.y)
    r.group.rotation.y = r.heading
    animateRider(r, G.paused ? 0 : dt, r.speed, r.isPlayer ? input.steer : r.steer || 0, r.air)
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
const soundLabel = on => { $('soundBtn').textContent = on ? 'Sound' : 'Muted'; $('soundBtn').setAttribute('aria-pressed', String(!on)) }
soundLabel(sound.on)
$('soundBtn').onclick = () => soundLabel(sound.toggle())
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true) })

// start positions for the menu background
placeOnGrid(player, -13, -2.3)
rivals.forEach((r, i) => placeOnGrid(r, [-6, -6, -13][i], [-4.6, 4.6, 2.3][i]))
showMenu()
frame()

// test hook for automated checks
window.__pb = { G, player, rivals, track, mailboxes, coins, start, finishRace, L, LAPS }
