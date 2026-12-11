// HOA Violation Patrol: game rules (no drawing, no DOM).
// Loaded by index.html as a plain script, and by scripts/hoa-balance.mjs in Node
// for the headless balance check. Everything is in world units: a 960 x 540 field.
// The rules come from B's v8 demo; Maps 2 and 3 add new paths, enemies and waves.
(() => {
  const W = 960
  const H = 540
  const K = W / 1344 // map images are 1344 x 756

  const scalePts = pts => pts.map(([x, y]) => ({ x: x * K, y: y * K }))

  // Clockwise around the cul-de-sac: in on the upper lane, out on the lower lane.
  const LOOP_CW = [[-20, 668], [200, 572], [420, 458], [570, 345], [700, 268], [880, 248], [1020, 282], [1082, 362], [1052, 450], [950, 497], [800, 507], [640, 502], [480, 548], [300, 632], [120, 712], [0, 770]]
  // Cuts across the yards from the right edge and joins the loop.
  const YARD_CUT = [[1364, 215], [1250, 250], [1150, 300], [1082, 362], [1052, 450], [950, 497], [800, 507], [640, 502], [480, 548], [300, 632], [120, 712], [0, 770]]

  const TOWERS = [
    { id: 'citation', label: 'Citation', cost: 60, upCost: 75, range: 145, rate: 1.0, dmg: 14, color: '#b45309', blurb: 'Writes fines. Hits harder for every rule the target broke.' },
    { id: 'sprinkler', label: 'Sprinkler', cost: 65, upCost: 75, range: 135, rate: 0.7, dmg: 5, slow: 0.52, push: 36, color: '#0284c7', blurb: 'Soaks and slows. Pushes inflatables back.' },
    { id: 'speedbump', label: 'Single-File', cost: 70, upCost: 80, range: 120, rate: 1.1, dmg: 6, slow: 0.72, ruleTag: 'single', color: '#ca8a04', blurb: 'Slows and tags the Single-File rule.' },
    { id: 'swatch', label: 'Beige Kiosk', cost: 80, upCost: 85, range: 125, rate: 1.35, dmg: 8, stun: 0.65, ruleTag: 'beige', color: '#a8a29e', blurb: 'Stuns and tags the Beige-Only rule.' }
  ]

  const ENEMIES = {
    flamingo: { name: 'Flamingo', hp: 52, armor: 0, speed: 78, r: 17, cash: 18, pts: 10, leak: 1, inflatable: true },
    hedge: { name: 'Overgrown Hedge', hp: 95, armor: 2, speed: 46, r: 20, cash: 24, pts: 15, leak: 1, split: true },
    trimming: { name: 'Trimmings', hp: 32, armor: 0, speed: 84, r: 11, cash: 8, pts: 4, leak: 1 },
    trailer: { name: 'Camper Trailer', hp: 250, armor: 8, speed: 34, r: 25, cash: 60, pts: 40, leak: 3 },
    lawnFlamingo: { name: 'Lawn Flamingo', hp: 84, armor: 3, speed: 70, r: 17, cash: 20, pts: 14, leak: 1 },
    turkey: { name: 'Inflatable Turkey', hp: 150, armor: 0, speed: 56, r: 22, cash: 30, pts: 24, leak: 2, inflatable: true },
    truck: { name: 'Moving Truck', hp: 560, armor: 10, speed: 27, r: 30, cash: 120, pts: 90, leak: 5 }
  }

  // [enemy, count, gap seconds, path index]
  const MAPS = [
    {
      id: 'culdesac', name: 'Maple Court', blurb: 'The original cul-de-sac. 5 waves.',
      cash: 160, lives: 10,
      paths: [LOOP_CW],
      pads: [[330, 455], [640, 195], [930, 395], [700, 400], [470, 640]],
      hero: [728, 441],
      waves: [
        [['flamingo', 6, 0.95], ['hedge', 2, 1.8]],
        [['flamingo', 6, 0.75], ['hedge', 4, 1.3], ['flamingo', 4, 0.65]],
        [['hedge', 4, 1.2], ['trailer', 2, 3.6], ['flamingo', 6, 0.65]],
        [['flamingo', 8, 0.45], ['trailer', 2, 2.2], ['hedge', 5, 0.95], ['flamingo', 6, 0.42]],
        [['trailer', 2, 1.7], ['hedge', 5, 0.85], ['flamingo', 10, 0.38], ['trailer', 2, 1.6]]
      ],
      props: [['flower-bed', 1225, 372, 46], ['birdbath', 92, 470, 40], ['sign-for-sale', 600, 600, 40]]
    },
    {
      id: 'rowhouse', name: 'Brick Row', blurb: 'Row houses. They drive the loop the other way. 7 waves.',
      cash: 200, lives: 10, hpMult: 1.1,
      paths: [[...LOOP_CW].reverse()],
      pads: [[470, 645], [790, 565], [1160, 330], [930, 395], [700, 400], [330, 455]],
      hero: [800, 400],
      waves: [
        [['flamingo', 8, 0.8], ['lawnFlamingo', 2, 1.4]],
        [['hedge', 4, 1.2], ['flamingo', 8, 0.6]],
        [['lawnFlamingo', 6, 0.8], ['turkey', 1, 2], ['hedge', 3, 1.1]],
        [['trailer', 2, 3], ['flamingo', 10, 0.45], ['turkey', 2, 2.4]],
        [['hedge', 6, 0.9], ['lawnFlamingo', 8, 0.6], ['trailer', 2, 2.4]],
        [['turkey', 4, 1.4], ['flamingo', 14, 0.32], ['trailer', 3, 1.8], ['hedge', 6, 0.8]],
        [['trailer', 3, 1.7], ['lawnFlamingo', 10, 0.42], ['turkey', 4, 1.2], ['hedge', 6, 0.75], ['trailer', 2, 1.5]]
      ],
      props: [['trash-bin', 140, 300, 36]]
    },
    {
      id: 'rough', name: 'Cracked Lane', blurb: 'The rough street. Some cut through the yards. 8 waves.',
      cash: 220, lives: 10, hpMult: 1.15,
      paths: [LOOP_CW, YARD_CUT],
      pads: [[330, 455], [700, 400], [930, 395], [1200, 400], [800, 565], [470, 645]],
      hero: [760, 430],
      waves: [
        [['flamingo', 8, 0.8, 0], ['flamingo', 4, 0.9, 1]],
        [['hedge', 4, 1.1, 0], ['flamingo', 5, 0.9, 1], ['lawnFlamingo', 5, 0.7, 0]],
        [['turkey', 2, 2, 1], ['hedge', 5, 1, 0], ['lawnFlamingo', 6, 0.6, 0]],
        [['trailer', 2, 2.6, 0], ['flamingo', 12, 0.4, 1], ['hedge', 4, 1, 0]],
        [['lawnFlamingo', 10, 0.5, 0], ['turkey', 3, 1.5, 1], ['trailer', 2, 2.2, 0]],
        [['truck', 1, 3, 0], ['hedge', 6, 0.8, 1], ['flamingo', 12, 0.35, 0]],
        [['trailer', 3, 1.8, 1], ['turkey', 4, 1.3, 0], ['lawnFlamingo', 10, 0.42, 1], ['hedge', 5, 0.8, 0]],
        [['truck', 1, 2.5, 0], ['lawnFlamingo', 9, 0.45, 1], ['trailer', 2, 1.8, 0], ['turkey', 3, 1.3, 1], ['truck', 1, 2, 0]]
      ],
      props: [['trash-bin', 1290, 470, 34], ['turkey-inflatable', 225, 455, 54]]
    }
  ].map(m => ({
    ...m,
    paths: m.paths.map(scalePts),
    pads: m.pads.map(([x, y]) => ({ x: x * K, y: y * K })),
    hero: { x: m.hero[0] * K, y: m.hero[1] * K },
    props: m.props.map(([name, x, y, h]) => ({ name, x: x * K, y: y * K, h }))
  }))

  // Path lengths so towers can aim at whoever is closest to getting out.
  for (const m of MAPS) {
    m.pathLen = m.paths.map(p => {
      const cum = [0]
      for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y))
      return cum
    })
    m.padAnchors = m.pads.map(p => nearestRoadAnchor(m.paths, p.x, p.y))
  }

  const RULES = {
    whistleCd: 4.5, whistleRadius: 135, whistleStun: 1.15, whistleDmg: 4,
    laserCd: 1.6, laserRange: 340, laserDmg: 9, markTime: 4, markMult: 1.25,
    heroSpeed: 225, heroR: 14, blockMult: 0.35,
    waveGap: 4, sellBack: 0.65, enforceRange: 0.72
  }

  function nearestRoadAnchor(paths, px, py) {
    let best = { x: px, y: py, angle: 0, dist: Infinity }
    for (const path of paths) {
      for (let i = 0; i < path.length - 1; i++) {
        const a = path[i]
        const b = path[i + 1]
        const vx = b.x - a.x
        const vy = b.y - a.y
        const len2 = vx * vx + vy * vy || 1
        const t = Math.max(0.15, Math.min(0.85, ((px - a.x) * vx + (py - a.y) * vy) / len2))
        const cx = a.x + vx * t
        const cy = a.y + vy * t
        const dist = Math.hypot(px - cx, py - cy)
        if (dist < best.dist) best = { x: cx, y: cy, angle: Math.atan2(vy, vx), dist }
      }
    }
    return best
  }

  // opts.hard: tougher enemies, less starting cash. opts.endless: waves never stop, each one tougher.
  const HARD = { hp: 1.3, cash: 0.85 }
  function newGame(mapIdx, opts = {}) {
    const map = MAPS[mapIdx]
    const hard = !!opts.hard
    const endless = !!opts.endless
    const g = {
      mapIdx, map, hard, endless,
      hpMult: (map.hpMult || 1) * (hard ? HARD.hp : 1),
      pads: map.pads.map((p, i) => ({ x: p.x, y: p.y, anchor: map.padAnchors[i], tower: null })),
      enemies: [],
      events: [],
      hero: { x: map.hero.x, y: map.hero.y, vx: 0, vy: 0, facing: 1, r: RULES.heroR },
      cash: hard ? Math.round((map.cash * HARD.cash) / 5) * 5 : map.cash, lives: map.lives, maxLives: map.lives, points: 0,
      wave: 0, started: false, spawnQueue: [], spawnTimer: 0, waveGap: 0, betweenWaves: false,
      over: false, won: false, time: 0,
      whistleCd: 0, laserCd: 0, nextId: 1
    }
    return g
  }

  function startWaves(g) {
    if (g.started) return
    g.started = true
    queueWave(g, 0)
  }

  function queueWave(g, index) {
    g.spawnQueue = []
    for (const [type, count, gap, path = 0] of waveList(g, index)) {
      for (let i = 0; i < count; i++) g.spawnQueue.push({ type, gap, path })
    }
    g.spawnTimer = 0.7
    g.betweenWaves = false
    g.events.push({ t: 'wave', n: index + 1 })
  }

  // Endless: after the map's own waves, reuse them from wave 3 on, with more enemies, shorter gaps,
  // and +12% health for every extra wave.
  function waveList(g, index) {
    const list = g.map.waves
    if (index < list.length) return list[index]
    const extra = index - list.length + 1
    const base = list[2 + ((index - list.length) % (list.length - 2))]
    return base.map(([type, count, gap, path]) => [type, Math.ceil(count * (1 + extra * 0.15)), Math.max(0.28, gap * (1 - Math.min(0.4, extra * 0.04))), path])
  }
  const waveHp = (g, index) => (g.endless && index >= g.map.waves.length ? 1 + (index - g.map.waves.length + 1) * 0.12 : 1)
  const totalWaves = g => (g.endless ? Infinity : g.map.waves.length)

  // Skip the rest of the break between waves.
  function callWaveNow(g) {
    if (!g.betweenWaves || g.over || g.won) return
    g.waveGap = RULES.waveGap
  }

  function spawnEnemy(g, type, pathIdx, from) {
    const def = ENEMIES[type]
    const path = g.map.paths[pathIdx]
    g.enemies.push({
      id: g.nextId++, type, path: pathIdx,
      x: from ? from.x : path[0].x, y: from ? from.y : path[0].y, seg: from ? from.seg : 0,
      hp: def.hp * g.hpMult * waveHp(g, g.wave), maxHp: def.hp * g.hpMult * waveHp(g, g.wave), armor: def.armor, speed: def.speed, r: def.r,
      slowTimer: 0, slowFactor: 1, stunTimer: 0, markedTimer: 0, hitTimer: 0,
      facing: 1, rules: new Set(), age: Math.random() * 2, remain: 0
    })
  }

  function towerStats(tower) {
    const def = TOWERS[tower.defIdx]
    const t2 = tower.tier === 2
    return {
      ...def, tier: tower.tier,
      range: def.range + (t2 ? 24 : 0),
      rate: def.rate * (t2 ? 0.78 : 1),
      dmg: def.dmg + (t2 ? 6 : 0),
      slow: def.slow ? Math.max(0.38, def.slow - (t2 ? 0.1 : 0)) : 0,
      push: def.push ? def.push + (t2 ? 18 : 0) : 0,
      stun: def.stun ? def.stun + (t2 ? 0.3 : 0) : 0
    }
  }

  const towerSpent = t => TOWERS[t.defIdx].cost + (t.tier === 2 ? TOWERS[t.defIdx].upCost : 0)
  const sellRefund = t => Math.floor(towerSpent(t) * RULES.sellBack)

  // What tapping tower button idx on this pad would do.
  function slotAction(pad, idx) {
    if (!pad.tower) return { mode: 'build', cost: TOWERS[idx].cost }
    if (pad.tower.defIdx === idx) return pad.tower.tier === 1 ? { mode: 'upgrade', cost: TOWERS[idx].upCost } : { mode: 'max', cost: 0 }
    return { mode: 'swap', cost: Math.max(15, TOWERS[idx].cost - Math.floor(towerSpent(pad.tower) * 0.6)) }
  }

  function padAction(g, padIdx, idx) {
    const pad = g.pads[padIdx]
    if (!pad || g.over || g.won) return false
    const act = slotAction(pad, idx)
    if (act.mode === 'max' || g.cash < act.cost) return false
    g.cash -= act.cost
    if (act.mode === 'upgrade') pad.tower.tier = 2
    else pad.tower = { defIdx: idx, tier: 1, cd: 0, recoil: 0, aim: 0 }
    g.events.push({ t: act.mode, pad: padIdx, tower: idx })
    return true
  }

  function sell(g, padIdx) {
    const pad = g.pads[padIdx]
    if (!pad || !pad.tower || g.over || g.won) return false
    g.cash += sellRefund(pad.tower)
    pad.tower = null
    g.events.push({ t: 'sell', pad: padIdx })
    return true
  }

  function whistle(g) {
    if (g.whistleCd > 0 || g.over || g.won) return false
    g.whistleCd = RULES.whistleCd
    let n = 0
    for (const e of g.enemies) {
      if (Math.hypot(e.x - g.hero.x, e.y - g.hero.y) <= RULES.whistleRadius) {
        e.stunTimer = Math.max(e.stunTimer, RULES.whistleStun)
        e.hp -= RULES.whistleDmg
        e.hitTimer = 0.15
        n++
      }
    }
    g.events.push({ t: 'whistle', n })
    return true
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1
    const vy = y2 - y1
    const len2 = vx * vx + vy * vy || 1
    const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / len2))
    return Math.hypot(px - (x1 + vx * t), py - (y1 + vy * t))
  }

  // Auto-aim for touch and gamepad: the enemy in range closest to getting out.
  function laserAutoTarget(g) {
    let best = null
    for (const e of g.enemies) {
      if (Math.hypot(e.x - g.hero.x, e.y - g.hero.y) > RULES.laserRange) continue
      if (!best || e.remain < best.remain) best = e
    }
    return best
  }

  function laser(g, tx, ty) {
    if (g.laserCd > 0 || g.over || g.won) return false
    if (tx == null) {
      const t = laserAutoTarget(g)
      if (!t) return false
      tx = t.x
      ty = t.y
    }
    const h = g.hero
    const sx = h.x
    const sy = h.y - 6
    const ang = Math.atan2(ty - sy, tx - sx)
    if (Math.cos(ang) < -0.1) h.facing = -1
    else if (Math.cos(ang) > 0.1) h.facing = 1
    let endX = sx + Math.cos(ang) * RULES.laserRange
    let endY = sy + Math.sin(ang) * RULES.laserRange
    let hit = null
    let bestDist = Infinity
    for (const e of g.enemies) {
      const proj = (e.x - sx) * Math.cos(ang) + (e.y - sy) * Math.sin(ang)
      if (proj < 0 || proj > RULES.laserRange) continue
      if (distToSegment(e.x, e.y, sx, sy, endX, endY) <= e.r + 9 && proj < bestDist) {
        bestDist = proj
        hit = e
      }
    }
    if (hit) {
      endX = hit.x
      endY = hit.y
      hit.hp -= RULES.laserDmg
      hit.markedTimer = RULES.markTime
      hit.hitTimer = 0.15
    }
    g.laserCd = RULES.laserCd
    g.events.push({ t: 'laser', x1: sx, y1: sy, x2: endX, y2: endY, hit: !!hit })
    return true
  }

  function heroEnforces(g, pad) {
    return Math.hypot(g.hero.x - pad.x, g.hero.y - pad.y) <= towerStats(pad.tower).range * RULES.enforceRange
  }

  function remaining(g, e) {
    const path = g.map.paths[e.path]
    const cum = g.map.pathLen[e.path]
    const next = path[e.seg + 1]
    if (!next) return 0
    return cum[cum.length - 1] - cum[e.seg + 1] + Math.hypot(next.x - e.x, next.y - e.y)
  }

  function update(g, dt) {
    g.time += dt
    if (g.over || g.won) return
    g.whistleCd = Math.max(0, g.whistleCd - dt)
    g.laserCd = Math.max(0, g.laserCd - dt)

    // Hero (vx, vy is a direction, set by the input layer).
    const h = g.hero
    let dx = h.vx
    let dy = h.vy
    const len = Math.hypot(dx, dy)
    if (len > 1) { dx /= len; dy /= len }
    if (dx < -0.1) h.facing = -1
    else if (dx > 0.1) h.facing = 1
    h.x = Math.max(16, Math.min(W - 16, h.x + dx * RULES.heroSpeed * dt))
    h.y = Math.max(30, Math.min(H - 10, h.y + dy * RULES.heroSpeed * dt))
    h.moving = len > 0.15

    if (!g.started) return

    if (g.spawnQueue.length > 0) {
      g.spawnTimer -= dt
      if (g.spawnTimer <= 0) {
        const next = g.spawnQueue.shift()
        spawnEnemy(g, next.type, next.path)
        g.spawnTimer = next.gap
      }
    } else if (g.enemies.length === 0) {
      if (g.wave + 1 >= totalWaves(g)) {
        g.won = true
        g.points += g.lives * 50
        g.events.push({ t: 'won' })
        return
      }
      if (!g.betweenWaves) {
        g.betweenWaves = true
        g.waveGap = 0
        g.events.push({ t: 'waveClear', n: g.wave + 1 })
      }
      g.waveGap += dt
      if (g.waveGap >= RULES.waveGap) {
        g.waveGap = 0
        g.wave += 1
        queueWave(g, g.wave)
      }
    }

    for (const e of g.enemies) e.remain = remaining(g, e)

    for (let pi = 0; pi < g.pads.length; pi++) {
      const pad = g.pads[pi]
      if (!pad.tower) continue
      const tw = pad.tower
      tw.recoil = Math.max(0, tw.recoil - dt * 5)
      const stats = towerStats(tw)
      tw.cd -= dt * (heroEnforces(g, pad) ? 2 : 1)
      if (tw.cd > 0) continue
      let target = null
      for (const e of g.enemies) {
        if (e.hp <= 0) continue
        if (Math.hypot(e.x - pad.x, e.y - pad.y) <= stats.range && (!target || e.remain < target.remain)) target = e
      }
      if (!target) continue
      tw.cd = stats.rate
      tw.recoil = 1
      tw.aim = target.x < pad.x ? -1 : 1
      if (stats.ruleTag) target.rules.add(stats.ruleTag)
      const shred = stats.id === 'citation' ? target.rules.size * (stats.tier === 2 ? 4 : 3) : 0
      const baseHit = Math.max(2, stats.dmg - Math.max(0, target.armor - shred))
      target.hp -= baseHit * (target.markedTimer > 0 ? RULES.markMult : 1)
      target.hitTimer = 0.12
      if (stats.slow) {
        target.slowTimer = stats.tier === 2 ? 1.8 : 1.4
        target.slowFactor = Math.min(target.slowFactor, stats.slow)
      }
      if (stats.push && ENEMIES[target.type].inflatable) {
        const ang = Math.atan2(target.y - pad.y, target.x - pad.x)
        target.x += Math.cos(ang) * stats.push
        target.y += Math.sin(ang) * stats.push
      }
      if (stats.stun) target.stunTimer = Math.max(target.stunTimer, stats.stun)
      g.events.push({ t: 'shot', kind: stats.id, pad: pi, x1: pad.x, y1: pad.y - 20, x2: target.x, y2: target.y, tier: stats.tier })
    }

    for (let i = g.enemies.length - 1; i >= 0; i--) {
      const e = g.enemies[i]
      const def = ENEMIES[e.type]
      if (e.hp <= 0) {
        g.cash += def.cash
        g.points += def.pts
        g.events.push({ t: 'defeat', type: e.type, x: e.x, y: e.y, facing: e.facing, cash: def.cash })
        if (def.split) {
          spawnEnemy(g, 'trimming', e.path, { x: e.x - 10, y: e.y - 6, seg: e.seg })
          spawnEnemy(g, 'trimming', e.path, { x: e.x + 10, y: e.y + 6, seg: e.seg })
        }
        g.enemies.splice(i, 1)
        continue
      }
      e.age += dt
      e.hitTimer = Math.max(0, e.hitTimer - dt)
      if (e.slowTimer > 0) e.slowTimer -= dt
      else e.slowFactor = 1
      if (e.markedTimer > 0) e.markedTimer -= dt
      if (e.stunTimer > 0) { e.stunTimer -= dt; continue }

      const block = Math.hypot(e.x - h.x, e.y - h.y) <= e.r + h.r + 12 ? RULES.blockMult : 1
      const path = g.map.paths[e.path]
      const nextPt = path[e.seg + 1]
      if (!nextPt) {
        g.lives -= def.leak
        g.events.push({ t: 'leak', type: e.type, n: def.leak })
        g.enemies.splice(i, 1)
        if (g.lives <= 0) {
          g.lives = 0
          g.over = true
          g.events.push({ t: 'lost' })
          return
        }
        continue
      }
      const vx = nextPt.x - e.x
      const vy = nextPt.y - e.y
      if (vx < -2) e.facing = -1
      else if (vx > 2) e.facing = 1
      const dist = Math.hypot(vx, vy)
      const step = e.speed * e.slowFactor * block * dt
      if (dist <= step) { e.x = nextPt.x; e.y = nextPt.y; e.seg += 1 } else { e.x += (vx / dist) * step; e.y += (vy / dist) * step }
    }
  }

  function stars(g) {
    if (!g.won) return 0
    return g.lives >= g.maxLives * 0.8 ? 3 : g.lives >= g.maxLives * 0.4 ? 2 : 1
  }

  globalThis.HOA = {
    W, H, TOWERS, ENEMIES, MAPS, RULES,
    HARD, totalWaves, newGame, startWaves, callWaveNow, update, padAction, sell, slotAction, sellRefund, towerStats, whistle, laser, laserAutoTarget, heroEnforces, stars
  }
})()
