// Lantern Guard: a top-down squad action game. Swords, bows and magic, no guns.
// One file, no build step. Sections: data, save, input, game rules, drawing, menus, main loop.
'use strict'
;(() => {
  const $ = id => document.getElementById(id)
  const cv = $('cv'), ctx = cv.getContext('2d'), stage = $('stage')
  const TAU = Math.PI * 2
  const rand = (a, b) => a + Math.random() * (b - a)
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
  const d2 = (a, b) => { const dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy }
  const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return Math.abs(d) }
  const seeded = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

  // ---------- Data ----------
  const HEROES = [
    { id: 'knight', name: 'Rowan', role: 'Knight', color: '#e2b54a', cloak: '#7a5a2e', hp: 130, speed: 165, r: 15,
      atk: { kind: 'slash', dmg: 24, cd: 0.42, range: 68, arc: 2.0 }, sp: { kind: 'spin', dmg: 45, cd: 6, range: 115 } },
    { id: 'ranger', name: 'Wren', role: 'Ranger', color: '#7bd389', cloak: '#2f5136', hp: 85, speed: 185, r: 13,
      atk: { kind: 'arrow', dmg: 15, cd: 0.3, speed: 640, range: 430 }, sp: { kind: 'volley', dmg: 16, cd: 5, range: 430 } },
    { id: 'mage', name: 'Sable', role: 'Mage', color: '#8fb8ff', cloak: '#3d4f86', hp: 75, speed: 160, r: 13,
      atk: { kind: 'orb', dmg: 20, cd: 0.55, speed: 400, range: 380, splash: 44 }, sp: { kind: 'frost', dmg: 30, cd: 7, range: 175 } },
  ]
  const FOES = {
    wisp: { hp: 18, speed: 135, r: 10, dmg: 7, ember: 1, color: '#6fe3d0' },
    gloom: { hp: 42, speed: 80, r: 15, dmg: 11, ember: 2, color: '#9b6fe3', split: 'mite' },
    mite: { hp: 12, speed: 125, r: 8, dmg: 5, ember: 0, color: '#b894f0' },
    brute: { hp: 150, speed: 58, r: 24, dmg: 20, ember: 6, color: '#c9723f', charge: true },
    hex: { hp: 40, speed: 72, r: 13, dmg: 6, ember: 3, color: '#e05fa0', ranged: { cd: 2.2, speed: 210, dmg: 10, keep: 240 } },
    matron: { hp: 1500, speed: 45, r: 40, dmg: 22, ember: 60, color: '#5fbf5a', boss: 'The Thorn Matron' },
    king: { hp: 3000, speed: 55, r: 44, dmg: 26, ember: 120, color: '#c9a2ff', boss: 'The Hollow King' },
  }
  const THEMES = {
    forest: { ground: '#18271b', speck: '#22362a', obs: 'tree', edge: '#0d150f' },
    field: { ground: '#27261a', speck: '#343321', obs: 'rock', edge: '#14130c' },
    ruins: { ground: '#20232a', speck: '#2b2f37', obs: 'pillar', edge: '#101216' },
    crypt: { ground: '#1c1922', speck: '#27222f', obs: 'grave', edge: '#0e0c12' },
  }
  const MISSIONS = [
    { name: 'Mossy Road', theme: 'forest', blurb: 'Wisps are snuffing out the road lamps. Clear the way.', waves: [{ wisp: 6 }, { wisp: 8, gloom: 2 }, { gloom: 4, wisp: 6 }] },
    { name: 'Old Mill', theme: 'field', blurb: 'Gloom has crept into the mill yard. Hex lanterns shoot from far away.', waves: [{ gloom: 5, wisp: 6 }, { wisp: 10, hex: 2 }, { brute: 1, gloom: 5, wisp: 6, hex: 1 }] },
    { name: 'Thorn Hollow', theme: 'forest', blurb: 'Something big grows in the hollow. Boss fight.', waves: [{ wisp: 10, gloom: 4 }, { hex: 3, brute: 2, wisp: 6 }, { matron: 1, wisp: 4 }] },
    { name: 'Sunken Ruins', theme: 'ruins', blurb: 'The old town is crawling with shadows.', waves: [{ hex: 4, wisp: 12 }, { brute: 2, gloom: 7 }, { gloom: 6, hex: 3, wisp: 8 }, { brute: 3, hex: 4, wisp: 10 }] },
    { name: 'Crypt Gate', theme: 'crypt', blurb: 'Hold the gate before the last push.', waves: [{ gloom: 9, hex: 4 }, { brute: 3, wisp: 14 }, { hex: 6, gloom: 6, wisp: 6 }, { brute: 4, hex: 5, gloom: 6 }] },
    { name: 'Hollow Throne', theme: 'crypt', blurb: 'The Hollow King waits on his throne. Final boss.', waves: [{ wisp: 14, hex: 5 }, { brute: 4, gloom: 8 }, { hex: 6, brute: 2, wisp: 10 }, { king: 1, wisp: 6 }] },
  ]
  const UPS = [
    { id: 'dmg', name: 'Sharper steel', desc: '+15% damage for the whole squad', base: 25, max: 5 },
    { id: 'hp', name: 'Thicker armor', desc: '+15% max health', base: 25, max: 5 },
    { id: 'spd', name: 'Quick hands', desc: 'Attack 8% faster', base: 30, max: 5 },
    { id: 'sp', name: 'Focus', desc: 'Specials recharge 12% faster', base: 30, max: 4 },
    { id: 'reach', name: 'Lantern reach', desc: 'Grab embers from farther, pick friends up faster', base: 20, max: 3 },
  ]
  const upCost = (u, lvl) => u.base * (lvl + 1)
  const WORLD = { w: 1500, h: 1100 }

  // ---------- Save ----------
  const SAVE_KEY = 'lg.save.v1'
  let save = { unlocked: 1, embers: 0, up: {}, cleared: 0, sound: true, auto: true }
  try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')) } catch {}
  const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)) } catch {} }
  const lvl = id => save.up[id] || 0
  const mods = () => ({
    dmg: 1 + 0.15 * lvl('dmg'), hp: 1 + 0.15 * lvl('hp'), cd: 1 - 0.08 * lvl('spd'), sp: 1 - 0.12 * lvl('sp'),
    reach: 90 + 45 * lvl('reach'), revive: 2.2 / (1 + 0.3 * lvl('reach')),
  })

  // ---------- Sound ----------
  let actx = null
  function beep(freq, dur = 0.08, type = 'square', vol = 0.05, slide = 0) {
    if (!save.sound) return
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)()
      const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain()
      o.type = type; o.frequency.setValueAtTime(freq, t)
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur)
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur + 0.02)
    } catch {}
  }
  const sfx = {
    slash: () => beep(320, 0.07, 'sawtooth', 0.03, -180), arrow: () => beep(900, 0.05, 'triangle', 0.03, -400),
    orb: () => beep(500, 0.1, 'sine', 0.04, 300), hit: () => beep(180, 0.05, 'square', 0.025, -60),
    pop: () => beep(660, 0.09, 'triangle', 0.04, 500), ember: () => beep(1200, 0.04, 'sine', 0.025, 300),
    hurt: () => beep(120, 0.14, 'sawtooth', 0.05, -50), special: () => beep(240, 0.3, 'triangle', 0.06, 600),
    wave: () => { beep(440, 0.12, 'triangle', 0.05); setTimeout(() => beep(660, 0.16, 'triangle', 0.05), 120) },
    down: () => beep(200, 0.4, 'sine', 0.06, -150), revive: () => beep(520, 0.25, 'sine', 0.05, 500),
  }

  // ---------- Canvas size ----------
  let vw = 0, vh = 0, dpr = 1, zoom = 1
  function resize() {
    const r = stage.getBoundingClientRect()
    vw = Math.max(200, r.width); vh = Math.max(200, r.height); dpr = Math.min(2, window.devicePixelRatio || 1)
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr)
    zoom = clamp(Math.min(vw, vh) / 480, 0.6, 1.35)
  }
  window.addEventListener('resize', resize)

  // ---------- Input ----------
  const keys = new Set()
  const mouse = { x: 0, y: 0, down: false }
  let touchMode = false
  const sticks = { move: null, aim: null }
  const touchBtns = () => {
    const s = Math.min(1, vw / 420)
    return {
      special: { x: vw - 58 * s - 10, y: vh - 58 * s - 10, r: 40 * s },
      swap: { x: vw - 128 * s - 10, y: vh - 40 * s - 10, r: 26 * s },
    }
  }
  const queued = { special: false, swap: false }
  window.addEventListener('keydown', e => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return
    keys.add(e.code)
    if (state === 'play') {
      if (e.code === 'Space') { queued.special = true; e.preventDefault() }
      if (e.code === 'KeyQ' || e.code === 'KeyE' || e.code === 'Tab') { queued.swap = true; e.preventDefault() }
      if (e.code === 'Escape' || e.code === 'KeyP') pause()
      if (e.code.startsWith('Arrow')) e.preventDefault()
    } else if (state === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) resume()
  })
  window.addEventListener('keyup', e => keys.delete(e.code))
  window.addEventListener('blur', () => { keys.clear(); mouse.down = false; if (state === 'play') pause() })

  const local = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  cv.addEventListener('pointerdown', e => {
    const p = local(e)
    if (e.pointerType === 'mouse') { mouse.x = p.x; mouse.y = p.y; if (e.button === 0) mouse.down = true; touchMode = false; return }
    touchMode = true; e.preventDefault()
    if (state !== 'play') return
    const b = touchBtns()
    if (Math.hypot(p.x - b.special.x, p.y - b.special.y) < b.special.r + 10) { queued.special = true; return }
    if (Math.hypot(p.x - b.swap.x, p.y - b.swap.y) < b.swap.r + 10) { queued.swap = true; return }
    const which = p.x < vw / 2 ? 'move' : 'aim'
    if (!sticks[which]) { sticks[which] = { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y }; try { cv.setPointerCapture(e.pointerId) } catch {} }
  })
  cv.addEventListener('pointermove', e => {
    const p = local(e)
    if (e.pointerType === 'mouse') { mouse.x = p.x; mouse.y = p.y; return }
    for (const k of ['move', 'aim']) if (sticks[k] && sticks[k].id === e.pointerId) { sticks[k].x = p.x; sticks[k].y = p.y }
  })
  const endPtr = e => {
    if (e.pointerType === 'mouse') { if (e.button === 0) mouse.down = false; return }
    for (const k of ['move', 'aim']) if (sticks[k] && sticks[k].id === e.pointerId) sticks[k] = null
  }
  cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr)
  cv.addEventListener('contextmenu', e => e.preventDefault())
  const stickVec = s => {
    if (!s) return null
    const dx = s.x - s.ox, dy = s.y - s.oy, m = Math.hypot(dx, dy), max = 50
    if (m < 8) return { x: 0, y: 0, m: 0 }
    const k = Math.min(1, m / max)
    return { x: (dx / m) * k, y: (dy / m) * k, m: k }
  }

  // Gamepad
  let padPrev = []
  function readPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : []
    const gp = [...pads].find(p => p && p.connected)
    if (!gp) return null
    const btn = i => !!(gp.buttons[i] && gp.buttons[i].pressed)
    const pressed = i => btn(i) && !padPrev[i]
    const dz = v => (Math.abs(v) < 0.2 ? 0 : v)
    const out = {
      mx: dz(gp.axes[0] || 0), my: dz(gp.axes[1] || 0), ax: dz(gp.axes[2] || 0), ay: dz(gp.axes[3] || 0),
      attack: btn(7) || btn(5), a: pressed(0), b: pressed(1), y: pressed(3) || pressed(4), start: pressed(9),
      up: pressed(12), down: pressed(13), left: pressed(14), right: pressed(15),
    }
    padPrev = gp.buttons.map(b => b.pressed)
    return out
  }

  // ---------- Game state ----------
  let state = 'title' // title | camp | play | paused | end
  let run = null
  let picked = 0 // mission chosen in camp

  function makeObstacles(mi, theme) {
    const rnd = seeded(1000 + mi * 77), list = []
    const n = 16 + mi * 2
    for (let tries = 0; list.length < n && tries < 400; tries++) {
      const r = 20 + rnd() * 30, x = 60 + rnd() * (WORLD.w - 120), y = 60 + rnd() * (WORLD.h - 120)
      if (Math.hypot(x - WORLD.w / 2, y - WORLD.h / 2) < 170) continue
      if (list.some(o => Math.hypot(o.x - x, o.y - y) < o.r + r + 70)) continue
      list.push({ x, y, r, kind: THEMES[theme].obs, seed: rnd() })
    }
    const specks = []
    for (let i = 0; i < 260; i++) specks.push({ x: rnd() * WORLD.w, y: rnd() * WORLD.h, s: 2 + rnd() * 5, a: rnd() * TAU })
    return { list, specks }
  }

  function newHero(def, i, m) {
    const maxHp = Math.round(def.hp * m.hp)
    return { def, i, x: WORLD.w / 2 + (i - 1) * 40, y: WORLD.h / 2 + (i === 1 ? -20 : 20), hp: maxHp, maxHp, down: false, revT: 0,
      atkT: 0, spT: 0, face: -Math.PI / 2, ifr: 0, swing: 0, walk: 0 }
  }

  function startMission(mi) {
    const m = MISSIONS[mi], theme = THEMES[m.theme], mod = mods()
    const { list, specks } = makeObstacles(mi, m.theme)
    run = {
      mi, m, theme, mod, obstacles: list, specks,
      heroes: HEROES.map((d, i) => newHero(d, i, mod)), active: 0,
      foes: [], shots: [], bad: [], drops: [], fx: [], texts: [], portals: [],
      wave: -1, queue: [], spawnT: 0, waveGap: 0.6, banner: null, embers: 0, time: 0, phase: 'fight', endT: 0, boss: null,
      cam: { x: WORLD.w / 2, y: WORLD.h / 2 }, shake: 0,
    }
    setState('play')
    updateBar()
  }

  function nextWave() {
    run.wave++
    const w = run.m.waves[run.wave]
    const q = []
    for (const [type, n] of Object.entries(w)) for (let i = 0; i < n; i++) q.push(type)
    for (let i = q.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [q[i], q[j]] = [q[j], q[i]] }
    run.queue = q; run.spawnT = 1.2
    const bossType = q.find(t => FOES[t].boss)
    if (bossType) { q.splice(q.indexOf(bossType), 1); q.unshift(bossType) } // boss shows up first
    run.banner = { text: bossType ? FOES[bossType].boss : `Wave ${run.wave + 1} of ${run.m.waves.length}`, sub: bossType ? 'Boss fight' : run.m.name, t: 2.2 }
    sfx.wave(); updateBar()
  }

  function spawnPoint(far = 380) {
    const h = leader()
    for (let i = 0; i < 40; i++) {
      const x = rand(60, WORLD.w - 60), y = rand(60, WORLD.h - 60)
      const dd = Math.hypot(x - h.x, y - h.y)
      if (dd < far || dd > 800) continue
      if (run.obstacles.some(o => Math.hypot(o.x - x, o.y - y) < o.r + 40)) continue
      return { x, y }
    }
    return { x: rand(60, WORLD.w - 60), y: rand(60, WORLD.h - 60) }
  }

  function makeFoe(type, x, y) {
    const f = FOES[type], scale = f.boss ? 1 : 1 + 0.15 * run.mi
    const hp = Math.round(f.hp * scale)
    const e = { type, def: f, x, y, hp, maxHp: hp, r: f.r, flash: 0, slowT: 0, kx: 0, ky: 0, shotT: rand(0.8, 2), chargeT: rand(2.5, 5),
      wind: 0, dash: 0, dx: 0, dy: 0, patT: 2.5, pat: 0, wob: Math.random() * TAU }
    if (f.boss) { run.boss = e; run.shake = 0.4 }
    run.foes.push(e)
    return e
  }

  const leader = () => run.heroes[run.active]
  const living = () => run.heroes.filter(h => !h.down)

  function swapHero() {
    const alive = living()
    if (alive.length < 2) return
    for (let k = 1; k <= 3; k++) { const i = (run.active + k) % 3; if (!run.heroes[i].down) { run.active = i; break } }
    beep(700, 0.05, 'triangle', 0.03)
  }

  // Push a circle out of trees, rocks and the world edge.
  function collide(o, r) {
    for (const ob of run.obstacles) {
      const dx = o.x - ob.x, dy = o.y - ob.y, dd = Math.hypot(dx, dy), min = ob.r + r
      if (dd < min && dd > 0.01) { o.x = ob.x + (dx / dd) * min; o.y = ob.y + (dy / dd) * min }
    }
    o.x = clamp(o.x, r + 4, WORLD.w - r - 4); o.y = clamp(o.y, r + 4, WORLD.h - r - 4)
  }

  function nearestFoe(p, max) {
    let best = null, bd = max * max
    for (const e of run.foes) { const dd = d2(p, e); if (dd < bd) { bd = dd; best = e } }
    return best
  }

  // ---------- Combat ----------
  function damageFoe(e, dmg, kx = 0, ky = 0) {
    if (e.hp <= 0) return
    e.hp -= dmg; e.flash = 0.1
    if (!e.def.boss) { e.kx += kx; e.ky += ky }
    run.texts.push({ x: e.x + rand(-6, 6), y: e.y - e.r, t: 0.6, s: String(Math.round(dmg)), c: '#fff' })
    sfx.hit()
    if (e.hp <= 0) foeDefeated(e)
  }

  function foeDefeated(e) {
    run.foes = run.foes.filter(f => f !== e)
    sfx.pop()
    for (let i = 0; i < (e.def.boss ? 60 : 12); i++) {
      const a = rand(0, TAU), s = rand(40, e.def.boss ? 320 : 180)
      run.fx.push({ kind: 'spark', x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: rand(0.35, 0.8), c: i % 3 ? e.def.color : '#fff6d8' })
    }
    let n = e.def.ember
    while (n > 0) { const v = n >= 5 ? 5 : 1; n -= v; run.drops.push({ kind: 'ember', v, x: e.x + rand(-12, 12), y: e.y + rand(-12, 12), t: 0 }) }
    if (!e.def.boss && Math.random() < 0.06) run.drops.push({ kind: 'light', x: e.x, y: e.y, t: 0 })
    if (e.def.split) for (let i = 0; i < 2; i++) makeFoe(e.def.split, e.x + (i ? 10 : -10), e.y)
    if (e === run.boss) { run.boss = null; run.shake = 0.6 }
  }

  function heroAttack(h, aim) {
    const a = h.def.atk, m = run.mod
    h.face = aim; h.atkT = a.cd * m.cd; h.swing = 0.18
    if (a.kind === 'slash') {
      for (const e of [...run.foes]) {
        const dist = Math.hypot(e.x - h.x, e.y - h.y)
        if (dist < a.range + e.r && angDiff(Math.atan2(e.y - h.y, e.x - h.x), aim) < a.arc / 2) damageFoe(e, a.dmg * m.dmg, Math.cos(aim) * 140, Math.sin(aim) * 140)
      }
      run.fx.push({ kind: 'arc', x: h.x, y: h.y, a: aim, r: a.range, w: a.arc, t: 0.15, c: '#fff1c4' })
      sfx.slash()
    } else if (a.kind === 'arrow') {
      run.shots.push({ kind: 'arrow', x: h.x, y: h.y, vx: Math.cos(aim) * a.speed, vy: Math.sin(aim) * a.speed, dmg: a.dmg * m.dmg, life: a.range / a.speed, r: 4, pierce: 0, hit: new Set() })
      sfx.arrow()
    } else if (a.kind === 'orb') {
      run.shots.push({ kind: 'orb', x: h.x, y: h.y, vx: Math.cos(aim) * a.speed, vy: Math.sin(aim) * a.speed, dmg: a.dmg * m.dmg, life: a.range / a.speed, r: 7, splash: a.splash, pierce: 0, hit: new Set() })
      sfx.orb()
    }
  }

  function heroSpecial(h, aim) {
    const s = h.def.sp, m = run.mod
    if (h.spT > 0 || h.down) return false
    h.spT = s.cd * m.sp
    sfx.special()
    if (s.kind === 'spin') {
      for (const e of [...run.foes]) {
        const dist = Math.hypot(e.x - h.x, e.y - h.y)
        if (dist < s.range + e.r) { const a = Math.atan2(e.y - h.y, e.x - h.x); damageFoe(e, s.dmg * m.dmg, Math.cos(a) * 320, Math.sin(a) * 320) }
      }
      run.fx.push({ kind: 'ring', x: h.x, y: h.y, r0: 20, r1: s.range, t: 0.3, T: 0.3, c: '#ffd76a' })
      h.swing = 0.3
    } else if (s.kind === 'volley') {
      for (let i = -4; i <= 4; i++) {
        const a = aim + i * 0.11
        run.shots.push({ kind: 'arrow', x: h.x, y: h.y, vx: Math.cos(a) * 700, vy: Math.sin(a) * 700, dmg: s.dmg * m.dmg, life: s.range / 700, r: 4, pierce: 1, hit: new Set(), glow: true })
      }
    } else if (s.kind === 'frost') {
      for (const e of [...run.foes]) {
        if (Math.hypot(e.x - h.x, e.y - h.y) < s.range + e.r) { e.slowT = 2.5; damageFoe(e, s.dmg * m.dmg) }
      }
      run.fx.push({ kind: 'ring', x: h.x, y: h.y, r0: 20, r1: s.range, t: 0.4, T: 0.4, c: '#bfe0ff', fill: true })
    }
    return true
  }

  function hurtHero(h, dmg) {
    if (h.down || h.ifr > 0 || run.phase !== 'fight') return
    h.hp -= dmg; h.ifr = 0.7; run.shake = Math.max(run.shake, 0.15)
    run.texts.push({ x: h.x, y: h.y - 20, t: 0.7, s: '-' + dmg, c: '#ff8a80' })
    sfx.hurt()
    if (h.hp <= 0) {
      h.hp = 0; h.down = true; h.revT = 0; sfx.down()
      run.texts.push({ x: h.x, y: h.y - 34, t: 1.4, s: h.def.name + ' is down', c: '#ffcf70' })
      if (run.heroes.indexOf(h) === run.active) swapHero()
      if (!living().length) { run.phase = 'lost'; run.endT = 1.6 }
    }
  }

  // ---------- Update ----------
  function inputMove(pad) {
    let x = 0, y = 0
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1
    const s = stickVec(sticks.move)
    if (s && s.m) { x = s.x; y = s.y }
    if (pad && (pad.mx || pad.my)) { x = pad.mx; y = pad.my }
    const m = Math.hypot(x, y)
    if (m > 1) { x /= m; y /= m }
    return { x, y }
  }

  // Aim from mouse, right stick or touch aim stick. Returns an angle, or null to auto-aim.
  function inputAim(h, pad) {
    if (pad && (pad.ax || pad.ay)) return Math.atan2(pad.ay, pad.ax)
    const s = stickVec(sticks.aim)
    if (s && s.m) return Math.atan2(s.y, s.x)
    if (mouse.down && !touchMode) {
      const wx = run.cam.x + (mouse.x - vw / 2) / zoom, wy = run.cam.y + (mouse.y - vh / 2) / zoom
      return Math.atan2(wy - h.y, wx - h.x)
    }
    if (pad && pad.attack) return h.face
    return null
  }

  function moveHero(h, mx, my, dt) {
    const sp = h.def.speed
    h.x += mx * sp * dt; h.y += my * sp * dt
    if (mx || my) h.walk += dt * 10
    collide(h, h.def.r)
  }

  function attackRange(h) { return h.def.atk.kind === 'slash' ? h.def.atk.range + 10 : h.def.atk.range * 0.9 }

  function updateLeader(h, dt, pad) {
    const mv = inputMove(pad)
    moveHero(h, mv.x, mv.y, dt)
    const aim = inputAim(h, pad)
    if (aim !== null) {
      h.face = aim
      if (h.atkT <= 0) heroAttack(h, aim)
    } else {
      if (mv.x || mv.y) h.face = Math.atan2(mv.y, mv.x)
      if (save.auto) {
        const t = nearestFoe(h, attackRange(h) + 20)
        if (t && h.atkT <= 0) heroAttack(h, Math.atan2(t.y - h.y, t.x - h.x))
      }
    }
    if (queued.special) {
      const t = nearestFoe(h, h.def.sp.range + 200)
      heroSpecial(h, aim !== null ? aim : t ? Math.atan2(t.y - h.y, t.x - h.x) : h.face)
    }
  }

  function updateBuddy(h, dt) {
    const L = leader()
    const slot = run.heroes.filter(o => o !== L).indexOf(h) === 0 ? -1 : 1
    const back = L.face + Math.PI + slot * 0.8
    const fx = L.x + Math.cos(back) * 55, fy = L.y + Math.sin(back) * 55
    let tx = fx, ty = fy, stop = 20
    const tgt = nearestFoe(h, h.def.atk.kind === 'slash' ? 300 : 420)
    const downed = run.heroes.find(o => o.down && o !== h && Math.hypot(o.x - h.x, o.y - h.y) < 420)
    const danger = nearestFoe(h, 110)
    if (downed && !danger) { tx = downed.x; ty = downed.y; stop = 18 }
    else if (tgt) {
      if (h.def.atk.kind === 'slash') {
        if (Math.hypot(tgt.x - L.x, tgt.y - L.y) < 300) { tx = tgt.x; ty = tgt.y; stop = h.def.atk.range * 0.7 + tgt.r }
      } else {
        const dd = Math.hypot(tgt.x - h.x, tgt.y - h.y)
        if (dd < 130) { const a = Math.atan2(h.y - tgt.y, h.x - tgt.x); tx = h.x + Math.cos(a) * 80; ty = h.y + Math.sin(a) * 80; stop = 0 }
      }
    }
    if (Math.hypot(L.x - h.x, L.y - h.y) > 330) { tx = fx; ty = fy; stop = 20 }
    const dx = tx - h.x, dy = ty - h.y, dd = Math.hypot(dx, dy)
    if (dd > stop) { const k = Math.min(1, (dd - stop) / 30); moveHero(h, (dx / dd) * k, (dy / dd) * k, dt); h.face = Math.atan2(dy, dx) }
    // Keep buddies from stacking on the leader.
    for (const o of run.heroes) if (o !== h) { const ox = h.x - o.x, oy = h.y - o.y, od = Math.hypot(ox, oy); if (od < 30 && od > 0.1) { h.x += (ox / od) * (30 - od) * 0.5; h.y += (oy / od) * (30 - od) * 0.5 } }
    if (tgt) {
      const dist = Math.hypot(tgt.x - h.x, tgt.y - h.y)
      if (dist < attackRange(h) + tgt.r && h.atkT <= 0) heroAttack(h, Math.atan2(tgt.y - h.y, tgt.x - h.x))
      if (h.spT <= 0) {
        const near = run.foes.filter(e => Math.hypot(e.x - h.x, e.y - h.y) < (h.def.sp.kind === 'volley' ? 380 : h.def.sp.range)).length
        if (near >= 3 || (tgt.def.boss && dist < h.def.sp.range + tgt.r)) heroSpecial(h, Math.atan2(tgt.y - h.y, tgt.x - h.x))
      }
    }
  }

  function bossPattern(e, t) {
    const hp = e.hp / e.maxHp, angry = hp < 0.5
    const ring = (n, sp, off = 0) => { for (let i = 0; i < n; i++) { const a = off + (i / n) * TAU; run.bad.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 7, dmg: 14, life: 4, c: e.def.color }) } }
    const aimed = (n, spread, sp) => { const b = Math.atan2(t.y - e.y, t.x - e.x); for (let i = 0; i < n; i++) { const a = b + (i - (n - 1) / 2) * spread; run.bad.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 7, dmg: 14, life: 4, c: e.def.color }) } }
    const summon = list => list.forEach(tp => { const a = rand(0, TAU); run.portals.push({ x: clamp(e.x + Math.cos(a) * 90, 40, WORLD.w - 40), y: clamp(e.y + Math.sin(a) * 90, 40, WORLD.h - 40), type: tp, t: 0.8 }) })
    if (e.type === 'matron') {
      const p = e.pat++ % 3
      if (p === 0) ring(angry ? 16 : 12, 170)
      else if (p === 1) summon(angry ? ['wisp', 'wisp', 'wisp', 'gloom'] : ['wisp', 'wisp', 'wisp'])
      else aimed(angry ? 7 : 5, 0.18, 230)
      e.patT = angry ? 2.6 : 3.4
    } else {
      const p = e.pat++ % 4
      if (p === 0) { ring(angry ? 18 : 14, 180); if (angry) setTimeout(() => run && run.foes.includes(e) && ring(18, 180, 0.17), 350) }
      else if (p === 1) { e.wind = 0.7; e.dx = t.x; e.dy = t.y }
      else if (p === 2) summon(angry ? ['hex', 'wisp', 'wisp', 'wisp', 'gloom'] : ['hex', 'wisp', 'wisp'])
      else aimed(angry ? 9 : 7, 0.15, 250)
      e.patT = angry ? 2.3 : 3.1
    }
  }

  function updateFoe(e, dt) {
    const f = e.def
    let t = null, bd = Infinity
    for (const h of run.heroes) if (!h.down) { const dd = d2(h, e); if (dd < bd) { bd = dd; t = h } }
    e.flash = Math.max(0, e.flash - dt); e.slowT = Math.max(0, e.slowT - dt); e.wob += dt * 4
    const slow = e.slowT > 0 ? 0.45 : 1
    // knockback
    e.x += e.kx * dt; e.y += e.ky * dt; e.kx *= Math.pow(0.02, dt); e.ky *= Math.pow(0.02, dt)
    if (!t) return
    const dist = Math.sqrt(bd), ax = (t.x - e.x) / (dist || 1), ay = (t.y - e.y) / (dist || 1)
    let vx = ax, vy = ay, sp = f.speed * slow

    if (e.dash > 0) {
      e.dash -= dt; vx = Math.cos(e.dashA); vy = Math.sin(e.dashA); sp = (f.boss ? 430 : 330) * slow
    } else if (e.wind > 0) {
      e.wind -= dt; sp = 0
      if (e.wind <= 0) { e.dash = 0.6; e.dashA = Math.atan2((e.dy || t.y) - e.y, (e.dx || t.x) - e.x) }
    } else if (f.ranged) {
      const keep = f.ranged.keep
      if (dist < keep - 40) { vx = -ax; vy = -ay } else if (dist < keep + 40) { vx = -ay * 0.6; vy = ax * 0.6 }
      e.shotT -= dt
      if (e.shotT <= 0 && dist < 460) {
        e.shotT = f.ranged.cd
        run.bad.push({ x: e.x, y: e.y, vx: ax * f.ranged.speed, vy: ay * f.ranged.speed, r: 6, dmg: f.ranged.dmg, life: 3, c: f.color })
      }
    } else if (f.charge) {
      e.chargeT -= dt
      if (e.chargeT <= 0 && dist < 320) { e.chargeT = rand(4, 6); e.wind = 0.6; e.dx = t.x; e.dy = t.y }
    }
    if (f.boss) { e.patT -= dt; if (e.patT <= 0 && e.wind <= 0 && e.dash <= 0) bossPattern(e, t) }

    e.x += vx * sp * dt; e.y += vy * sp * dt
    // spread out from each other
    for (const o of run.foes) if (o !== e) { const ox = e.x - o.x, oy = e.y - o.y, od = Math.hypot(ox, oy), min = e.r + o.r; if (od < min && od > 0.1) { e.x += (ox / od) * (min - od) * 0.3; e.y += (oy / od) * (min - od) * 0.3 } }
    collide(e, e.r)
    for (const h of run.heroes) if (!h.down && Math.hypot(h.x - e.x, h.y - e.y) < h.def.r + e.r) hurtHero(h, f.dmg)
  }

  function update(dt, pad) {
    const r = run
    r.time += dt
    r.shake = Math.max(0, r.shake - dt)
    if (r.banner) { r.banner.t -= dt; if (r.banner.t <= 0) r.banner = null }

    // waves
    if (r.phase === 'fight') {
      if (r.wave < 0) { r.waveGap -= dt; if (r.waveGap <= 0) nextWave() }
      else {
        if (r.queue.length) {
          r.spawnT -= dt
          if (r.spawnT <= 0) {
            const type = r.queue.shift(), boss = !!FOES[type].boss
            const p = spawnPoint(boss ? 300 : 380)
            r.portals.push({ x: p.x, y: p.y, type, t: boss ? 1.6 : 0.8, big: boss })
            r.spawnT = boss ? 2.5 : Math.max(0.25, 1.1 - r.mi * 0.12)
          }
        } else if (!r.portals.length && !r.foes.length) {
          if (r.wave >= r.m.waves.length - 1) { r.phase = 'won'; r.endT = 2; r.banner = { text: 'Mission complete', sub: 'The lanterns are lit', t: 2 }; sfx.wave() }
          else { r.waveGap -= dt; if (r.waveGap <= 0) { r.waveGap = 1.5; nextWave() } }
        } else r.waveGap = 1.5
      }
    } else {
      r.endT -= dt
      if (r.endT <= 0) { finishMission(r.phase === 'won'); return }
    }

    for (const p of r.portals) { p.t -= dt; if (p.t <= 0) makeFoe(p.type, p.x, p.y) }
    r.portals = r.portals.filter(p => p.t > 0)

    // heroes
    for (const h of r.heroes) { h.atkT -= dt; h.spT = Math.max(0, h.spT - dt); h.ifr = Math.max(0, h.ifr - dt); h.swing = Math.max(0, h.swing - dt) }
    if (queued.swap) swapHero()
    if (r.phase !== 'lost') {
      const L = leader()
      if (!L.down) updateLeader(L, dt, pad)
      for (const h of r.heroes) if (h !== L && !h.down) updateBuddy(h, dt)
    }
    queued.special = queued.swap = false

    // picking up knocked-out friends
    for (const h of r.heroes) {
      if (!h.down) continue
      const helper = r.heroes.some(o => !o.down && Math.hypot(o.x - h.x, o.y - h.y) < 48)
      h.revT = helper ? h.revT + dt : Math.max(0, h.revT - dt * 0.5)
      if (h.revT >= r.mod.revive) {
        h.down = false; h.hp = Math.round(h.maxHp * 0.4); h.ifr = 1.5; h.revT = 0; sfx.revive()
        r.texts.push({ x: h.x, y: h.y - 30, t: 1.2, s: h.def.name + ' is back!', c: '#9ff0a8' })
      }
    }

    for (const e of [...r.foes]) updateFoe(e, dt)

    // hero shots
    for (const s of r.shots) {
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt
      if (r.obstacles.some(o => Math.hypot(o.x - s.x, o.y - s.y) < o.r)) { s.life = 0; if (s.kind === 'orb') burst(s); continue }
      for (const e of r.foes) {
        if (s.hit.has(e) || Math.hypot(e.x - s.x, e.y - s.y) > e.r + s.r) continue
        s.hit.add(e)
        if (s.kind === 'orb') { burst(s); s.life = 0; break }
        damageFoe(e, s.dmg, s.vx * 0.12, s.vy * 0.12)
        if (s.pierce-- <= 0) { s.life = 0; break }
      }
    }
    r.shots = r.shots.filter(s => s.life > 0)

    // enemy shots
    for (const b of r.bad) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt
      if (b.x < 0 || b.y < 0 || b.x > WORLD.w || b.y > WORLD.h) b.life = 0
      for (const h of r.heroes) if (!h.down && Math.hypot(h.x - b.x, h.y - b.y) < h.def.r + b.r) { hurtHero(h, b.dmg); b.life = 0; break }
    }
    r.bad = r.bad.filter(b => b.life > 0)

    // drops
    const L = leader()
    for (const d of r.drops) {
      d.t += dt
      const grab = r.phase === 'won' ? 9999 : r.mod.reach
      let who = null, bd = grab * grab
      for (const h of r.heroes) if (!h.down) { const dd = d2(h, d); if (dd < bd) { bd = dd; who = h } }
      if (!who) continue
      const dist = Math.sqrt(bd), pull = 320 + d.t * 40
      d.x += ((who.x - d.x) / dist) * pull * dt; d.y += ((who.y - d.y) / dist) * pull * dt
      if (dist < 16) {
        d.got = true
        if (d.kind === 'ember') { r.embers += d.v; sfx.ember() }
        else { for (const h of r.heroes) if (!h.down) h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.25)); r.texts.push({ x: who.x, y: who.y - 30, t: 1, s: 'Lantern light! Squad healed', c: '#ffe9a0' }); sfx.revive() }
      }
    }
    r.drops = r.drops.filter(d => !d.got)

    for (const p of r.fx) { p.t -= dt; if (p.kind === 'spark') { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92 } }
    r.fx = r.fx.filter(p => p.t > 0)
    for (const t of r.texts) { t.t -= dt; t.y -= 30 * dt }
    r.texts = r.texts.filter(t => t.t > 0)

    // camera follows the hero you control
    const tx = clamp(L.x, vw / zoom / 2 - 40, WORLD.w - vw / zoom / 2 + 40), ty = clamp(L.y, vh / zoom / 2 - 40, WORLD.h - vh / zoom / 2 + 40)
    const k = 1 - Math.pow(0.0005, dt)
    r.cam.x += ((vw / zoom > WORLD.w ? WORLD.w / 2 : tx) - r.cam.x) * k
    r.cam.y += ((vh / zoom > WORLD.h ? WORLD.h / 2 : ty) - r.cam.y) * k
    updateBar()
  }

  function burst(s) {
    for (const e of [...run.foes]) if (Math.hypot(e.x - s.x, e.y - s.y) < s.splash + e.r) damageFoe(e, s.dmg, s.vx * 0.1, s.vy * 0.1)
    run.fx.push({ kind: 'ring', x: s.x, y: s.y, r0: 6, r1: s.splash, t: 0.2, T: 0.2, c: '#a9c8ff', fill: true })
  }

  // ---------- Drawing ----------
  function drawObstacle(o) {
    const r = o.r
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(o.x + 4, o.y + r * 0.35, r * 1.02, r * 0.55, 0, 0, TAU); ctx.fill()
    if (o.kind === 'tree') {
      ctx.fillStyle = '#4a3523'; ctx.fillRect(o.x - 4, o.y - 2, 8, r * 0.5)
      ctx.fillStyle = '#1f4a2a'; ctx.beginPath(); ctx.arc(o.x, o.y - r * 0.2, r, 0, TAU); ctx.fill()
      ctx.fillStyle = '#2b5e36'; ctx.beginPath(); ctx.arc(o.x - r * 0.25, o.y - r * 0.45, r * 0.6, 0, TAU); ctx.fill()
    } else if (o.kind === 'rock') {
      ctx.fillStyle = '#5a5850'; ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, TAU); ctx.fill()
      ctx.fillStyle = '#6e6c62'; ctx.beginPath(); ctx.arc(o.x - r * 0.25, o.y - r * 0.3, r * 0.55, 0, TAU); ctx.fill()
    } else if (o.kind === 'pillar') {
      ctx.fillStyle = '#4b4f5a'; ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, TAU); ctx.fill()
      ctx.strokeStyle = '#5f6472'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(o.x, o.y, r * 0.65, 0, TAU); ctx.stroke()
      ctx.fillStyle = '#2f5136'; ctx.beginPath(); ctx.arc(o.x + r * 0.4, o.y + r * 0.2, r * 0.25, 0, TAU); ctx.fill()
    } else {
      ctx.fillStyle = '#3b3744'; ctx.beginPath(); ctx.roundRect(o.x - r * 0.7, o.y - r, r * 1.4, r * 1.8, [r * 0.7, r * 0.7, 4, 4]); ctx.fill()
      ctx.fillStyle = '#4c4757'; ctx.fillRect(o.x - r * 0.35, o.y - r * 0.4, r * 0.7, 3); ctx.fillRect(o.x - 1.5, o.y - r * 0.65, 3, r * 0.6)
    }
  }

  function drawHero(h, isLead) {
    const d = h.def, r = d.r, bob = Math.sin(h.walk) * 1.5
    ctx.save(); ctx.translate(h.x, h.y)
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(0, r * 0.8, r, r * 0.45, 0, 0, TAU); ctx.fill()
    if (isLead) { ctx.strokeStyle = d.color; ctx.globalAlpha = 0.8; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, r * 0.8, r + 6, r * 0.5 + 3, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1 }
    if (h.down) {
      ctx.fillStyle = '#555'; ctx.beginPath(); ctx.ellipse(0, 4, r * 1.2, r * 0.6, 0, 0, TAU); ctx.fill()
      ctx.fillStyle = d.cloak; ctx.beginPath(); ctx.ellipse(0, 4, r, r * 0.45, 0, 0, TAU); ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, -4, r + 10, 0, TAU); ctx.stroke()
      ctx.strokeStyle = '#9ff0a8'; ctx.beginPath(); ctx.arc(0, -4, r + 10, -Math.PI / 2, -Math.PI / 2 + TAU * (h.revT / run.mod.revive)); ctx.stroke()
      ctx.fillStyle = '#fff'; ctx.font = '700 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText('Help!', 0, -r - 18)
      ctx.restore(); return
    }
    if (h.ifr > 0 && Math.floor(h.ifr * 20) % 2) ctx.globalAlpha = 0.5
    const f = h.face
    // weapon behind/in front
    ctx.save(); ctx.translate(0, bob)
    if (d.id === 'knight') {
      const sw = h.swing > 0 ? (h.swing / 0.18 - 0.5) * 1.8 : 0.5
      ctx.rotate(f + sw); ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 4; ctx.lineCap = 'round'
      ctx.beginPath(); ctx.moveTo(r * 0.6, 0); ctx.lineTo(r + 22, 0); ctx.stroke()
      ctx.strokeStyle = '#a37b42'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(r * 0.6, -6); ctx.lineTo(r * 0.6, 6); ctx.stroke()
    } else if (d.id === 'ranger') {
      ctx.rotate(f); ctx.strokeStyle = '#a37b42'; ctx.lineWidth = 3
      ctx.beginPath(); ctx.arc(r * 0.4, 0, r + 4, -1.1, 1.1); ctx.stroke()
      ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1; ctx.beginPath(); const c = Math.cos(1.1) * (r + 4) + r * 0.4, s = Math.sin(1.1) * (r + 4); ctx.moveTo(c, -s); ctx.lineTo(c - (h.swing > 0 ? 0 : 6), 0); ctx.lineTo(c, s); ctx.stroke()
    } else {
      ctx.rotate(f); ctx.strokeStyle = '#6b4c2a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-4, r * 0.8); ctx.lineTo(r + 12, -r * 0.4); ctx.stroke()
      ctx.fillStyle = h.swing > 0 ? '#ffffff' : '#a9c8ff'; ctx.shadowColor = '#8fb8ff'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(r + 13, -r * 0.45, 4.5, 0, TAU); ctx.fill(); ctx.shadowBlur = 0
    }
    ctx.restore()
    // body
    ctx.fillStyle = d.cloak; ctx.beginPath(); ctx.arc(0, bob, r, 0, TAU); ctx.fill()
    ctx.strokeStyle = d.color; ctx.lineWidth = 2.5; ctx.stroke()
    // head + hood/helmet
    ctx.fillStyle = '#e7c9a3'; ctx.beginPath(); ctx.arc(Math.cos(f) * 3, bob - 3 + Math.sin(f) * 3, r * 0.5, 0, TAU); ctx.fill()
    if (d.id === 'knight') { ctx.fillStyle = '#b9c2cc'; ctx.beginPath(); ctx.arc(Math.cos(f) * 3, bob - 3 + Math.sin(f) * 3, r * 0.5, Math.PI, TAU); ctx.fill() }
    else if (d.id === 'mage') { ctx.fillStyle = d.cloak; ctx.beginPath(); ctx.moveTo(-r * 0.55, bob - 5); ctx.lineTo(r * 0.55, bob - 5); ctx.lineTo(0, bob - r * 1.5); ctx.fill() }
    else { ctx.fillStyle = '#2f5136'; ctx.beginPath(); ctx.arc(Math.cos(f) * 3, bob - 4 + Math.sin(f) * 3, r * 0.52, Math.PI * 0.9, Math.PI * 2.1); ctx.fill() }
    ctx.globalAlpha = 1
    ctx.restore()
  }

  function drawFoe(e) {
    const f = e.def, r = e.r, w = Math.sin(e.wob) * 0.08
    ctx.save(); ctx.translate(e.x, e.y)
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, r * 0.85, r, r * 0.4, 0, 0, TAU); ctx.fill()
    const col = e.flash > 0 ? '#ffffff' : f.color
    if (e.wind > 0 && Math.floor(e.wind * 16) % 2) { ctx.strokeStyle = '#ff5f4a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r + 6, 0, TAU); ctx.stroke() }
    if (e.type === 'wisp') {
      ctx.globalAlpha = 0.35; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(-Math.cos(e.wob) * 4, 6, r * 0.8, 0, TAU); ctx.fill(); ctx.globalAlpha = 1
      ctx.shadowColor = f.color; ctx.shadowBlur = 14; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, Math.sin(e.wob * 2) * 2, r, 0, TAU); ctx.fill(); ctx.shadowBlur = 0
    } else if (e.type === 'gloom' || e.type === 'mite') {
      ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, 0, r * (1 + w), r * (1 - w), 0, 0, TAU); ctx.fill()
    } else if (e.type === 'brute') {
      ctx.fillStyle = '#5b3a24'
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; ctx.beginPath(); ctx.moveTo(Math.cos(a - 0.25) * r, Math.sin(a - 0.25) * r); ctx.lineTo(Math.cos(a) * (r + 8), Math.sin(a) * (r + 8)); ctx.lineTo(Math.cos(a + 0.25) * r, Math.sin(a + 0.25) * r); ctx.fill() }
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill()
    } else if (e.type === 'hex') {
      ctx.translate(0, Math.sin(e.wob) * 3)
      ctx.fillStyle = '#2a2230'; ctx.fillRect(-r * 0.75, -r, r * 1.5, r * 1.9); ctx.fillRect(-r * 0.4, -r - 5, r * 0.8, 5)
      ctx.shadowColor = f.color; ctx.shadowBlur = 16; ctx.fillStyle = col; ctx.fillRect(-r * 0.5, -r * 0.7, r, r * 1.3); ctx.shadowBlur = 0
    } else {
      // bosses
      ctx.shadowColor = f.color; ctx.shadowBlur = 24
      ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, 0, r * (1 + w * 0.5), r * (1 - w * 0.5), 0, 0, TAU); ctx.fill(); ctx.shadowBlur = 0
      if (e.type === 'matron') {
        ctx.fillStyle = '#2f6a2a'
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a - 0.15) * r, Math.sin(a - 0.15) * r); ctx.lineTo(Math.cos(a) * (r + 14), Math.sin(a) * (r + 14)); ctx.lineTo(Math.cos(a + 0.15) * r, Math.sin(a + 0.15) * r); ctx.fill() }
        ctx.fillStyle = '#ff9ad5'; for (const [x, y] of [[-14, -22], [16, -18], [0, 24]]) { ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fill() }
      } else {
        ctx.fillStyle = '#e2b54a'; ctx.beginPath(); ctx.moveTo(-24, -r + 8)
        for (let i = 0; i <= 4; i++) ctx.lineTo(-24 + i * 12, -r - (i % 2 ? 4 : 18)), ctx.lineTo(-24 + i * 12 + 6, -r + 2)
        ctx.lineTo(24, -r + 8); ctx.closePath(); ctx.fill()
      }
    }
    // eyes look at the nearest hero
    let t = null, bd = Infinity
    for (const h of run.heroes) if (!h.down) { const dd = d2(h, e); if (dd < bd) { bd = dd; t = h } }
    const la = t ? Math.atan2(t.y - e.y, t.x - e.x) : 0, es = Math.max(2, r * 0.16), ex = Math.cos(la) * r * 0.25, ey = Math.sin(la) * r * 0.2 - r * 0.1
    ctx.fillStyle = f.boss ? '#fff6c8' : '#0b0c10'
    if (e.type !== 'hex') { ctx.beginPath(); ctx.arc(ex - r * 0.3, ey, es, 0, TAU); ctx.arc(ex + r * 0.3, ey, es, 0, TAU); ctx.fill() }
    if (e.slowT > 0) { ctx.strokeStyle = '#bfe0ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r + 3, 0, TAU); ctx.stroke() }
    if (!f.boss && e.hp < e.maxHp) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(-r, -r - 10, r * 2, 4); ctx.fillStyle = '#ff8a80'; ctx.fillRect(-r, -r - 10, (r * 2 * e.hp) / e.maxHp, 4) }
    ctx.restore()
  }

  function drawWorld() {
    const r = run
    const sx = r.shake > 0 ? rand(-4, 4) * r.shake * 5 : 0, sy = r.shake > 0 ? rand(-4, 4) * r.shake * 5 : 0
    ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * (vw / 2 - r.cam.x * zoom + sx), dpr * (vh / 2 - r.cam.y * zoom + sy))
    ctx.fillStyle = r.theme.edge; ctx.fillRect(-600, -600, WORLD.w + 1200, WORLD.h + 1200)
    ctx.fillStyle = r.theme.ground; ctx.fillRect(0, 0, WORLD.w, WORLD.h)
    ctx.fillStyle = r.theme.speck
    for (const s of r.specks) { ctx.beginPath(); ctx.ellipse(s.x, s.y, s.s, s.s * 0.5, s.a, 0, TAU); ctx.fill() }
    ctx.strokeStyle = 'rgba(226,181,74,.18)'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, WORLD.w - 4, WORLD.h - 4)

    for (const p of r.portals) {
      const k = 1 - p.t / (p.big ? 1.6 : 0.8), rr = (p.big ? 50 : 18) * (0.4 + k * 0.6)
      ctx.strokeStyle = 'rgba(200,120,255,.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, rr, r.time * 6, r.time * 6 + TAU * 0.75); ctx.stroke()
      ctx.fillStyle = 'rgba(120,60,180,.3)'; ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, TAU); ctx.fill()
    }
    for (const d of r.drops) {
      ctx.shadowColor = d.kind === 'ember' ? '#ffb347' : '#fff3b0'; ctx.shadowBlur = 10
      ctx.fillStyle = d.kind === 'ember' ? (d.v > 1 ? '#ffd76a' : '#ffa53a') : '#fff3b0'
      ctx.beginPath(); ctx.arc(d.x, d.y + Math.sin(r.time * 5 + d.x) * 2, d.kind === 'ember' ? (d.v > 1 ? 6 : 4) : 7, 0, TAU); ctx.fill(); ctx.shadowBlur = 0
    }
    // Draw things sorted by y so tall things overlap nicely.
    const items = []
    for (const o of r.obstacles) items.push({ y: o.y, f: () => drawObstacle(o) })
    for (const h of r.heroes) items.push({ y: h.y, f: () => drawHero(h, h === leader()) })
    for (const e of r.foes) items.push({ y: e.y, f: () => drawFoe(e) })
    items.sort((a, b) => a.y - b.y).forEach(i => i.f())

    for (const s of r.shots) {
      if (s.kind === 'arrow') {
        const a = Math.atan2(s.vy, s.vx)
        ctx.strokeStyle = s.glow ? '#d6ffb0' : '#f0e2c0'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - Math.cos(a) * 16, s.y - Math.sin(a) * 16); ctx.stroke()
      } else { ctx.shadowColor = '#8fb8ff'; ctx.shadowBlur = 14; ctx.fillStyle = '#d9e7ff'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill(); ctx.shadowBlur = 0 }
    }
    for (const b of r.bad) { ctx.fillStyle = b.c; ctx.shadowColor = b.c; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill(); ctx.shadowBlur = 0; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.4, 0, TAU); ctx.fill() }
    for (const p of r.fx) {
      if (p.kind === 'spark') { ctx.globalAlpha = Math.min(1, p.t * 2); ctx.fillStyle = p.c; ctx.fillRect(p.x - 2, p.y - 2, 4, 4) }
      else if (p.kind === 'arc') { ctx.globalAlpha = p.t / 0.15; ctx.strokeStyle = p.c; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.85, p.a - p.w / 2, p.a + p.w / 2); ctx.stroke() }
      else if (p.kind === 'ring') {
        const k = 1 - p.t / p.T, rr = p.r0 + (p.r1 - p.r0) * k
        ctx.globalAlpha = 1 - k; ctx.strokeStyle = p.c; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, TAU); ctx.stroke()
        if (p.fill) { ctx.globalAlpha = (1 - k) * 0.25; ctx.fillStyle = p.c; ctx.fill() }
      }
      ctx.globalAlpha = 1
    }
    ctx.textAlign = 'center'
    for (const t of r.texts) { ctx.globalAlpha = Math.min(1, t.t * 2); ctx.font = '700 13px system-ui'; ctx.fillStyle = '#000'; ctx.fillText(t.s, t.x + 1, t.y + 1); ctx.fillStyle = t.c; ctx.fillText(t.s, t.x, t.y) }
    ctx.globalAlpha = 1
  }

  function drawHud() {
    const r = run
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    // squad cards
    const cw = Math.min(118, (vw - 24) / 3 - 6)
    r.heroes.forEach((h, i) => {
      const x = 10 + i * (cw + 6), y = 10, act = i === r.active
      ctx.fillStyle = act ? 'rgba(40,34,20,.88)' : 'rgba(15,16,20,.78)'; ctx.strokeStyle = act ? h.def.color : '#2a2d36'; ctx.lineWidth = act ? 2 : 1
      ctx.beginPath(); ctx.roundRect(x, y, cw, 40, 8); ctx.fill(); ctx.stroke()
      // portrait dot with special cooldown ring
      const cx = x + 18, cy = y + 20
      ctx.fillStyle = h.down ? '#444' : h.def.cloak; ctx.beginPath(); ctx.arc(cx, cy, 11, 0, TAU); ctx.fill()
      const spK = 1 - h.spT / (h.def.sp.cd * r.mod.sp)
      ctx.strokeStyle = spK >= 1 ? '#ffd76a' : 'rgba(255,255,255,.35)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, cy, 13, -Math.PI / 2, -Math.PI / 2 + TAU * spK); ctx.stroke()
      ctx.fillStyle = '#fff'; ctx.font = '700 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText(h.def.name[0], cx, cy + 4)
      ctx.textAlign = 'left'; ctx.fillStyle = h.down ? '#ff8a80' : '#ece9e2'; ctx.font = '600 11px system-ui'
      ctx.fillText(h.down ? 'Down' : h.def.name, x + 36, y + 16)
      const bw = cw - 44
      ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x + 36, y + 23, bw, 6)
      ctx.fillStyle = h.hp / h.maxHp > 0.35 ? '#7bd389' : '#e2574a'; ctx.fillRect(x + 36, y + 23, (bw * h.hp) / h.maxHp, 6)
    })
    // boss bar
    if (r.boss) {
      const bw = Math.min(420, vw - 40), x = (vw - bw) / 2, y = 62
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 2, y - 2, bw + 4, 14)
      ctx.fillStyle = r.boss.def.color; ctx.fillRect(x, y, (bw * r.boss.hp) / r.boss.maxHp, 10)
      ctx.fillStyle = '#fff'; ctx.font = '700 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(r.boss.def.boss, vw / 2, y + 26)
    }
    // arrows to far-off enemies when only a few are left
    if (r.foes.length && r.foes.length <= 4 && !r.queue.length) {
      for (const e of r.foes) {
        const sx = vw / 2 + (e.x - r.cam.x) * zoom, sy = vh / 2 + (e.y - r.cam.y) * zoom
        if (sx > 0 && sy > 0 && sx < vw && sy < vh) continue
        const a = Math.atan2(sy - vh / 2, sx - vw / 2), px = clamp(sx, 18, vw - 18), py = clamp(sy, 60, vh - 18)
        ctx.save(); ctx.translate(px, py); ctx.rotate(a); ctx.fillStyle = '#ff8a80'; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -7); ctx.lineTo(-6, 7); ctx.fill(); ctx.restore()
      }
    }
    // banner
    if (r.banner) {
      const a = Math.min(1, r.banner.t * 2)
      ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, vh * 0.36 - 34, vw, 64)
      ctx.fillStyle = '#e2b54a'; ctx.font = `700 ${Math.min(34, vw / 12)}px Impact, "Arial Narrow Bold", sans-serif`; ctx.fillText(r.banner.text.toUpperCase(), vw / 2, vh * 0.36 + 4)
      ctx.fillStyle = '#ece9e2'; ctx.font = '500 13px system-ui'; ctx.fillText(r.banner.sub, vw / 2, vh * 0.36 + 22); ctx.globalAlpha = 1
    }
    // touch controls
    if (touchMode) {
      for (const k of ['move', 'aim']) {
        const s = sticks[k]; if (!s) continue
        ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.ox, s.oy, 50, 0, TAU); ctx.stroke()
        const v = stickVec(s); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(s.ox + v.x * 50, s.oy + v.y * 50, 20, 0, TAU); ctx.fill()
      }
      const b = touchBtns(), L = leader(), spK = 1 - L.spT / (L.def.sp.cd * r.mod.sp)
      ctx.fillStyle = spK >= 1 ? 'rgba(226,181,74,.85)' : 'rgba(60,55,40,.7)'; ctx.beginPath(); ctx.arc(b.special.x, b.special.y, b.special.r, 0, TAU); ctx.fill()
      ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.special.x, b.special.y, b.special.r, -Math.PI / 2, -Math.PI / 2 + TAU * spK); ctx.stroke()
      ctx.fillStyle = spK >= 1 ? '#17130a' : '#ddd'; ctx.font = '700 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText('SPECIAL', b.special.x, b.special.y + 4)
      ctx.fillStyle = 'rgba(21,23,29,.8)'; ctx.strokeStyle = '#9a9890'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(b.swap.x, b.swap.y, b.swap.r, 0, TAU); ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#ece9e2'; ctx.font = '700 10px system-ui'; ctx.fillText('SWAP', b.swap.x, b.swap.y + 4)
      if (r.time < 6 && !sticks.move) { ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = '500 12px system-ui'; ctx.fillText('Drag here to move', vw * 0.25, vh - 30) }
    }
  }

  function drawIdle(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = '#12161a'; ctx.fillRect(0, 0, vw, vh)
    for (let i = 0; i < 40; i++) {
      const x = (i * 97 + t * 12 * ((i % 3) + 1)) % (vw + 40) - 20, y = (i * 53) % vh + Math.sin(t + i) * 10
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(t * 2 + i); ctx.fillStyle = i % 4 ? '#ffb347' : '#8fb8ff'; ctx.beginPath(); ctx.arc(x, y, 2 + (i % 3), 0, TAU); ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  // ---------- Menus ----------
  const overlays = { title: $('titleO'), camp: $('campO'), paused: $('pauseO'), end: $('endO') }
  function setState(s) {
    state = s
    for (const [k, el] of Object.entries(overlays)) el.classList.toggle('hidden', k !== s)
    const o = overlays[s]
    if (o) setTimeout(() => { const b = o.querySelector('.btn:not(:disabled)') || o.querySelector('button'); if (b && !touchMode) b.focus({ preventScroll: true }) }, 30)
    keys.clear(); mouse.down = false; sticks.move = sticks.aim = null
  }
  function updateBar() {
    $('embers').textContent = save.embers + (run && state !== 'camp' ? run.embers : 0)
    $('where').textContent = run && (state === 'play' || state === 'paused') ? run.m.name : 'Camp'
    $('wave').textContent = run && (state === 'play' || state === 'paused') && run.wave >= 0 ? `${run.wave + 1}/${run.m.waves.length}` : '-'
    $('pauseBtn').classList.toggle('hidden', !(state === 'play' || state === 'paused'))
  }

  function openCamp() {
    run = null
    picked = Math.min(picked || save.unlocked - 1, save.unlocked - 1)
    if (picked < 0) picked = 0
    renderCamp(); setState('camp'); updateBar()
  }
  function renderCamp() {
    $('campEmbers').textContent = save.embers
    const ml = $('missionList'); ml.innerHTML = ''
    MISSIONS.forEach((m, i) => {
      const b = document.createElement('button'); b.className = 'row' + (i === picked ? ' sel' : ''); b.disabled = i >= save.unlocked
      const done = i < save.cleared
      b.innerHTML = `<span>${i + 1}. ${m.name}<small>${i >= save.unlocked ? 'Locked. Clear the mission before it.' : m.blurb}</small></span><span class="cost">${done ? 'Cleared' : i >= save.unlocked ? '' : 'New'}</span>`
      b.onclick = () => { picked = i; renderCamp(); $('goBtn').focus({ preventScroll: true }) }
      ml.appendChild(b)
    })
    const ul = $('upList'); ul.innerHTML = ''
    UPS.forEach(u => {
      const l = lvl(u.id), maxed = l >= u.max, cost = upCost(u, l)
      const b = document.createElement('button'); b.className = 'row'; b.disabled = maxed || save.embers < cost
      b.innerHTML = `<span>${u.name} <span class="pips">${'●'.repeat(l)}${'○'.repeat(u.max - l)}</span><small>${u.desc}</small></span><span class="cost">${maxed ? 'Max' : cost + ' embers'}</span>`
      b.onclick = () => { if (save.embers < cost || maxed) return; save.embers -= cost; save.up[u.id] = l + 1; persist(); beep(880, 0.12, 'triangle', 0.05, 300); renderCamp(); updateBar() }
      ul.appendChild(b)
    })
    $('goBtn').textContent = `Start: ${MISSIONS[picked].name}`
  }

  function finishMission(won) {
    const r = run, bonus = won ? 20 + r.mi * 15 : 0
    save.embers += r.embers + bonus
    let msg
    if (won) {
      if (r.mi + 1 > save.cleared) save.cleared = r.mi + 1
      save.unlocked = Math.max(save.unlocked, Math.min(MISSIONS.length, r.mi + 2))
      const last = r.mi === MISSIONS.length - 1
      $('endTitle').textContent = last ? 'The Vale is safe!' : 'Mission complete'
      msg = `You picked up ${r.embers} embers and earned a ${bonus} ember bonus.` + (last ? ' The Hollow King is gone and every lantern is lit again. Replay any mission to keep upgrading.' : '')
      $('endMain').textContent = last ? 'Back to camp' : 'Next mission'
      $('endMain').onclick = () => { if (last) openCamp(); else { picked = r.mi + 1; startMission(r.mi + 1) } }
    } else {
      $('endTitle').textContent = 'Squad knocked out'
      msg = `You keep the ${r.embers} embers you picked up. Buy an upgrade at camp and try again.`
      $('endMain').textContent = 'Try again'
      $('endMain').onclick = () => startMission(r.mi)
    }
    $('endMsg').textContent = msg
    persist()
    run.embers = 0
    setState('end'); updateBar()
  }

  function pause() { if (state !== 'play') return; setState('paused'); updateBar() }
  function resume() { if (state !== 'paused') return; setState('play'); last = performance.now() }

  $('startBtn').onclick = () => { beep(660, 0.1, 'triangle', 0.04); openCamp() }
  $('goBtn').onclick = () => startMission(picked)
  $('pauseBtn').onclick = () => (state === 'play' ? pause() : resume())
  $('resumeBtn').onclick = resume
  $('quitBtn').onclick = () => { save.embers += run.embers; persist(); openCamp() }
  $('endCamp').onclick = openCamp
  const syncAuto = () => { $('autoBtn').textContent = save.auto ? 'Auto aim on' : 'Auto aim off'; $('autoBtn').setAttribute('aria-pressed', String(save.auto)) }
  $('autoBtn').onclick = () => { save.auto = !save.auto; persist(); syncAuto() }
  const syncSound = () => { $('soundBtn').textContent = save.sound ? 'Sound' : 'Muted'; $('soundBtn').setAttribute('aria-pressed', String(save.sound)) }
  $('soundBtn').onclick = () => { save.sound = !save.sound; persist(); syncSound() }
  syncAuto(); syncSound()
  if (save.unlocked > 1 || save.embers > 0) $('startBtn').textContent = 'Continue'

  // Gamepad on menus: d-pad moves between buttons, A presses, B goes back.
  function padMenu(pad) {
    const o = overlays[state]; if (!o) return
    const btns = [...o.querySelectorAll('button:not(:disabled)')]
    if (!btns.length) return
    let i = btns.indexOf(document.activeElement)
    if (pad.down || pad.right) { btns[(i + 1) % btns.length].focus(); }
    if (pad.up || pad.left) { btns[(i - 1 + btns.length) % btns.length].focus() }
    if (pad.a) { (i >= 0 ? btns[i] : btns[0]).click() }
    if (pad.b || pad.start) { if (state === 'paused') resume() }
  }

  // ---------- Main loop ----------
  let last = performance.now(), timeScale = 1
  function frame(now) {
    requestAnimationFrame(frame)
    try { step(now) } catch (err) { console.error(err) }
  }
  function step(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now
    const pad = readPad()
    if (state === 'play' && run) {
      if (pad) { if (pad.a) queued.special = true; if (pad.y) queued.swap = true; if (pad.start) pause() }
      for (let k = 0; k < timeScale && state === 'play'; k++) update(dt, pad)
    } else if (pad) padMenu(pad)
    if (run) { drawWorld(); drawHud() } else drawIdle(now / 1000)
  }
  resize(); updateBar()
  requestAnimationFrame(frame)

  // Small hook for automated tests.
  window.__lg = { get state() { return state }, get run() { return run }, save: () => save, start: startMission, camp: openCamp, set speed(v) { timeScale = v } }
})()
