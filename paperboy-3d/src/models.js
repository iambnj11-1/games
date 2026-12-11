// Stand-in 3D models made from simple shapes. Swap these for real .glb models later
// (see README: "Art and models needed next").
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const lambert = c => new THREE.MeshLambertMaterial({ color: c })

// ---------- rider on a bike ----------
// Faces +z. Returns { group, legs, wheels, body } so main.js can animate it.
export function makeRider({ shirt = 0xffffff, cap = 0xd62828, bike = 0xd62828, pants = 0x2f5d9e, skin = 0x8d5a3b, bag = 0x8a5a2b } = {}) {
  const group = new THREE.Group()
  const lean = new THREE.Group() // leans into turns
  group.add(lean)

  // bike
  const bikeM = lambert(bike), dark = lambert(0x1d1f24), metal = lambert(0xb9bec6)
  const wheels = []
  for (const z of [-0.75, 0.75]) {
    const w = new THREE.Group()
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.09, 8, 20), dark)
    tire.rotation.y = Math.PI / 2
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.14, 8), metal)
    hub.rotation.z = Math.PI / 2
    const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.8, 0.04), metal)
    const spoke2 = spoke1.clone(); spoke2.rotation.x = Math.PI / 2
    w.add(tire, hub, spoke1, spoke2)
    w.position.set(0, 0.5, z)
    lean.add(w); wheels.push(w)
  }
  const tube = (len, x, y, z, rx, rz = 0, r = 0.06) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), bikeM)
    m.position.set(x, y, z); m.rotation.x = rx; m.rotation.z = rz
    lean.add(m); return m
  }
  tube(1.0, 0, 0.85, 0.05, Math.PI / 2.4) // top/down tube
  tube(0.75, 0, 0.75, -0.35, -0.35) // seat tube
  tube(0.7, 0, 0.85, 0.62, 0.35) // fork
  tube(0.6, 0, 0.55, -0.45, Math.PI / 2) // chain stay
  const bars = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 8), dark)
  bars.rotation.z = Math.PI / 2; bars.position.set(0, 1.22, 0.72); lean.add(bars)
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.38), dark)
  seat.position.set(0, 1.13, -0.42); lean.add(seat)

  // rider
  const body = new THREE.Group(); body.position.set(0, 1.15, -0.3); lean.add(body)
  const skinM = lambert(skin), pantsM = lambert(pants)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.34), lambert(shirt))
  torso.position.set(0, 0.42, 0.18); torso.rotation.x = 0.45; body.add(torso)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 12), skinM)
  head.position.set(0, 0.95, 0.42); body.add(head)
  const capM = lambert(cap)
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.265, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), capM)
  dome.position.set(0, 1.0, 0.42); body.add(dome)
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 12, 1, false, -Math.PI / 2, Math.PI), capM)
  brim.position.set(0, 1.02, 0.6); brim.rotation.y = Math.PI / 2; body.add(brim)
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.75), skinM)
    arm.position.set(0.3 * s, 0.6, 0.55); arm.rotation.x = 0.55; body.add(arm)
  }
  // messenger bag with papers
  const bagM = lambert(bag)
  const bagBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.3), bagM)
  bagBox.position.set(0, 0.45, -0.12); bagBox.rotation.x = 0.45; body.add(bagBox)
  const paperM = lambert(0xf1eee4)
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 8), paperM)
    p.position.set(-0.2 + i * 0.13, 0.72, -0.2); p.rotation.x = 0.2; body.add(p)
  }
  // legs pedal around a crank
  const legs = []
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(0.16 * s, 0, 0); body.add(pivot)
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.55), pantsM)
    thigh.position.set(0, -0.05, 0.25); pivot.add(thigh)
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.6, 0.16), pantsM)
    shin.position.set(0, -0.35, 0.5); pivot.add(shin)
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.32), lambert(0xffffff))
    shoe.position.set(0, -0.66, 0.56); pivot.add(shoe)
    legs.push(pivot)
  }
  // boost flames behind the back wheel (hidden until boosting)
  const flame = new THREE.Group()
  const fm1 = new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
  const fm2 = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
  for (const sx of [-0.18, 0.18]) {
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.1, 8), fm1); outer.rotation.x = -Math.PI / 2; outer.position.set(sx, 0.45, -1.55)
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.7, 8), fm2); inner.rotation.x = -Math.PI / 2; inner.position.set(sx, 0.45, -1.35)
    flame.add(outer, inner)
  }
  flame.visible = false
  lean.add(flame)

  // merge the still parts of each moving piece into one mesh (fewer draw calls on phones)
  bake(lean); bake(body); for (const w of wheels) bake(w); for (const l of legs) bake(l)
  group.traverse(o => { if (o.isMesh && !o.material.blending) o.castShadow = true })
  return { group, lean, legs, wheels, body, flame }
}

