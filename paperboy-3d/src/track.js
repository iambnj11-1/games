// The race track: one closed loop through the neighborhood.
// Everything on the road is placed by distance along the loop (s) and a
// sideways offset from the center line (lat, + is to the rider's right).
import * as THREE from 'three'

export const ROAD_W = 14 // 3 lanes
export const LANES = [-4.6, 0, 4.6]
export const SIDEWALK = 3
export const N = 1600 // samples along the loop

// Center line of Maple Lane, seen from above (x, z). Edit to reshape the track.
const POINTS = [
  [0, 40], [0, -60], [20, -150], [90, -200], [175, -185], [215, -115], [190, -45],
  [125, -25], [100, 40], [140, 110], [125, 185], [45, 215], [-35, 190], [-60, 120],
]

export function makeTrack() {
  const curve = new THREE.CatmullRomCurve3(POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal')
  const length = curve.getLength()
  const pos = [], tan = [], right = []
  for (let i = 0; i < N; i++) {
    const u = i / N
    const p = curve.getPointAt(u)
    const t = curve.getTangentAt(u).setY(0).normalize()
    pos.push(p); tan.push(t); right.push(new THREE.Vector3(-t.z, 0, t.x))
  }

  // Point and directions at distance s (any number, wraps around the loop).
  function at(s, out = {}) {
    const f = (((s / length) % 1) + 1) % 1 * N
    const i = Math.floor(f) % N, j = (i + 1) % N, k = f - Math.floor(f)
    out.pos = (out.pos || new THREE.Vector3()).lerpVectors(pos[i], pos[j], k)
    out.tan = (out.tan || new THREE.Vector3()).lerpVectors(tan[i], tan[j], k).normalize()
    out.right = (out.right || new THREE.Vector3()).set(-out.tan.z, 0, out.tan.x)
    return out
  }

  // Closest sample to a world point. hint = last index, searched nearby only.
  function nearest(p, hint = -1) {
    let best = -1, bd = Infinity
    const scan = i => {
      const q = pos[i], dx = p.x - q.x, dz = p.z - q.z, d = dx * dx + dz * dz
      if (d < bd) { bd = d; best = i }
    }
    if (hint < 0) for (let i = 0; i < N; i++) scan(i)
    else for (let o = -80; o <= 80; o++) scan((hint + o + N) % N)
    const q = pos[best], r = right[best]
    const lat = (p.x - q.x) * r.x + (p.z - q.z) * r.z
    return { idx: best, lat, dist: Math.sqrt(bd) }
  }

  return { curve, length, pos, tan, right, at, nearest }
}

// A flat ribbon that follows the loop, from offset a to offset b.
export function ribbon(track, a, b, y, vPerUnit) {
  const { pos, right } = track
  const verts = [], uvs = [], idx = []
  let dist = 0
  for (let i = 0; i <= N; i++) {
    const k = i % N
    if (i > 0) dist += pos[k].distanceTo(pos[(k - 1 + N) % N])
    const p = pos[k], r = right[k]
    verts.push(p.x + r.x * a, y, p.z + r.z * a, p.x + r.x * b, y, p.z + r.z * b)
    uvs.push(0, dist * vPerUnit, 1, dist * vPerUnit)
    if (i < N) { const o = i * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  // winding: make sure normals point up
  if (g.attributes.normal.getY(0) < 0) { g.setIndex(idx.map((_, n) => idx[n - (n % 3) + [0, 2, 1][n % 3]])); g.computeVertexNormals() }
  return g
}
