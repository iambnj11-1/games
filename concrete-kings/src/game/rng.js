// Small seedable random number generator (mulberry32).
// The game uses a random seed; tests call setSeed() so results are repeatable.

let state = (Math.random() * 2 ** 32) >>> 0

export function setSeed(seed) {
  state = seed >>> 0
}

export function random() {
  state = (state + 0x6d2b79f5) >>> 0
  let t = state
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export function randInt(min, max) {
  return min + Math.floor(random() * (max - min + 1))
}

export function pick(list) {
  return list[Math.floor(random() * list.length)]
}

export function shuffle(list) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function weightedPick(entries) {
  // entries: [[value, weight], ...]
  const total = entries.reduce((s, [, w]) => s + w, 0)
  let r = random() * total
  for (const [value, w] of entries) {
    r -= w
    if (r < 0) return value
  }
  return entries[entries.length - 1][0]
}