// Merge a group's direct mesh children (plain colored ones) into one vertex-colored mesh.
const bakedMat = new THREE.MeshLambertMaterial({ vertexColors: true })
function bake(g) {
  const parts = g.children.filter(o => o.isMesh && o.material.isMeshLambertMaterial && !o.material.map)
  if (parts.length < 2) return
  const geos = parts.map(m => {
    m.updateMatrix()
    const geo = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone())
    geo.deleteAttribute('uv'); geo.applyMatrix4(m.matrix)
    const c = m.material.color, n = geo.attributes.position.count, cs = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { cs[i * 3] = c.r; cs[i * 3 + 1] = c.g; cs[i * 3 + 2] = c.b }
    geo.setAttribute('color', new THREE.BufferAttribute(cs, 3))
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'color'].includes(k)) geo.deleteAttribute(k)
    return geo
  })
  for (const m of parts) g.remove(m)
  g.add(new THREE.Mesh(mergeGeometries(geos), bakedMat))
}

export function animateRider(r, dt, speed, steer, air, boosting) {
  r.flame.visible = !!boosting
  if (boosting) { const f = 0.8 + Math.random() * 0.5; r.flame.scale.set(1, 1, f) }
  r.phase = (r.phase || 0) + dt * speed * 0.55
  r.legs[0].rotation.x = Math.sin(r.phase) * 0.45
  r.legs[1].rotation.x = Math.sin(r.phase + Math.PI) * 0.45
  for (const w of r.wheels) w.rotation.x += dt * speed / 0.5
  const target = -steer * Math.min(1, speed / 20) * 0.32
  r.lean.rotation.z += (target - r.lean.rotation.z) * Math.min(1, dt * 8)
  r.lean.rotation.x += ((air ? -0.25 : 0) - r.lean.rotation.x) * Math.min(1, dt * 6)
  r.body.position.y = 1.15 + Math.abs(Math.sin(r.phase)) * 0.03
}

