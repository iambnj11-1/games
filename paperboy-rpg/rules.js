// Paperboy RPG: Cul-de-Sac Hustle. The rules and the simulation, with no drawing or DOM,
// so the same code runs in the browser (game.js) and in Node for the balance bots.
//
// World units: x runs 0..W across the street, y is distance along the route (forward = bigger).
// The bike sits at y = s.dist. Everything else has a fixed world y unless it moves itself.
//
// Tuning lives in DAYS, UPGRADES, TUNE and stats() below.
;(function (root) {
  const W = 760
  const ROAD_L = 250
  const ROAD_R = 510
  const WALK = 52
  const WALK_L = ROAD_L - WALK // 198
  const WALK_R = ROAD_R + WALK // 562
  const MID = (ROAD_L + ROAD_R) / 2
  const BIKE_MIN = WALK_L - 28
  const BIKE_MAX = WALK_R + 28

  // One week on the route. length = route distance, houses = subscribers, baseScroll = speed,
  // hazardRate = seconds between hazards (lower = busier), bonus = full-route bonus.
  const DAYS = [
    { name: 'Monday', short: 'Mon', street: 'Maple Court', length: 8800, houses: 14, baseScroll: 175, hazardRate: 1.9, bonus: 50 },
    { name: 'Tuesday', short: 'Tue', street: 'Birch Lane', length: 10400, houses: 17, baseScroll: 195, hazardRate: 1.55, bonus: 65 },
    { name: 'Wednesday', short: 'Wed', street: 'Cedar Loop', length: 12000, houses: 20, baseScroll: 215, hazardRate: 1.3, bonus: 80 },
    { name: 'Thursday', short: 'Thu', street: 'Oak Hollow', length: 13600, houses: 23, baseScroll: 235, hazardRate: 1.1, bonus: 100 },
    { name: 'Friday', short: 'Fri', street: 'Willow Bend', length: 15600, houses: 26, baseScroll: 255, hazardRate: 0.95, bonus: 130 }
  ]

  const UPGRADES = [
    { key: 'arm', title: 'Noodle Arm Gym', desc: 'Throw farther and faster. Hit porches from the road.', icon: 'noodle-arm', baseCost: 40, stepCost: 35, max: 5 },
    { key: 'legs', title: 'Calves of Steel', desc: 'Pedal faster and finish routes sooner.', icon: 'calves-of-steel-runner', baseCost: 40, stepCost: 35, max: 5 },
    { key: 'tires', title: 'BMX Grippy Tires', desc: 'Sharper steering and quicker speed changes.', icon: 'bmx-tire', baseCost: 30, stepCost: 25, max: 5 },
    { key: 'frame', title: 'Reinforced Frame', desc: '+1 max HP. Take one more bump per day.', icon: 'reinforced-frame', baseCost: 50, stepCost: 45, max: 4 },
    { key: 'bag', title: 'XL Canvas Bag', desc: '+6 papers per route, bigger bundle refills.', icon: 'xl-canvas-bag-02', baseCost: 30, stepCost: 25, max: 4 }
  ]

  const TUNE = {
    startCash: 15,
    ahead: 480, // how far ahead hazards appear (game.js raises it to the screen's view)
    behind: 280, // things this far behind the bike are removed
    tipMailbox: 18,
    tipPorch: 12,
    tipVip: 10,
    streakStep: 1,
    streakMax: 8,
    speedTip: 4,
    windowFine: 10,
    carFine: 3,
    dogFine: 3,
    sprinklerBonus: 3,
    doghouseBonus: 3,
    rampCash: 4
  }

  function stats(lv, dayIdx) {
    return {
      throwRange: 145 + lv.arm * 46,
      throwSpeed: 330 + lv.arm * 65,
      throwCd: Math.max(0.55, 0.95 - lv.arm * 0.07),
      cruise: 1 + lv.legs * 0.12,
      steer: 195 + lv.tires * 34,
      maxHp: 4 + lv.frame,
      maxPapers: DAYS[Math.min(dayIdx, DAYS.length - 1)].houses + 4 + lv.bag * 6
    }
  }

  function upgradeCost(run, key) {
    const u = UPGRADES.find(x => x.key === key)
    return u.baseCost + run.lv[key] * u.stepCost
  }
  function canBuy(run, key) {
    const u = UPGRADES.find(x => x.key === key)
    return run.lv[key] < u.max && run.cash >= upgradeCost(run, key)
  }
  function buy(run, key) {
    if (!canBuy(run, key)) return false
    run.cash -= upgradeCost(run, key)
    run.lv[key] += 1
    return true
  }

  function newRun() {
    return { v: 1, day: 0, cash: TUNE.startCash, earned: TUNE.startCash, lv: { arm: 0, legs: 0, tires: 0, frame: 0, bag: 0 }, results: [], done: false }
  }

  // Small seeded random so bots can replay a route exactly.
  function makeRng(seed) {
    let a = seed >>> 0 || 1
    return () => {
      a = (a + 0x6d2b79f5) >>> 0
      let t = a
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

  // Lot layout for one side. Left side numbers; the right side mirrors them with W - x.
  const LOT = {
    houseX0: 8, houseX1: 116, houseHalf: 56, // house body (window zone)
    porchX0: 116, porchX1: 178, porchHalf: 24, // porch / front step target
    mailX: WALK_L + 6, mailHalfW: 13, mailHalfH: 14, // mailbox at the curb
    carX: 150, carHalfW: 27, carHalfH: 18, carOffset: 50 // parked car on the driveway
  }
  const sx = (side, x) => (side === 'L' ? x : W - x)
  function houseRect(h) {
    const a = sx(h.side, LOT.houseX0), b = sx(h.side, LOT.houseX1)
    return { x0: Math.min(a, b), x1: Math.max(a, b), y0: h.y - LOT.houseHalf, y1: h.y + LOT.houseHalf }
  }
  function porchRect(h) {
    const a = sx(h.side, LOT.porchX0), b = sx(h.side, LOT.porchX1)
    return { x0: Math.min(a, b), x1: Math.max(a, b), y0: h.y - LOT.porchHalf, y1: h.y + LOT.porchHalf }
  }
  function mailbox(h) {
    const x = sx(h.side, LOT.mailX)
    return { x, y: h.y, x0: x - LOT.mailHalfW, x1: x + LOT.mailHalfW, y0: h.y - LOT.mailHalfH, y1: h.y + LOT.mailHalfH }
  }
  function parkedCar(h) {
    if (!h.car) return null
    return { x: sx(h.side, LOT.carX) + h.car.kx, y: h.y + h.car.offset + h.car.ky }
  }
  const inRect = (x, y, r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1

  function startDay(run, seed) {
    const dayIdx = run.day
    const d = DAYS[dayIdx]
    const cs = stats(run.lv, dayIdx)
    const rnd = makeRng(seed == null ? (Math.random() * 1e9) | 0 : seed)
    const s = {
      run, dayIdx, d, cs, rnd,
      ahead: TUNE.ahead,
      t: 0, dist: 0, done: false, wrecked: false,
      cash: run.cash, earnedToday: 0, hp: cs.maxHp, papers: cs.maxPapers,
      delivered: 0, mailboxHits: 0, porchHits: 0, windows: 0, hits: 0, streak: 0, bestStreak: 0, thrown: 0,
      hazardTimer: 1.1, finishPopped: false, finishTimer: 0,
      bike: { x: MID, vx: 0, pedal: 1, aim: 0, throwCd: 0, invuln: 0, wobble: 0, stall: 0, z: 0, vz: 0, jumpCd: 0, land: 0, wheelie: 0, boost: 0, lean: 0, throwAnim: 0, throwDir: 1 },
      houses: [], scenery: [], bundles: [], trashcans: [], ramps: [], hazards: [], paperList: [], events: [], speed: 0, misses: 0
    }
    const spacing = (d.length - 600) / d.houses
    let run3 = 0
    let prev = null
    for (let i = 0; i < d.houses; i++) {
      let side = rnd() < 0.5 ? 'L' : 'R'
      if (side === prev) {
        run3 += 1
        if (run3 >= 3) { side = side === 'L' ? 'R' : 'L'; run3 = 1 }
      } else run3 = 1
      prev = side
      const y = 480 + i * spacing
      const vip = i > 0 && (i + dayIdx) % 4 === 0
      const hasCar = i % 2 === 1 || i % 3 === 0
      const carOffset = (i % 2 === 0 ? -1 : 1) * LOT.carOffset
      s.houses.push({
        i, side, y, vip, delivered: false, broken: false, art: (i * 7 + dayIdx * 3) % 9, mailArt: (i + dayIdx) % 5,
        car: hasCar ? { offset: carOffset, art: (i * 3 + dayIdx) % 4, kx: 0, ky: 0, vx: 0, vy: 0, shake: 0, bumped: false, hopped: false } : null
      })
      if (i > 0 && i % 2 === 1) {
        const cSide = rnd() < 0.65 ? side : side === 'L' ? 'R' : 'L'
        s.trashcans.push({ x: cSide === 'L' ? WALK_L + 10 + rnd() * 24 : WALK_R - 10 - rnd() * 24, y: y + spacing * 0.35, spilled: false, age: 0, vx: 0, vy: 0, rot: 0 })
      }
      if (i % 3 === 1) {
        s.scenery.push({ kind: 'doghouse', side, x: sx(side, 150 - (i % 2) * 14), y: y + spacing * 0.38, rattled: false, shake: 0 })
      }
      if (i % 2 === 1) {
        const lane = i % 3
        const rx = lane === 0 ? MID : lane === 1 ? ROAD_L + 24 : ROAD_R - 24
        s.ramps.push({ x: rx, y: y + spacing * 0.65, w: 44, h: 26, cd: 0 })
      }
      const tSide = rnd() < 0.5 ? 'L' : 'R'
      s.scenery.push({ kind: rnd() < 0.6 ? 'tree' : 'bush', side: tSide, x: sx(tSide, 40 + ((i * 37) % 70)), y: y + spacing * 0.55, scale: 0.85 + ((i * 19) % 35) / 100, art: i % 5 })
    }
    for (let c = 0; c < 8; c++) {
      const side = c % 2 === 0 ? 'L' : 'R'
      s.scenery.push({ kind: 'crowd', side, x: sx(side, 150 - (c % 3) * 22), y: d.length - 120 + (c - 3.5) * 34, shirt: c % 6, phase: c * 0.85 })
    }
    const fr = d.houses >= 23 ? [0.28, 0.56, 0.82] : d.houses >= 17 ? [0.34, 0.68] : [0.5]
    fr.forEach((f, b) => {
      const pick = (dayIdx + b) % 3
      s.bundles.push({ x: pick === 0 ? MID : pick === 1 ? WALK_L + 26 : WALK_R - 26, y: Math.round(d.length * f), got: false })
    })
    return s
  }

  const ev = (s, type, o) => s.events.push(Object.assign({ type }, o))
  const say = (s, x, y, text, color) => ev(s, 'float', { x, y, text, color })
  const clampX = x => Math.max(BIKE_MIN, Math.min(BIKE_MAX, x))

  function hurt(s, reason, crash) {
    const b = s.bike
    if (b.invuln > 0) return
    s.hp -= 1
    s.hits += 1
    s.streak = 0
    b.invuln = 1.45
    b.wobble = 0.65
    if (crash) { b.vx = 0; b.pedal = 0; b.stall = 0.65 }
    ev(s, 'sfx', { name: 'crash' })
    ev(s, 'burst', { x: b.x, y: s.dist, color: '#f87171', n: 14 })
    say(s, b.x, s.dist, reason, '#f87171')
    if (s.hp <= 0) { s.hp = 0; s.wrecked = true }
  }

  function addCash(s, n) {
    s.cash += n
    if (n > 0) s.earnedToday += n
  }
  function fine(s, n) {
    const f = Math.min(s.cash, n)
    s.cash -= f
    return f
  }

  function throwPaper(s, dir) {
    const b = s.bike
    if (s.done || s.wrecked || b.throwCd > 0) return false
    if (s.papers <= 0) {
      if (!s.outWarned || s.t - s.outWarned > 1.2) { s.outWarned = s.t; say(s, b.x, s.dist, 'Out of papers! Grab a bundle', '#f87171') }
      return false
    }
    s.papers -= 1
    s.thrown += 1
    b.throwCd = s.cs.throwCd
    b.throwAnim = 0.28
    b.throwDir = dir
    ev(s, 'sfx', { name: 'throw' })
    const side = s.cs.throwSpeed * 0.92 + b.vx * 0.25 * dir
    const vx = dir * Math.max(210, side)
    // forward speed in world units: the paper carries some of the bike's speed plus the aim
    const fwd = 0.65 * s.speed + 95 + (b.pedal - 1) * 115 - b.aim * 190
    s.paperList.push({ x: b.x + dir * 10, y: s.dist + 6, vx, vy: fwd, traveled: 0, max: s.cs.throwRange * (1 + Math.abs(b.aim) * 0.28), spin: 0, dead: false })
    return true
  }

  function hop(s) {
    const b = s.bike
    if (s.done || s.wrecked || b.z > 0 || b.jumpCd > 0) return false
    b.vz = 265
    b.jumpCd = 0.25
    ev(s, 'sfx', { name: 'jump' })
    ev(s, 'burst', { x: b.x, y: s.dist - 12, color: '#fde047', n: 6 })
    return true
  }

  function spawnHazard(s) {
    const r = s.rnd
    const inWindow = Math.sin(s.dist * 0.0045) > 0.65
    if (inWindow && r() < 0.45) return
    const y = s.dist + s.ahead
    const roll = r()
    const side = r() < 0.5 ? 'L' : 'R'
    let hz
    if (roll < 0.32) hz = { kind: 'sprinkler', x: side === 'L' ? WALK_L + 24 : WALK_R - 24, y, r: 34, side, off: 0, spin: r() * 6.28, art: (r() * 3) | 0 }
    else if (roll < 0.64) hz = { kind: 'dog', x: side === 'L' ? WALK_L + 18 : WALK_R - 18, y, vx: 0, vy: 0, r: 16, side, triggered: false, chasing: false, chase: 0, distracted: 0, stunned: false, spin: 0, art: (r() * 3) | 0 }
    else if (roll < 0.83) hz = { kind: 'hoa', x: ROAD_L + 45 + r() * (ROAD_R - ROAD_L - 90), y, r: 19, art: (r() * 4) | 0 }
    else hz = { kind: 'suv', x: side === 'L' ? WALK_L - 40 : WALK_R + 40, y: y + 10, targetX: side === 'L' ? ROAD_L + 48 : ROAD_R - 48, r: 25, side, stopped: false, art: (r() * 4) | 0, kx: 0, ky: 0, shake: 0 }
    hz.jumped = false
    for (const e of s.hazards) if (Math.abs(e.y - hz.y) < 120) return
    s.hazards.push(hz)
  }

  function deliver(s, h, x, y, isMailbox) {
    if (h.delivered) { say(s, x, y, 'Already delivered', '#cbd5e1'); return }
    h.delivered = true
    s.delivered += 1
    if (isMailbox) s.mailboxHits += 1
    else s.porchHits += 1
    s.streak += 1
    s.bestStreak = Math.max(s.bestStreak, s.streak)
    const tip = (isMailbox ? TUNE.tipMailbox : TUNE.tipPorch) + (h.vip ? TUNE.tipVip : 0) + Math.min(TUNE.streakMax, s.streak * TUNE.streakStep) + (s.bike.pedal > 1.25 ? TUNE.speedTip : 0)
    addCash(s, tip)
    let extra = ''
    if (h.vip && s.papers < s.cs.maxPapers) { s.papers += 1; extra = ' +1 paper' }
    ev(s, 'sfx', { name: isMailbox ? 'mailbox' : 'porch' })
    const color = h.vip ? '#fbbf24' : isMailbox ? '#38bdf8' : '#fde047'
    ev(s, 'burst', { x, y, color, n: h.vip ? 16 : 12 })
    say(s, x, y, h.vip ? `+$${tip} VIP!${extra}` : isMailbox ? `+$${tip} Mailbox!` : `+$${tip} Porch`, color)
  }

  // input: { steer: -1..1, targetX: number|null (touch/mouse), pedal: -1..1, throwL, throwR, hop } (throw/hop = pressed this frame)
  function step(s, input, dt) {
    if (s.done || s.wrecked) return
    s.t += dt
    const b = s.bike
    const cs = s.cs
    const d = s.d
    const lv = s.run.lv
    for (const k of ['throwCd', 'invuln', 'wobble', 'jumpCd', 'stall', 'wheelie', 'boost', 'throwAnim']) b[k] = Math.max(0, b[k] - dt)
    b.land = Math.max(0, b.land - dt * 5)
    if (b.z > 0 || b.vz > 0) {
      b.z += b.vz * dt
      b.vz -= 760 * dt
      if (b.z <= 0) { b.z = 0; b.vz = 0; b.land = 1; ev(s, 'burst', { x: b.x, y: s.dist - 12, color: '#cbd5e1', n: 7 }) }
    }

    const pedalIn = Math.max(-1, Math.min(1, input.pedal || 0))
    b.aim += (-pedalIn * 0.7 - b.aim) * Math.min(1, 12 * dt)
    if (b.stall > 0) {
      b.pedal = 0
      b.vx = 0
    } else {
      const target = 1 + pedalIn * 0.45
      b.pedal += (target - b.pedal) * Math.min(1, (5.2 + lv.tires * 1.1) * dt)
      const grip = 9.5 + lv.tires * 1.3
      let want = null
      if (input.steer) want = Math.max(-1, Math.min(1, input.steer)) * cs.steer
      else if (input.targetX != null) {
        const dx = clampX(input.targetX) - b.x
        const cap = cs.steer * 1.45
        want = Math.max(-cap, Math.min(cap, dx * 7.5))
      }
      if (want != null) b.vx += (want - b.vx) * Math.min(1, grip * dt)
      else b.vx *= Math.pow(0.05, dt)
      b.x = clampX(b.x + b.vx * dt)
    }
    b.lean += (b.vx / 400 - b.lean) * Math.min(1, 10 * dt)
    if (input.hop) hop(s)
    if (input.throwL) throwPaper(s, -1)
    if (input.throwR) throwPaper(s, 1)

    const onGrass = b.z <= 2 && (b.x < WALK_L - 6 || b.x > WALK_R + 6)
    const speed = d.baseScroll * cs.cruise * b.pedal * (onGrass ? 0.68 : 1) * (b.boost > 0 ? 1.38 : 1)
    s.speed = speed
    s.onGrass = onGrass
    s.dist += speed * dt
    const near = y => y > s.dist - 120 && y < s.dist + 120

    // mailboxes are solid
    for (const h of s.houses) {
      if (!near(h.y)) continue
      const m = mailbox(h)
      if (b.z <= 12 && Math.hypot(m.x - b.x, m.y - s.dist) <= 18) {
        const dir = b.x <= m.x ? -1 : 1
        b.x = clampX(m.x + dir * 22)
        b.vx = dir * 95
        hurt(s, 'Clipped a mailbox!', false)
        break
      }
    }
    // parked cars: steer around or hop over
    for (const h of s.houses) {
      const c = h.car
      if (!c) continue
      c.shake = Math.max(0, c.shake - dt * 3.5)
      c.kx += c.vx * dt; c.ky += c.vy * dt
      c.vx *= Math.pow(0.04, dt); c.vy *= Math.pow(0.04, dt)
      const p = parkedCar(h)
      if (!near(p.y)) continue
      if (Math.abs(b.x - p.x) <= 26 + 10 && Math.abs(s.dist - p.y) <= 18) {
        if (b.z > 15 && !c.hopped) {
          c.hopped = true
          ev(s, 'sfx', { name: 'hop' })
          say(s, b.x, s.dist, 'Car hop!', '#fde047')
        } else if (b.z <= 15 && !c.bumped) {
          c.bumped = true
          c.shake = 1
          const dir = b.x <= p.x ? -1 : 1
          c.vx = -dir * 70
          b.vx = dir * 175
          b.vz = 120
          b.wobble = 0.75
          hurt(s, 'Bumped a parked car!', true)
        }
      }
    }
    // trash cans spill when you ride into them
    for (const tc of s.trashcans) {
      if (tc.spilled) {
        tc.age += dt
        tc.x += tc.vx * dt
        tc.y += tc.vy * dt
        tc.vx *= Math.pow(0.08, dt)
        tc.vy *= Math.pow(0.08, dt)
        continue
      }
      if (!near(tc.y)) continue
      if (b.z <= 12 && Math.hypot(tc.x - b.x, tc.y - s.dist) <= 22) {
        tc.spilled = true
        const dir = b.x <= tc.x ? 1 : -1
        tc.vx = dir * 130; tc.vy = -45; tc.rot = dir * 1.25
        b.vx = -dir * 70
        b.wobble = Math.max(b.wobble, 0.35)
        s.streak = 0
        ev(s, 'sfx', { name: 'bonk' })
        ev(s, 'burst', { x: tc.x, y: tc.y, color: '#94a3b8', n: 14 })
        say(s, tc.x, tc.y, 'Trash can down! Streak lost', '#f87171')
      }
    }
    // doghouses: bumping one wakes nearby dogs
    for (const sc of s.scenery) {
      if (sc.kind !== 'doghouse') continue
      sc.shake = Math.max(0, sc.shake - dt * 3.2)
      if (!near(sc.y) || sc.rattled) continue
      if (b.z <= 14 && Math.hypot(sc.x - b.x, sc.y - s.dist) <= 24) {
        sc.rattled = true
        sc.shake = 1
        const dir = b.x <= sc.x ? -1 : 1
        b.x = clampX(sc.x + dir * 24)
        b.vx = dir * 95
        b.wobble = Math.max(b.wobble, 0.38)
        ev(s, 'sfx', { name: 'bark' })
        say(s, sc.x, sc.y, 'Woof! Doghouse rattled', '#fbbf24')
        for (const hz of s.hazards) {
          if (hz.kind === 'dog' && !hz.stunned && Math.hypot(hz.x - sc.x, hz.y - sc.y) < 220) { hz.triggered = true; hz.chasing = true; hz.chase = Math.max(hz.chase, 4) }
        }
      }
    }
    // dirt ramps: big air and a speed boost
    for (const rm of s.ramps) {
      rm.cd = Math.max(0, rm.cd - dt)
      if (!near(rm.y)) continue
      if (Math.abs(b.x - rm.x) <= rm.w * 0.52 && Math.abs(s.dist - rm.y) <= rm.h * 0.65 && rm.cd <= 0 && b.z <= 8) {
        rm.cd = 0.65
        b.vz = Math.max(b.vz, 375)
        b.wheelie = 0.95
        b.boost = 1.65
        addCash(s, TUNE.rampCash)
        ev(s, 'sfx', { name: 'jump' })
        ev(s, 'burst', { x: rm.x, y: rm.y, color: '#fbbf24', n: 14 })
        say(s, b.x, s.dist, `Big air! +$${TUNE.rampCash}`, '#fbbf24')
      }
    }
    // paper bundles refill the bag
    for (const bd of s.bundles) {
      if (bd.got || !near(bd.y)) continue
      if (Math.hypot(bd.x - b.x, bd.y - s.dist) <= 28) grabBundle(s, bd, false)
    }

    // hazards
    s.hazardTimer -= dt * Math.max(0.25, b.pedal)
    if (s.hazardTimer <= 0 && s.dist < d.length - 350) {
      spawnHazard(s)
      s.hazardTimer = d.hazardRate * (0.8 + s.rnd() * 0.5)
    }
    for (let i = s.hazards.length - 1; i >= 0; i--) {
      const hz = s.hazards[i]
      if (hz.kind === 'dog') updateDog(s, hz, dt)
      else if (hz.kind === 'sprinkler') {
        hz.spin += 6.5 * dt
        if (hz.off > 0 && hz.off < 50) hz.off = Math.max(0, hz.off - dt)
      } else if (hz.kind === 'suv') {
        if (hz.stopped) {
          hz.kx *= Math.pow(0.04, dt)
          hz.x += hz.kx * dt
          hz.shake = Math.max(0, hz.shake - dt * 3.5)
        } else {
          const ahead = hz.y - s.dist
          if (ahead > 65 && ahead < 355) hz.x += (hz.targetX - hz.x) * Math.min(1, 2.2 * dt)
        }
      }
      const active = !(hz.kind === 'sprinkler' && hz.off > 0) && !(hz.kind === 'dog' && (hz.stunned || hz.distracted > 0)) && !(hz.kind === 'suv' && hz.stopped)
      const clearsSuv = hz.kind === 'suv' && b.z > 16
      const clears = clearsSuv || (b.z > 14 && hz.kind !== 'suv')
      const hitDist = hz.kind === 'sprinkler' ? hz.r + 6 : hz.r + 11
      const dd = Math.hypot(hz.x - b.x, hz.y - s.dist)
      if (active) {
        if (clears && !hz.jumped && dd <= hitDist + 6) {
          hz.jumped = true
          ev(s, 'sfx', { name: 'hop' })
          say(s, b.x, s.dist, clearsSuv ? 'Clean car hop!' : 'Clean hop!', clearsSuv ? '#fde047' : '#38bdf8')
        } else if (!clears && dd <= hitDist) {
          if (hz.kind === 'sprinkler') {
            hz.off = 2.4
            b.vx = (b.x <= hz.x ? -1 : 1) * 145
            b.wobble = Math.max(b.wobble, 0.45)
            ev(s, 'burst', { x: hz.x, y: hz.y, color: '#38bdf8', n: 14 })
            hurt(s, 'Slipped and soaked!', false)
          } else if (hz.kind === 'dog') hurt(s, 'The dog got you!', false)
          else if (hz.kind === 'hoa') hurt(s, 'HOA speed trap!', false)
          else {
            hz.stopped = true
            hz.shake = 1
            const dir = b.x <= hz.x ? -1 : 1
            hz.kx = -dir * 95
            b.vx = dir * 195
            b.vz = 135
            b.wobble = 0.85
            hurt(s, 'Bounced off an SUV!', true)
          }
        }
      }
      if (hz.y < s.dist - TUNE.behind || hz.x < -80 || hz.x > W + 80) s.hazards.splice(i, 1)
    }

    // flying papers
    for (let i = s.paperList.length - 1; i >= 0; i--) {
      const p = s.paperList[i]
      const dx = p.vx * dt
      const dy = p.vy * dt
      p.x += dx
      p.y += dy
      p.traveled += Math.hypot(dx, (p.vy - 0.65 * speed) * dt)
      p.spin += 14 * dt
      paperHits(s, p)
      if (p.dead || p.traveled >= p.max) {
        if (!p.dead && p.traveled > 75) { s.misses = (s.misses || 0) + 1; ev(s, 'land', { x: p.x, y: p.y }) }
        s.paperList.splice(i, 1)
      }
    }

    if (s.dist >= d.length - 70 && !s.finishPopped) {
      s.finishPopped = true
      s.finishTimer = 0.65
      ev(s, 'sfx', { name: 'finish' })
      say(s, b.x, s.dist, `${d.name} done!`, '#fde047')
    }
    if (s.finishTimer > 0) s.finishTimer = Math.max(0, s.finishTimer - dt)
    if (s.dist >= d.length && s.finishTimer <= 0) s.done = true
  }

  function grabBundle(s, bd, sniped) {
    bd.got = true
    const before = s.papers
    s.papers = Math.min(s.cs.maxPapers, s.papers + 5 + s.run.lv.bag + (sniped ? 1 : 0))
    const added = s.papers - before
    ev(s, 'sfx', { name: 'pickup' })
    ev(s, 'burst', { x: bd.x, y: bd.y, color: '#fde047', n: 12 })
    if (added > 0) say(s, bd.x, bd.y, `+${added} papers`, '#fde047')
    else { addCash(s, 5); say(s, bd.x, bd.y, 'Bag full! +$5', '#fde047') }
  }

  function updateDog(s, hz, dt) {
    const b = s.bike
    if (hz.stunned) {
      hz.x += hz.vx * dt
      hz.y += hz.vy * dt
      hz.spin += 14 * dt
      return
    }
    if (hz.distracted > 0) {
      hz.distracted = Math.max(0, hz.distracted - dt)
      hz.vx *= Math.pow(0.08, dt)
      hz.vy *= Math.pow(0.08, dt)
      hz.x += hz.vx * dt
      hz.y += hz.vy * dt
      return
    }
    // a paper landing close by gets fetched instead of you
    let fetch = null
    for (const p of s.paperList) if (!p.dead && Math.hypot(p.x - hz.x, p.y - hz.y) < 95) { fetch = p; break }
    if (fetch) {
      const dx = fetch.x - hz.x
      const dy = fetch.y - hz.y
      const dist = Math.hypot(dx, dy) || 1
      hz.vx = (dx / dist) * 215
      hz.vy = (dy / dist) * 215
      hz.x += hz.vx * dt
      hz.y += hz.vy * dt
      if (dist < 22) {
        fetch.dead = true
        hz.distracted = 2.1
        hz.chasing = false
        ev(s, 'sfx', { name: 'bark' })
        say(s, hz.x, hz.y, 'Dog distracted!', '#fde047')
      }
      return
    }
    const toBike = Math.hypot(b.x - hz.x, s.dist - hz.y)
    if (!hz.triggered && toBike < 240) {
      hz.triggered = true
      hz.chasing = true
      hz.chase = 4.2
      ev(s, 'sfx', { name: 'bark' })
    }
    if (hz.chasing && hz.chase > 0) {
      hz.chase -= dt
      const dx = b.x - hz.x
      const dy = s.dist - 8 - hz.y
      const dist = Math.hypot(dx, dy) || 1
      if (dist > 265) {
        hz.chasing = false
        hz.vx *= 0.25
        hz.vy = 0
        say(s, hz.x, hz.y, 'Outran the dog!', '#4ade80')
      } else {
        const spd = 155 + s.dayIdx * 14
        hz.vx += ((dx / dist) * spd - hz.vx) * Math.min(1, 5.5 * dt)
        hz.vy += ((dy / dist) * spd * 0.72 - hz.vy) * Math.min(1, 4.5 * dt)
        hz.x += hz.vx * dt
        hz.y += hz.vy * dt
        if (hz.chase <= 0) { hz.chasing = false; hz.vx *= 0.4; hz.vy = 0 }
      }
    } else hz.x += hz.vx * dt
  }

  function paperHits(s, p) {
    if (p.dead) return
    for (const sc of s.scenery) {
      if (sc.kind !== 'doghouse') continue
      if (Math.hypot(p.x - sc.x, p.y - sc.y) <= 20) {
        p.dead = true
        sc.shake = 0.85
        ev(s, 'sfx', { name: 'bark' })
        if (!sc.rattled) { sc.rattled = true; addCash(s, TUNE.doghouseBonus); say(s, sc.x, sc.y, `+$${TUNE.doghouseBonus} Doghouse hit!`, '#fde047') }
        else say(s, sc.x, sc.y, 'Woof!', '#fbbf24')
        return
      }
    }
    for (const tc of s.trashcans) {
      if (tc.spilled) continue
      if (Math.hypot(p.x - tc.x, p.y - tc.y) <= 20) {
        p.dead = true
        tc.spilled = true
        const dir = p.vx >= 0 ? 1 : -1
        tc.vx = dir * 155; tc.vy = -55; tc.rot = dir * 1.35
        ev(s, 'sfx', { name: 'bonk' })
        say(s, tc.x, tc.y, 'Knocked a trash can', '#fbbf24')
        return
      }
    }
    for (const h of s.houses) {
      const c = parkedCar(h)
      if (!c || Math.abs(p.y - c.y) > 18 || Math.abs(p.x - c.x) > 28) continue
      p.dead = true
      h.car.shake = Math.max(h.car.shake, 0.35)
      const f = fine(s, TUNE.carFine)
      ev(s, 'sfx', { name: 'bonk' })
      say(s, p.x, p.y, f ? `Hit a car! -$${f}` : 'Hit a car!', '#f87171')
      return
    }
    for (const hz of s.hazards) {
      if (hz.kind === 'suv' && Math.abs(p.x - hz.x) <= 32 && Math.abs(p.y - hz.y) <= 20) {
        p.dead = true
        hz.shake = Math.max(hz.shake, 0.35)
        const f = fine(s, TUNE.carFine)
        ev(s, 'sfx', { name: 'bonk' })
        say(s, p.x, p.y, f ? `Hit a car! -$${f}` : 'Hit a car!', '#f87171')
        return
      }
      if (hz.kind === 'sprinkler' && hz.off <= 0 && Math.hypot(p.x - hz.x, p.y - hz.y) <= 22) {
        p.dead = true
        hz.off = 99
        addCash(s, TUNE.sprinklerBonus)
        ev(s, 'sfx', { name: 'bonk' })
        ev(s, 'burst', { x: hz.x, y: hz.y, color: '#38bdf8', n: 12 })
        say(s, hz.x, hz.y, `+$${TUNE.sprinklerBonus} Sprinkler off!`, '#38bdf8')
        return
      }
      if (hz.kind === 'dog' && !hz.stunned && Math.hypot(p.x - hz.x, p.y - hz.y) <= hz.r + 10) {
        p.dead = true
        hz.stunned = true
        hz.vx = (p.vx >= 0 ? 1 : -1) * 260
        hz.vy = 140
        const f = fine(s, TUNE.dogFine)
        ev(s, 'sfx', { name: 'bonk' })
        say(s, hz.x, hz.y, f ? `Bonked the dog! -$${f}` : 'Bonked the dog!', '#f87171')
        return
      }
    }
    for (const bd of s.bundles) {
      if (bd.got) continue
      if (Math.hypot(p.x - bd.x, p.y - bd.y) <= 24) { p.dead = true; grabBundle(s, bd, true); return }
    }
    for (const h of s.houses) {
      if (Math.abs(p.y - h.y) > 70) continue
      const m = mailbox(h)
      if (inRect(p.x, p.y, m)) { p.dead = true; deliver(s, h, m.x, m.y, true); return }
      const pr = porchRect(h)
      if (inRect(p.x, p.y, pr)) { p.dead = true; deliver(s, h, (pr.x0 + pr.x1) / 2, h.y, false); return }
      if (inRect(p.x, p.y, houseRect(h))) {
        p.dead = true
        if (!h.broken) {
          h.broken = true
          s.windows += 1
          s.streak = 0
          const f = fine(s, TUNE.windowFine)
          ev(s, 'sfx', { name: 'glass' })
          ev(s, 'glass', { x: p.x, y: p.y })
          say(s, p.x, p.y, f ? `Window! -$${f}` : 'Window!', '#f87171')
        }
        return
      }
    }
  }

  // After a finished day: pay the route bonus, record the day, move the run on. Returns the report.
  function finishDay(run, s) {
    const ratio = s.delivered / s.d.houses
    const bonus = Math.round(s.d.bonus * ratio)
    s.cash += bonus
    s.earnedToday += bonus
    const stars = ratio >= 0.95 && s.windows === 0 ? 3 : ratio >= 0.75 ? 2 : ratio >= 0.4 ? 1 : 0
    const report = { day: s.dayIdx, delivered: s.delivered, houses: s.d.houses, bonus, tips: s.earnedToday - bonus, earned: s.earnedToday, windows: s.windows, hits: s.hits, bestStreak: s.bestStreak, stars }
    run.cash = s.cash
    run.earned += s.earnedToday
    run.results[s.dayIdx] = report
    run.day = s.dayIdx + 1
    if (run.day >= DAYS.length) run.done = true
    return report
  }

  const api = { W, ROAD_L, ROAD_R, WALK, WALK_L, WALK_R, MID, BIKE_MIN, BIKE_MAX, DAYS, UPGRADES, TUNE, LOT, stats, upgradeCost, canBuy, buy, newRun, startDay, step, finishDay, throwPaper, hop, houseRect, porchRect, mailbox, parkedCar, makeRng }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  else root.PB = api
})(typeof window !== 'undefined' ? window : globalThis)
