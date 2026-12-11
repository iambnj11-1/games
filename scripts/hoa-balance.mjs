// Headless balance check for HOA Violation Patrol.
//   node scripts/hoa-balance.mjs
// Plays every map with three simple bots and prints lives left (or the wave lost on).
//   idle   - builds nothing (should always lose)
//   towers - builds and upgrades, but the hero stands still (should struggle on later maps)
//   casual - builds and stands next to its best tower, never whistles or lasers
//   active - builds, stands next to its best tower, whistles and lasers (should win every map)
import '../hoa-patrol/rules.js'

const { MAPS, TOWERS, newGame, startWaves, update, padAction, whistle, laser, towerStats, RULES, stars } = globalThis.HOA
const ORDER = [0, 1, 0, 2, 3, 0]

function coverage(map, pad) {
  let n = 0
  for (const path of map.paths) {
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i]
      const b = path[i + 1]
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8)
      for (let s = 0; s < steps; s++) {
        const x = a.x + ((b.x - a.x) * s) / steps
        const y = a.y + ((b.y - a.y) * s) / steps
        if (Math.hypot(x - pad.x, y - pad.y) <= 140) n++
      }
    }
  }
  return n
}

function play(mapIdx, bot, seed = 1, opts = {}) {
  let r = seed
  Math.random = () => ((r = (r * 16807) % 2147483647) / 2147483647)
  const g = newGame(mapIdx, opts)
  const padOrder = g.pads.map((p, i) => [i, coverage(g.map, p)]).sort((a, b) => b[1] - a[1]).map(x => x[0])
  startWaves(g)
  const dt = 1 / 60
  let built = 0
  let tick = 0
  while (!g.over && !g.won && g.time < (opts.endless ? 4000 : 1200)) {
    if (bot !== 'idle' && tick++ % 6 === 0) {
      const next = padOrder[built]
      if (next != null && g.cash >= TOWERS[ORDER[built % ORDER.length]].cost) {
        if (padAction(g, next, ORDER[built % ORDER.length])) built++
      } else if (next == null || g.cash > 200) {
        for (const i of padOrder) {
          const t = g.pads[i].tower
          if (t && t.tier === 1 && g.cash >= TOWERS[t.defIdx].upCost) { padAction(g, i, t.defIdx); break }
        }
      }
    }
    if (bot === 'active' || bot === 'casual') {
      const home = g.pads[padOrder[0]]
      const tx = home.x + 30
      const ty = home.y + 10
      const d = Math.hypot(tx - g.hero.x, ty - g.hero.y)
      g.hero.vx = d > 6 ? (tx - g.hero.x) / d : 0
      g.hero.vy = d > 6 ? (ty - g.hero.y) / d : 0
      const near = g.enemies.filter(e => Math.hypot(e.x - g.hero.x, e.y - g.hero.y) <= RULES.whistleRadius).length
      if (bot === 'active') {
        if (near >= 3) whistle(g)
        laser(g)
      }
    }
    update(g, dt)
    g.events.length = 0
  }
  if (opts.endless) return `reached wave ${g.wave + 1}`
  return g.won ? `cash ${g.cash} WIN ${g.lives}/${g.maxLives} lives, ${stars(g)} stars, ${g.points} pts` : `LOST on wave ${g.wave + 1}/${g.map.waves.length}`
}

let ok = true
for (let m = 0; m < MAPS.length; m++) {
  console.log(`\nMap ${m + 1}: ${MAPS[m].name}`)
  for (const bot of ['idle', 'towers', 'casual', 'active']) {
    const results = [1, 2, 3].map(s => play(m, bot, s))
    console.log(`  ${bot.padEnd(7)} ${results.join(' | ')}`)
    if (bot === 'idle' && results.some(x => x.startsWith('WIN'))) ok = false
    if (bot === 'active' && results.some(x => x.startsWith('LOST'))) ok = false
  }
}
console.log('\nHard mode (active bot):')
for (let m = 0; m < MAPS.length; m++) console.log(`  ${MAPS[m].name.padEnd(13)} ${play(m, 'active', 1, { hard: true })}`)
console.log(`\nEndless on Cracked Lane (active bot): ${play(2, 'active', 1, { endless: true })}`)
console.log(ok ? '\nBalance check passed.' : '\nBalance check FAILED.')
process.exit(ok ? 0 : 1)