// ---------- road textures ----------
export function roadTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256
  const g = c.getContext('2d')
  g.fillStyle = '#4d4f55'; g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 2600; i++) { const v = 60 + Math.random() * 40 | 0; g.fillStyle = `rgb(${v},${v},${v + 4})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2) }
  g.fillStyle = '#f4f1e8'; g.fillRect(6, 0, 6, 256); g.fillRect(244, 0, 6, 256)
  g.fillStyle = '#ffd23f'
  for (const x of [256 / 3, 512 / 3]) g.fillRect(x - 3, 0, 6, 128)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}

export function grassTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128
  const g = c.getContext('2d')
  g.fillStyle = '#6fbf4b'; g.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 900; i++) { g.fillStyle = Math.random() < .5 ? '#64b343' : '#7dcb57'; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 3) }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(120, 120)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function checkerTexture(cols = 8, rows = 2) {
  const c = document.createElement('canvas'); c.width = cols * 16; c.height = rows * 16
  const g = c.getContext('2d')
  for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fafafa'; g.fillRect(x * 16, y * 16, 16, 16) }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function arrowTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128
  const g = c.getContext('2d')
  g.fillStyle = '#ff8c1a'; g.fillRect(0, 0, 128, 128)
  g.fillStyle = '#ffe14d'
  for (const y of [70, 20]) { g.beginPath(); g.moveTo(14, y + 40); g.lineTo(64, y); g.lineTo(114, y + 40); g.lineTo(94, y + 40); g.lineTo(64, y + 16); g.lineTo(34, y + 40); g.fill() }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}

// ---------- static scenery, merged into one mesh ----------
// add(geometry, color, matrix) many times, then build() once.
export function sceneryBatch() {
  const parts = []
  const col = new THREE.Color()
  return {
    add(geo, color, m) {
      const g = (geo.index ? geo.toNonIndexed() : geo.clone())
      g.deleteAttribute('uv')
      g.applyMatrix4(m)
      col.set(color)
      const n = g.attributes.position.count, cs = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) { cs[i * 3] = col.r; cs[i * 3 + 1] = col.g; cs[i * 3 + 2] = col.b }
      g.setAttribute('color', new THREE.BufferAttribute(cs, 3))
      parts.push(g)
    },
    build() {
      const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ vertexColors: true }))
      mesh.receiveShadow = true
      return mesh
    },
  }
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler()
export function mat(x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
  return M.clone().compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz))
}

const BOX = new THREE.BoxGeometry(1, 1, 1)
const ROOF = new THREE.ConeGeometry(0.75, 1, 4); ROOF.rotateY(Math.PI / 4)
const TRUNK = new THREE.CylinderGeometry(0.25, 0.35, 1, 6)
const LEAF = new THREE.IcosahedronGeometry(1, 0)
const CONE = new THREE.ConeGeometry(0.5, 1, 10)
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10)

const HOUSE_COLORS = [0x6fb3f2, 0xffd08a, 0xff9e9e, 0x9fe08a, 0xfff3d6, 0xc7a8ff, 0xffb85c, 0x7fe0d0]
const ROOF_COLORS = [0xb0412e, 0x7a2e2e, 0x35577d, 0x5a3d33, 0x2f6b4f]

// A house at (x, z) whose front faces angle ry.
export function addHouse(batch, x, z, ry, rnd) {
  const w = 9 + rnd() * 4, d = 8 + rnd() * 3, h = 4.5 + rnd() * 2.5
  const wall = HOUSE_COLORS[(rnd() * HOUSE_COLORS.length) | 0]
  const roof = ROOF_COLORS[(rnd() * ROOF_COLORS.length) | 0]
  const c = Math.cos(ry), s = Math.sin(ry)
  const local = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c]
  batch.add(BOX, wall, mat(x, h / 2, z, ry, w, h, d))
  batch.add(ROOF, roof, mat(x, h + 1.6, z, ry, w * 1.05, 3.2, d * 1.15))
  const [dx, dz] = local(0, d / 2 + 0.05)
  batch.add(BOX, 0x6b4226, mat(dx, 1.1, dz, ry, 1.3, 2.2, 0.15))
  for (const sx of [-1, 1]) {
    const [wx, wz] = local(sx * w * 0.28, d / 2 + 0.05)
    batch.add(BOX, 0xcfe8ff, mat(wx, h * 0.55, wz, ry, 1.5, 1.2, 0.12))
    batch.add(BOX, 0xffffff, mat(wx, h * 0.55, wz, ry, 1.75, 1.45, 0.08))
  }
  if (rnd() < 0.5) { // porch
    const [px, pz] = local(0, d / 2 + 1.2)
    batch.add(BOX, 0xe8e1d0, mat(px, 0.15, pz, ry, w * 0.55, 0.3, 2.4))
  }
  if (rnd() < 0.6) { // chimney
    const [cx, cz] = local(w * 0.25, -d * 0.1)
    batch.add(BOX, 0x9c4a3a, mat(cx, h + 2.2, cz, ry, 0.8, 2.6, 0.8))
  }
}

export function addTree(batch, x, z, rnd) {
  const s = 0.8 + rnd() * 0.6
  batch.add(TRUNK, 0x6b4a2b, mat(x, 1.3 * s, z, 0, s, 2.6 * s, s))
  batch.add(LEAF, rnd() < .5 ? 0x3f8f3a : 0x4fa043, mat(x, 3.6 * s, z, rnd() * 3, 2.3 * s, 2.1 * s, 2.3 * s))
  batch.add(LEAF, 0x5cb04d, mat(x + 0.6 * s, 4.6 * s, z + 0.3 * s, rnd() * 3, 1.5 * s, 1.4 * s, 1.5 * s))
}

export function addMailbox(batch, x, z, ry) {
  batch.add(BOX, 0x6b4a2b, mat(x, 0.55, z, ry, 0.14, 1.1, 0.14))
  batch.add(BOX, 0xc8312b, mat(x, 1.25, z, ry, 0.5, 0.45, 0.8))
  batch.add(CYL, 0xc8312b, mat(x, 1.47, z, ry, 0.5, 0.8, 0.22, Math.PI / 2))
}

export function addFence(batch, x, z, ry, len) {
  const c = Math.cos(ry), s = Math.sin(ry)
  batch.add(BOX, 0xf6f3ea, mat(x, 0.55, z, ry, len, 0.12, 0.08))
  batch.add(BOX, 0xf6f3ea, mat(x, 0.25, z, ry, len, 0.12, 0.08))
  for (let i = -len / 2; i <= len / 2; i += 0.6) batch.add(BOX, 0xf6f3ea, mat(x + i * c, 0.45, z - i * s, ry, 0.14, 0.9, 0.08))
}

export function addCone(batch, x, z) {
  batch.add(CONE, 0xff7a1a, mat(x, 0.45, z, 0, 0.7, 0.9, 0.7))
  batch.add(BOX, 0xff7a1a, mat(x, 0.04, z, 0, 0.9, 0.08, 0.9))
}

// Traffic cone as its own mesh (can be knocked over).
export function makeCone() {
  const g = new THREE.Group()
  const m = new THREE.Mesh(CONE, lambert(0xff7a1a)); m.scale.set(0.8, 1, 0.8); m.position.y = 0.5
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.31, 0.16, 10), lambert(0xffffff)); band.position.y = 0.52
  const base = new THREE.Mesh(BOX, lambert(0xff7a1a)); base.scale.set(1, 0.08, 1); base.position.y = 0.04
  g.add(m, band, base)
  g.traverse(o => { if (o.isMesh) o.castShadow = true })
  return g
}

export function makeCoinMesh(count) {
  const geo = new THREE.CylinderGeometry(0.55, 0.55, 0.12, 20)
  geo.rotateX(Math.PI / 2)
  const mat = new THREE.MeshStandardMaterial({ color: 0xffc928, emissive: 0x6b4a00, metalness: 0.6, roughness: 0.3 })
  const mesh = new THREE.InstancedMesh(geo, mat, count)
  mesh.castShadow = true
  return mesh
}

export function makePaper() {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.6, 8), lambert(0xf1eee4))
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.1, 8), lambert(0xd62828))
  m.add(band); m.castShadow = true
  return m
}

// Wedge ramp, 6 long, rising to h at the far end, facing +z.
export function rampGeometry(w = 5, len = 6, h = 1.6) {
  const g = new THREE.BufferGeometry()
  const x = w / 2
  const v = [
    -x, 0, 0, x, 0, 0, x, h, len, -x, 0, 0, x, h, len, -x, h, len, // slope
    -x, 0, len, -x, h, len, x, h, len, -x, 0, len, x, h, len, x, 0, len, // back
    -x, 0, 0, -x, h, len, -x, 0, len, x, 0, 0, x, 0, len, x, h, len, // sides
  ]
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.computeVertexNormals()
  return g
}

// ---------- extra scenery for a brighter, busier look ----------
const POLE = new THREE.CylinderGeometry(0.1, 0.14, 1, 6)
const SPHERE = new THREE.SphereGeometry(1, 10, 8)
export function addLamp(batch, x, z, ry) {
  batch.add(POLE, 0x3a3f47, mat(x, 3, z, 0, 1, 6, 1))
  const c = Math.cos(ry), s = Math.sin(ry)
  batch.add(BOX, 0x3a3f47, mat(x + s * 0.7, 6, z + c * 0.7, ry, 0.15, 0.15, 1.5))
  batch.add(BOX, 0xfff2b3, mat(x + s * 1.35, 5.85, z + c * 1.35, ry, 0.45, 0.18, 0.6))
}
export function addBush(batch, x, z, rnd) {
  const s = 0.7 + rnd() * 0.5
  batch.add(SPHERE, 0x3f9a3a, mat(x, 0.5 * s, z, 0, 1.1 * s, 0.8 * s, 1.1 * s))
  const flower = [0xff5fa2, 0xffd23f, 0xff6b3d, 0xffffff, 0xb28dff][(rnd() * 5) | 0]
  for (let i = 0; i < 4; i++) batch.add(SPHERE, flower, mat(x + (rnd() - 0.5) * 1.4 * s, 0.9 * s, z + (rnd() - 0.5) * 1.4 * s, 0, 0.18, 0.18, 0.18))
}
// a string of triangle flags between two points, sagging in the middle
export function addBunting(batch, a, b, h) {
  const cols = [0xff4757, 0xffa502, 0xffd23f, 0x2ed573, 0x1e90ff, 0xa55eea]
  const n = 14, dx = b.x - a.x, dz = b.z - a.z, ry = Math.atan2(dx, dz)
  for (let i = 0; i <= n; i++) {
    const t = i / n, y = h - Math.sin(t * Math.PI) * 1.2
    batch.add(CONE, cols[i % cols.length], mat(a.x + dx * t, y - 0.3, a.z + dz * t, ry, 0.38, 0.55, 0.06, Math.PI))
    if (i < n) { // rope to the next flag
      const t2 = (i + 1) / n, y2 = h - Math.sin(t2 * Math.PI) * 1.2, len = Math.hypot(dx / n, dz / n, y2 - y)
      batch.add(BOX, 0xffffff, mat(a.x + dx * (t + t2) / 2, (y + y2) / 2, a.z + dz * (t + t2) / 2, ry, 0.03, 0.03, len, -Math.atan2(y2 - y, Math.hypot(dx / n, dz / n))))
    }
  }
}

// Sky dome with a vertical gradient, puffy clouds and hills on the horizon (not fogged).
export function makeSky() {
  const g = new THREE.Group()
  const geo = new THREE.SphereGeometry(900, 32, 16)
  const top = new THREE.Color(0x2f8ff0), mid = new THREE.Color(0x8fd3ff), low = new THREE.Color(0xffe9c2)
  const cs = [], pos = geo.attributes.position, c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 900
    if (y > 0.15) c.lerpColors(mid, top, Math.min(1, (y - 0.15) / 0.6)); else c.lerpColors(low, mid, Math.max(0, (y + 0.05) / 0.2))
    cs.push(c.r, c.g, c.b)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3))
  g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })))
  // clouds
  const cloudParts = [], rnd = (() => { let s = 3; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646 })()
  for (let k = 0; k < 16; k++) {
    const a = rnd() * Math.PI * 2, r = 520 + rnd() * 200, y = 110 + rnd() * 120
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r
    for (let j = 0; j < 6; j++) {
      const b = SPHERE.clone(); const s = 18 + rnd() * 22
      b.applyMatrix4(mat(cx + (rnd() - 0.5) * 70, y + rnd() * 12, cz + (rnd() - 0.5) * 70, 0, s * 1.6, s * 0.8, s))
      b.deleteAttribute('uv'); cloudParts.push(b)
    }
  }
  g.add(new THREE.Mesh(mergeGeometries(cloudParts), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: 0.95 })))
  // rolling hills ring
  const hills = []
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2 + rnd() * 0.1, r = 600 + rnd() * 80
    const h = SPHERE.clone(); const s = 70 + rnd() * 60
    h.applyMatrix4(mat(Math.cos(a) * r, -10, Math.sin(a) * r, 0, s * 1.8, s * (0.45 + rnd() * 0.4), s))
    h.deleteAttribute('uv'); hills.push(h)
  }
  g.add(new THREE.Mesh(mergeGeometries(hills), new THREE.MeshBasicMaterial({ color: 0x7fbf6a, fog: false })))
  return g
}
