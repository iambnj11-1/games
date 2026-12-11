// Paperboy RPG: drawing, input, sound, saving and screens. The rules live in rules.js (window.PB).
;(() => {
  const { W, ROAD_L, ROAD_R, WALK_L, WALK_R, DAYS, UPGRADES } = PB
  const $ = id => document.getElementById(id)
  const cv = $('cv')
  const ctx = cv.getContext('2d')
  const stage = $('stage')

  // ---------- art ----------
  const IMG = {}
  const ART = {
    player: ['paperboy-red-bike', 'paperboy-red-shirt', 'paperboy-yellow-shirt', 'rider-boy-blue-shirt', 'rider-boy-blue-shirt-2', 'rider-boy-ginger', 'rider-boy-green-shirt', 'rider-boy-green-shirt-2', 'rider-boy-hoodie', 'rider-boy-tan-shirt', 'rider-girl-side-bag', 'rider-girl-two-bags', 'rider-girl-white-top'],
    houses: ['house-01', 'house-02', 'house-03', 'house-04', 'house-05', 'house-06', 'house-07', 'house-08', 'house-09'],
    hazards: ['dog-black-tan', 'dog-brown-white', 'dog-tan', 'sprinkler-01', 'sprinkler-02', 'sprinkler-03'],
    cars: ['sedan-green-01', 'sedan-green-02', 'sedan-teal', 'sedan-white', 'suv-white-01', 'suv-white-02', 'suv-white-03', 'suv-white-04'],
    props: ['mailbox-01', 'mailbox-02', 'mailbox-03', 'mailbox-04', 'mailbox-05', 'newspaper-01', 'newspaper-02', 'newspaper-small', 'hoa-sign-01', 'hoa-sign-02', 'hoa-sign-03', 'hoa-sign-warning', 'tree-01', 'tree-02', 'tree-03', 'tree-04', 'tree-05'],
    effects: ['glass-crack-01'],
    shop: UPGRADES.map(u => u.icon)
  }
  for (const [dir, names] of Object.entries(ART)) {
    for (const n of names) {
      const im = new Image()
      im.src = `sprites/${dir}/${n}.webp`
      IMG[n] = im
    }
  }
  const ready = im => im && im.complete && im.naturalWidth > 0
  const RIDERS = ART.player
  const DOGS = ['dog-black-tan', 'dog-brown-white', 'dog-tan']
  const SPRINKLERS = ['sprinkler-01', 'sprinkler-02', 'sprinkler-03']
  const HOA_SIGNS = ['hoa-sign-01', 'hoa-sign-02', 'hoa-sign-03', 'hoa-sign-warning']
  const SEDANS = ['sedan-green-01', 'sedan-teal', 'sedan-white', 'sedan-green-02']
  const SUVS = ['suv-white-01', 'suv-white-02', 'suv-white-03', 'suv-white-04']
  const TREES = ['tree-04', 'tree-05', 'tree-01', 'tree-02', 'tree-03']

  // ---------- save ----------
  const SAVE_KEY = 'pbrpg.save.v1'
  const save = { run: null, rider: 0, sound: true, guides: true, best: 0, weeks: 0 }
  try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')) } catch {}
  const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)) } catch {} }

  // ---------- view ----------
  let dpr = 1, cw = 0, ch = 0, k = 1, ox = 0, viewH = 560, bikeSY = 420
  function resize() {
    const r = stage.getBoundingClientRect()
    dpr = Math.min(2, window.devicePixelRatio || 1)
    cw = Math.max(1, r.width)
    ch = Math.max(1, r.height)
    cv.width = Math.round(cw * dpr)
    cv.height = Math.round(ch * dpr)
    // narrow (phone) screens show 600 of the 760-wide street and follow the bike sideways
    k = Math.min(Math.max(cw / W, Math.min(cw / 600, 1)), ch / 540)
    placeCam(true)
    viewH = ch / k
    bikeSY = viewH - Math.min(150, viewH * 0.24)
    if (sim) sim.ahead = Math.max(PB.TUNE.ahead, bikeSY + 90)
  }
  new ResizeObserver(resize).observe(stage)
  let camX = W / 2
  function placeCam(snap) {
    const half = cw / (2 * k)
    if (half * 2 >= W) { ox = (cw - W * k) / 2; return }
    const want = sim && mode !== 'title' ? PB.MID + (sim.bike.x - PB.MID) * 1.1 : W / 2
    camX = snap ? want : camX + (want - camX) * 0.08
    camX = Math.max(half, Math.min(W - half, camX))
    ox = cw / 2 - camX * k
  }
  const X = x => ox + x * k
  const Y = wy => (bikeSY - (wy - camDist)) * k
  let camDist = 0

  // ---------- sound ----------
  let ac = null
  function sfx(name) {
    if (!save.sound) return
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)()
      if (ac.state === 'suspended') ac.resume()
      const t = ac.currentTime
      const tone = (type, f0, f1, dur, vol, at = 0) => {
        const o = ac.createOscillator(), g = ac.createGain()
        o.type = type
        o.frequency.setValueAtTime(f0, t + at)
        if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + at + dur)
        g.gain.setValueAtTime(vol, t + at)
        g.gain.exponentialRampToValueAtTime(0.001, t + at + dur)
        o.connect(g); g.connect(ac.destination)
        o.start(t + at); o.stop(t + at + dur + 0.02)
      }
      const S = {
        throw: () => tone('triangle', 520, 260, 0.12, 0.06),
        jump: () => tone('square', 260, 620, 0.14, 0.05),
        hop: () => { tone('sine', 660, 0, 0.07, 0.06); tone('sine', 880, 0, 0.08, 0.06, 0.07) },
        mailbox: () => { tone('sine', 784, 0, 0.08, 0.09); tone('sine', 1175, 0, 0.14, 0.08, 0.08) },
        porch: () => { tone('triangle', 523, 0, 0.08, 0.08); tone('triangle', 659, 0, 0.12, 0.07, 0.07) },
        crash: () => tone('sawtooth', 220, 60, 0.3, 0.08),
        glass: () => { tone('square', 1800, 900, 0.09, 0.04); tone('square', 2400, 1200, 0.12, 0.03, 0.04) },
        bonk: () => tone('square', 240, 170, 0.14, 0.06),
        bark: () => { tone('square', 340, 200, 0.07, 0.06); tone('square', 320, 180, 0.08, 0.06, 0.12) },
        pickup: () => { tone('sine', 440, 880, 0.18, 0.08) },
        finish: () => { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, 0, 0.16, 0.07, i * 0.09)) },
        buy: () => { tone('sine', 440, 0, 0.07, 0.09); tone('sine', 554, 0, 0.07, 0.09, 0.07); tone('sine', 659, 0, 0.12, 0.09, 0.14) },
        pause: () => tone('sine', 420, 300, 0.12, 0.06),
        wreck: () => { tone('sawtooth', 300, 80, 0.6, 0.08) }
      }
      S[name] && S[name]()
    } catch {}
  }

  // ---------- state ----------
  let mode = 'title' // title | play | paused | shop | end
  let sim = null
  let floaters = [], particles = [], cracks = [], landed = []
  let time = 0

  function ensureRun() {
    if (!save.run || save.run.done || save.run.v !== 1) save.run = PB.newRun()
    return save.run
  }

  function beginDay() {
    const run = ensureRun()
    sim = PB.startDay(run)
    sim.ahead = Math.max(PB.TUNE.ahead, bikeSY + 90)
    camDist = 0
    floaters = []; particles = []; cracks = []; landed = []
    show(null)
    mode = 'play'
    held.clear()
    persist()
  }

  function show(id) {
    for (const o of ['titleO', 'shopO', 'pauseO', 'endO']) $(o).classList.toggle('hidden', o !== id)
    const btn = id && $(id).querySelector('[data-pad-default]')
    if (btn && !matchMedia('(hover: none)').matches) setTimeout(() => btn.focus({ preventScroll: true }), 30)
  }

  // ---------- title ----------
  function stars(n) { return '★'.repeat(n) + '☆'.repeat(3 - n) }
  function weekStrip(el, run) {
    el.innerHTML = DAYS.map((d, i) => {
      const r = run && run.results[i]
      const now = run && !run.done && run.day === i
      return `<div class="${now ? 'now' : ''}"><b>${d.short}</b>${r ? `<span class="st">${stars(r.stars)}</span>` : now ? 'Next' : '&nbsp;'}</div>`
    }).join('')
  }
  function openTitle() {
    mode = 'title'
    sim = null
    const run = save.run && !save.run.done ? save.run : null
    weekStrip($('titleWeek'), run)
    $('continueBtn').textContent = run && run.day > 0 ? `Continue: ${DAYS[run.day].name}` : 'Start Monday'
    $('newBtn').classList.toggle('hidden', !(run && run.day > 0))
    $('newBtn').textContent = 'New week'
    $('newBtn').dataset.sure = ''
    renderRiders()
    show('titleO')
    updateBar()
  }
  function renderRiders() {
    $('riders').innerHTML = RIDERS.map((n, i) => `<button class="rider" data-i="${i}" aria-pressed="${i === save.rider}" aria-label="Rider ${i + 1}"><img src="sprites/player/${n}.webp" alt="" /></button>`).join('')
  }
  $('riders').addEventListener('click', e => {
    const b = e.target.closest('.rider')
    if (!b) return
    save.rider = +b.dataset.i
    persist()
    for (const r of $('riders').children) r.setAttribute('aria-pressed', String(r === b))
  })
  $('continueBtn').addEventListener('click', () => {
    const run = ensureRun()
    if (run.day > 0) openShop(null)
    else beginDay()
  })
  $('newBtn').addEventListener('click', () => {
    const b = $('newBtn')
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Lose this week? Tap again'; return }
    save.run = PB.newRun()
    persist()
    beginDay()
  })

  // ---------- shop ----------
  function reportHtml(r) {
    return `<div><b>${r.delivered}/${r.houses}</b>Delivered</div><div><b>$${r.tips}</b>Tips</div><div><b>$${r.bonus}</b>Route bonus</div><div><b style="color:var(--gold)">${stars(r.stars)}</b>${r.windows ? `${r.windows} window${r.windows > 1 ? 's' : ''}` : 'No windows'}</div>`
  }
  function openShop(report) {
    mode = 'shop'
    sim = null
    const run = save.run
    const last = report || run.results[run.day - 1]
    $('shopTitle').textContent = last ? `${DAYS[last.day].name} done!` : 'Upgrade shop'
    $('report').innerHTML = last ? reportHtml(last) : ''
    $('report').classList.toggle('hidden', !last)
    $('nextBtn').textContent = `Start ${DAYS[run.day].name}`
    renderCards()
    show('shopO')
    updateBar()
  }
  function renderCards() {
    const run = save.run
    $('shopCash').textContent = `$${run.cash}`
    $('cards').innerHTML = UPGRADES.map(u => {
      const lv = run.lv[u.key]
      const max = lv >= u.max
      const cost = PB.upgradeCost(run, u.key)
      const can = PB.canBuy(run, u.key)
      return `<button class="card${max ? ' max' : ''}" data-k="${u.key}" ${can ? '' : 'disabled'}><img src="sprites/shop/${u.icon}.webp" alt="" /><b>${u.title}</b><small>${u.desc}</small><span class="lv">${'●'.repeat(lv)}${'○'.repeat(u.max - lv)}</span><span class="cost">${max ? 'MAX' : `$${cost}`}</span></button>`
    }).join('')
  }
  $('cards').addEventListener('click', e => {
    const b = e.target.closest('.card')
    if (!b || b.disabled) return
    if (PB.buy(save.run, b.dataset.k)) {
      sfx('buy')
      persist()
      renderCards()
      updateBar()
      const again = $('cards').querySelector(`[data-k="${b.dataset.k}"]`)
      ;(again && !again.disabled ? again : $('nextBtn')).focus({ preventScroll: true })
    }
  })
  $('nextBtn').addEventListener('click', beginDay)
  $('shopTitleBtn').addEventListener('click', openTitle)

  // ---------- pause / end ----------
  function pause() {
    if (mode !== 'play') return
    mode = 'paused'
    sfx('pause')
    $('guidesBtn').setAttribute('aria-pressed', String(save.guides))
    show('pauseO')
  }
  function resume() {
    if (mode !== 'paused') return
    mode = 'play'
    show(null)
    held.clear()
  }
  $('pauseBtn').addEventListener('click', () => (mode === 'play' ? pause() : mode === 'paused' ? resume() : null))
  $('resumeBtn').addEventListener('click', resume)
  $('restartBtn').addEventListener('click', beginDay)
  $('quitBtn').addEventListener('click', openTitle)
  $('guidesBtn').addEventListener('click', () => {
    save.guides = !save.guides
    persist()
    $('guidesBtn').setAttribute('aria-pressed', String(save.guides))
  })
  $('soundBtn').setAttribute('aria-pressed', String(save.sound))
  $('soundBtn').addEventListener('click', () => {
    save.sound = !save.sound
    persist()
    $('soundBtn').setAttribute('aria-pressed', String(save.sound))
  })
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })

  function endWrecked() {
    mode = 'end'
    sfx('wreck')
    $('endTitle').textContent = 'Bike wrecked!'
    $('endMsg').textContent = `You made it ${Math.round((sim.dist / sim.d.length) * 100)}% of ${sim.d.street} and delivered ${sim.delivered} of ${sim.d.houses}. Your tips and upgrades from before ${sim.d.name} are safe.`
    $('endReport').classList.add('hidden')
    $('endMain').textContent = `Retry ${sim.d.name}`
    $('endMain').onclick = beginDay
    show('endO')
  }
  function endDay() {
    const run = save.run
    const rep = PB.finishDay(run, sim)
    if (run.done) {
      save.weeks += 1
      const isBest = run.earned > save.best
      save.best = Math.max(save.best, run.earned)
      persist()
      mode = 'end'
      const totalStars = run.results.reduce((a, r) => a + (r ? r.stars : 0), 0)
      $('endTitle').textContent = 'Route legend! Week complete'
      $('endMsg').textContent = `You earned $${run.earned} in tips this week with ${totalStars} of 15 stars.${isBest ? ' New best week!' : ` Best week: $${save.best}.`}`
      $('endReport').innerHTML = reportHtml(rep)
      $('endReport').classList.remove('hidden')
      $('endMain').textContent = 'New week'
      $('endMain').onclick = () => { save.run = PB.newRun(); persist(); beginDay() }
      show('endO')
    } else {
      persist()
      openShop(rep)
    }
  }
  $('endTitleBtn').addEventListener('click', openTitle)

  // ---------- HUD bar ----------
  let barKey = ''
  function updateBar() {
    const run = save.run
    const dayIdx = sim ? sim.dayIdx : run && !run.done ? run.day : 0
    const cash = sim ? sim.cash : run ? run.cash : PB.TUNE.startCash
    const hp = sim ? sim.hp : null
    const maxHp = sim ? sim.cs.maxHp : run ? PB.stats(run.lv, dayIdx).maxHp : 4
    const papers = sim ? sim.papers : run ? PB.stats(run.lv, dayIdx).maxPapers : PB.stats({ bag: 0 }, 0).maxPapers
    const key = [dayIdx, cash, hp, maxHp, papers, mode].join('|')
    if (key === barKey) return
    barKey = key
    const d = DAYS[Math.min(dayIdx, DAYS.length - 1)]
    $('dayName').textContent = cw < 420 ? `${d.short} · ${d.street}` : `${d.name} · ${d.street}`
    $('cash').textContent = `$${cash}`
    const h = hp == null ? maxHp : hp
    $('hp').textContent = '♥'.repeat(h) + '♡'.repeat(Math.max(0, maxHp - h))
    $('papers').textContent = papers
    $('pauseBtn').classList.toggle('hidden', !(mode === 'play' || mode === 'paused'))
  }

  // ---------- input ----------
  const held = new Set()
  const press = { L: false, R: false, hop: false }
  let mouse = { x: 0, active: false }
  let drag = null // touch steering
  const isTyping = e => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')
  addEventListener('keydown', e => {
    if (isTyping(e)) return
    const c = e.code
    if (mode === 'play') {
      if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(c)) e.preventDefault()
      if (c === 'Escape' || c === 'KeyP') { pause(); return }
      if (c === 'KeyG') { save.guides = !save.guides; persist(); return }
      if (!e.repeat) {
        if (c === 'Space') press.hop = true
        if (c === 'ArrowLeft' || c === 'KeyQ' || c === 'KeyJ') press.L = true
        if (c === 'ArrowRight' || c === 'KeyE' || c === 'KeyL') press.R = true
      }
      if (['KeyA', 'KeyD'].includes(c)) mouse.active = false
      held.add(c)
    } else if (mode === 'paused' && (c === 'Escape' || c === 'KeyP') && !e.repeat) {
      e.preventDefault()
      resume()
    }
  })
  addEventListener('keyup', e => held.delete(e.code))
  addEventListener('blur', () => held.clear())

  const toWorldX = clientX => (clientX - cv.getBoundingClientRect().left - ox) / k
  cv.addEventListener('pointerdown', e => {
    if (mode !== 'play') return
    if (e.pointerType === 'mouse') {
      if (e.button === 0) press.L = true
      if (e.button === 2) press.R = true
      return
    }
    document.body.classList.add('touch')
    if (!drag) {
      cv.setPointerCapture(e.pointerId)
      drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, bx: sim.bike.x, x: e.clientX, y: e.clientY }
    }
  })
  cv.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') { mouse.x = toWorldX(e.clientX); mouse.active = true; return }
    if (drag && drag.id === e.pointerId) { drag.x = e.clientX; drag.y = e.clientY }
  })
  const endDrag = e => { if (drag && drag.id === e.pointerId) drag = null }
  cv.addEventListener('pointerup', endDrag)
  cv.addEventListener('pointercancel', endDrag)
  cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') mouse.active = false })
  cv.addEventListener('contextmenu', e => e.preventDefault())
  if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch')
  addEventListener('touchstart', () => document.body.classList.add('touch'), { passive: true, once: true })

  for (const [id, what] of [['tL', 'L'], ['tR', 'R'], ['tHop', 'hop']]) {
    const b = $(id)
    b.addEventListener('pointerdown', e => { e.preventDefault(); if (mode === 'play') press[what] = true; b.classList.add('down') })
    const up = () => b.classList.remove('down')
    b.addEventListener('pointerup', up)
    b.addEventListener('pointercancel', up)
    b.addEventListener('pointerleave', up)
  }

  let padPrev = []
  let padSeen = false
  function readPad() {
    const gp = window.Pad && window.Pad.read ? window.Pad.read() : [...(navigator.getGamepads?.() || [])].find(p => p && p.connected)
    if (!gp) return null
    padSeen = true
    const btn = i => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.4))
    const hit = i => btn(i) && !padPrev[i]
    const dz = v => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82)
    const dpx = (btn(15) ? 1 : 0) - (btn(14) ? 1 : 0)
    const dpy = (btn(13) ? 1 : 0) - (btn(12) ? 1 : 0)
    const out = {
      x: Math.max(-1, Math.min(1, dz(gp.axes[0] || 0) + dpx)),
      y: Math.max(-1, Math.min(1, dz(gp.axes[1] || 0) + dpy)),
      hop: hit(0) || hit(3), L: hit(2) || hit(4) || hit(6), R: hit(1) || hit(5) || hit(7)
    }
    padPrev = gp.buttons.map((b, i) => btn(i))
    return out
  }

  function gatherInput() {
    const inp = { steer: 0, targetX: null, pedal: 0, throwL: press.L, throwR: press.R, hop: press.hop }
    press.L = press.R = press.hop = false
    const kx = (held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0)
    const ky = (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0)
    const pad = readPad()
    if (pad) {
      if (pad.hop) inp.hop = true
      if (pad.L) inp.throwL = true
      if (pad.R) inp.throwR = true
    }
    if (pad && (pad.x || pad.y)) { inp.steer = pad.x; inp.pedal = -pad.y; mouse.active = false }
    else if (kx || ky) { inp.steer = kx; inp.pedal = ky }
    if (!inp.steer) {
      if (drag) {
        inp.targetX = drag.bx + ((drag.x - drag.x0) / k) * 1.25
        inp.pedal = Math.max(-1, Math.min(1, (drag.y0 - drag.y) / 60))
      } else if (mouse.active) inp.targetX = mouse.x
    }
    return inp
  }

  // ---------- effects from rule events ----------
  function handleEvents() {
    for (const e of sim.events) {
      if (e.type === 'sfx') sfx(e.name)
      else if (e.type === 'float') floaters.push({ x: e.x, y: e.y, text: e.text, color: e.color, age: 0 })
      else if (e.type === 'burst') {
        for (let i = 0; i < e.n; i++) {
          const a = (Math.PI * 2 * i) / e.n + Math.random() * 0.5, sp = 45 + Math.random() * 85
          particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color: e.color, age: 0, dur: 0.35 + Math.random() * 0.2 })
        }
      } else if (e.type === 'glass') cracks.push({ x: e.x, y: e.y, r: Math.random() * 6 })
      else if (e.type === 'land') { landed.push({ x: e.x, y: e.y, r: Math.random() * 6, age: 0 }); if (landed.length > 30) landed.shift() }
    }
    sim.events.length = 0
  }

  // ---------- drawing helpers ----------
  // Draw a sprite with its bottom centre at world (x, wy), h tall in world units (or w wide).
  function spr(name, x, wy, opts) {
    const im = IMG[name]
    if (!ready(im)) return false
    let dh, dw
    if (opts.w) { dw = opts.w * k; dh = (im.naturalHeight / im.naturalWidth) * dw } else { dh = opts.h * k; dw = (im.naturalWidth / im.naturalHeight) * dh }
    ctx.save()
    ctx.translate(X(x), Y(wy) - (opts.lift || 0) * k)
    if (opts.rot) ctx.rotate(opts.rot)
    if (opts.flip) ctx.scale(-1, 1)
    if (opts.alpha != null) ctx.globalAlpha *= opts.alpha
    ctx.drawImage(im, -dw / 2, opts.center ? -dh / 2 : -dh, dw, dh)
    ctx.restore()
    return true
  }
  function shadow(x, wy, rx, ry, a = 0.28) {
    ctx.fillStyle = `rgba(15, 23, 42, ${a})`
    ctx.beginPath()
    ctx.ellipse(X(x), Y(wy), rx * k, ry * k, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  function rrect(x, y, w, h, r) {
    ctx.beginPath()
    ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h)
  }
  const onScreen = wy => wy > camDist - bikeSY - 200 && wy < camDist + (viewH - bikeSY) + bikeSY + 400

  function drawGround() {
    const top = camDist + bikeSY + 40
    const bottom = camDist - (viewH - bikeSY) - 40
    // lawn with mowing stripes
    ctx.fillStyle = '#4d8a3e'
    ctx.fillRect(0, 0, cw, ch)
    const band = 64
    ctx.fillStyle = '#558f44'
    for (let y = Math.floor(bottom / band) * band; y < top; y += band * 2) ctx.fillRect(0, Y(y + band), cw, band * k + 1)
    // sidewalks
    for (const [a, b] of [[WALK_L, ROAD_L], [ROAD_R, WALK_R]]) {
      ctx.fillStyle = '#cbd5e1'
      ctx.fillRect(X(a), 0, (b - a) * k, ch)
      ctx.strokeStyle = 'rgba(100, 116, 139, .55)'
      ctx.lineWidth = Math.max(1, 1.5 * k)
      ctx.beginPath()
      for (let y = Math.floor(bottom / 64) * 64; y < top; y += 64) { ctx.moveTo(X(a), Y(y)); ctx.lineTo(X(b), Y(y)) }
      ctx.stroke()
    }
    // road
    ctx.fillStyle = '#475569'
    ctx.fillRect(X(ROAD_L), 0, (ROAD_R - ROAD_L) * k, ch)
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(X(ROAD_L) - 2 * k, 0, 4 * k, ch)
    ctx.fillRect(X(ROAD_R) - 2 * k, 0, 4 * k, ch)
    ctx.fillStyle = '#facc15'
    for (let y = Math.floor(bottom / 80) * 80; y < top; y += 80) ctx.fillRect(X(PB.MID) - 3 * k, Y(y + 40), 6 * k, 40 * k)
  }

  function drawDriveways() {
    for (const h of sim.houses) {
      if (!onScreen(h.y)) continue
      const off = h.car ? h.car.offset : (h.i % 2 === 0 ? -1 : 1) * PB.LOT.carOffset
      const x0 = h.side === 'L' ? 90 : WALK_R
      const x1 = h.side === 'L' ? WALK_L : W - 90
      ctx.fillStyle = '#94a3b8'
      ctx.fillRect(X(x0), Y(h.y + off + 20), (x1 - x0) * k, 40 * k)
      ctx.fillStyle = 'rgba(71, 85, 105, .35)'
      ctx.fillRect(X(x0), Y(h.y + off + 20), (x1 - x0) * k, 3 * k)
    }
  }

  function drawFinish() {
    const y = sim.d.length
    if (!onScreen(y)) return
    const sq = 16
    for (let i = 0; i < (ROAD_R - ROAD_L) / sq; i++) {
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = (i + j) % 2 ? '#0f172a' : '#f8fafc'
        ctx.fillRect(X(ROAD_L + i * sq), Y(y + (j + 1) * sq), sq * k + 0.5, sq * k + 0.5)
      }
    }
    ctx.fillStyle = '#facc15'
    ctx.font = `900 ${Math.round(26 * k)}px Inter, system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.fillText('FINISH', X(PB.MID), Y(y + 48))
  }

  function drawPorch(h) {
    const r = PB.porchRect(h)
    const x = X(r.x0), y = Y(r.y1), w = (r.x1 - r.x0) * k, hh = (r.y1 - r.y0) * k
    if (h.delivered) {
      ctx.fillStyle = 'rgba(74, 222, 128, .28)'
      rrect(x, y, w, hh, 6 * k); ctx.fill()
      spr('newspaper-small', (r.x0 + r.x1) / 2, h.y - 6, { w: 26, rot: h.side === 'L' ? -0.3 : 0.3 })
    } else if (save.guides) {
      ctx.fillStyle = h.vip ? 'rgba(251, 191, 36, .22)' : 'rgba(250, 204, 21, .14)'
      rrect(x, y, w, hh, 6 * k); ctx.fill()
      ctx.setLineDash([5 * k, 4 * k])
      ctx.strokeStyle = h.vip ? '#fbbf24' : 'rgba(250, 204, 21, .8)'
      ctx.lineWidth = 2 * k
      ctx.stroke()
      ctx.setLineDash([])
    }
  }

  function drawHouse(h) {
    const cx = h.side === 'L' ? 62 : W - 62
    spr(ART.houses[h.art], cx, h.y - 64, { w: 168, flip: h.side === 'L' })
    for (const c of cracks) if (Math.abs(c.y - h.y) < 70 && (h.side === 'L' ? c.x < 130 : c.x > W - 130)) spr('glass-crack-01', c.x, c.y - 16, { w: 36, rot: c.r, center: true, alpha: 0.9 })
    if (h.vip && !h.delivered) {
      ctx.fillStyle = '#fbbf24'
      ctx.font = `900 ${Math.round(20 * k)}px system-ui`
      ctx.textAlign = 'center'
      ctx.fillText('★', X(cx), Y(h.y + 96) + Math.sin(time * 4) * 3 * k)
    }
  }

  function drawMailbox(h) {
    const m = PB.mailbox(h)
    shadow(m.x, m.y - 10, 14, 5)
    spr(ART.props[h.mailArt], m.x, m.y - 12, { h: 46, flip: h.side === 'R' })
    if (h.delivered) {
      ctx.fillStyle = '#4ade80'
      ctx.font = `900 ${Math.round(16 * k)}px system-ui`
      ctx.textAlign = 'center'
      ctx.fillText('✓', X(m.x), Y(m.y + 40))
    }
  }

  function drawCar(h) {
    const c = h.car
    const p = PB.parkedCar(h)
    const sh = c.shake ? Math.sin(time * 60) * c.shake * 3 : 0
    shadow(p.x, p.y - 16, 36, 9)
    spr(SEDANS[c.art], p.x + sh, p.y - 22, { w: 78, flip: h.side === 'L' })
  }

  function drawDoghouse(sc) {
    const x = X(sc.x), y = Y(sc.y)
    const sh = sc.shake ? Math.sin(time * 50) * sc.shake * 2.5 * k : 0
    shadow(sc.x, sc.y - 4, 22, 6)
    ctx.save()
    ctx.translate(x + sh, y)
    ctx.fillStyle = '#b45309'
    ctx.fillRect(-16 * k, -24 * k, 32 * k, 24 * k)
    ctx.fillStyle = '#7f1d1d'
    ctx.beginPath(); ctx.moveTo(-20 * k, -22 * k); ctx.lineTo(0, -38 * k); ctx.lineTo(20 * k, -22 * k); ctx.closePath(); ctx.fill()
    ctx.fillStyle = '#1c1917'
    ctx.beginPath(); ctx.arc(0, -8 * k, 7 * k, Math.PI, 0); ctx.fillRect(-7 * k, -8 * k, 14 * k, 8 * k); ctx.fill()
    ctx.restore()
  }

  function drawCrowd(sc) {
    const x = X(sc.x), y = Y(sc.y) - Math.abs(Math.sin(time * 6 + sc.phase)) * 5 * k
    const shirts = ['#ef4444', '#38bdf8', '#f59e0b', '#a855f7', '#ec4899', '#22c55e']
    shadow(sc.x, sc.y - 2, 9, 4)
    ctx.fillStyle = shirts[sc.shirt]
    rrect(x - 7 * k, y - 22 * k, 14 * k, 16 * k, 4 * k); ctx.fill()
    ctx.fillStyle = '#8d5a3b'
    ctx.beginPath(); ctx.arc(x, y - 27 * k, 6 * k, 0, Math.PI * 2); ctx.fill()
  }

  function drawTrash(tc) {
    const x = X(tc.x), y = Y(tc.y)
    ctx.save()
    ctx.translate(x, y)
    if (tc.spilled) {
      ctx.rotate(tc.rot)
      ctx.fillStyle = '#64748b'
      rrect(-14 * k, -9 * k, 28 * k, 18 * k, 4 * k); ctx.fill()
      const colors = ['#f8fafc', '#475569', '#dc2626', '#22c55e', '#fde047']
      for (let i = 0; i < 6; i++) { ctx.fillStyle = colors[i % 5]; ctx.fillRect((10 + i * 5) * k, (-8 + ((i * 7) % 16)) * k, 5 * k, 4 * k) }
    } else {
      ctx.fillStyle = 'rgba(15,23,42,.3)'
      ctx.beginPath(); ctx.ellipse(0, 0, 13 * k, 5 * k, 0, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#64748b'
      rrect(-11 * k, -30 * k, 22 * k, 30 * k, 3 * k); ctx.fill()
      ctx.fillStyle = '#334155'
      rrect(-13 * k, -34 * k, 26 * k, 6 * k, 3 * k); ctx.fill()
    }
    ctx.restore()
  }

  function drawRamp(rm) {
    const x = X(rm.x), y = Y(rm.y)
    ctx.fillStyle = '#92400e'
    ctx.beginPath()
    ctx.moveTo(x - rm.w / 2 * k, y + rm.h / 2 * k)
    ctx.lineTo(x - rm.w / 2.6 * k, y - rm.h / 2 * k)
    ctx.lineTo(x + rm.w / 2.6 * k, y - rm.h / 2 * k)
    ctx.lineTo(x + rm.w / 2 * k, y + rm.h / 2 * k)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#b45309'
    ctx.fillRect(x - rm.w / 2.6 * k, y - rm.h / 2 * k, rm.w / 1.3 * k, 6 * k)
  }

  function drawBundle(bd) {
    const bob = Math.sin(time * 4) * 3
    ctx.strokeStyle = 'rgba(250, 204, 21, .8)'
    ctx.lineWidth = 2.5 * k
    ctx.beginPath(); ctx.ellipse(X(bd.x), Y(bd.y - 4), 28 * k, 11 * k, 0, 0, Math.PI * 2); ctx.stroke()
    spr('newspaper-02', bd.x, bd.y - 6, { w: 44, lift: bob })
    spr('newspaper-01', bd.x + 3, bd.y - 2, { w: 40, lift: bob + 12 })
  }

  function drawHazard(hz) {
    if (hz.kind === 'dog') {
      shadow(hz.x, hz.y - 4, 22, 6)
      const flip = hz.vx < -5 || (Math.abs(hz.vx) <= 5 && hz.side === 'R')
      const hopY = hz.chasing ? Math.abs(Math.sin(time * 16)) * 4 : 0
      spr(DOGS[hz.art], hz.x, hz.y - 8, { w: 58, flip, lift: hopY, rot: hz.stunned ? hz.spin : 0, alpha: hz.distracted > 0 ? 0.75 : 1 })
      if (hz.chasing && !hz.stunned) {
        ctx.fillStyle = '#fbbf24'
        ctx.font = `800 ${Math.round(13 * k)}px system-ui`
        ctx.textAlign = 'center'
        ctx.fillText('WOOF!', X(hz.x), Y(hz.y + 52))
      }
    } else if (hz.kind === 'sprinkler') {
      shadow(hz.x, hz.y - 4, 18, 6)
      spr(SPRINKLERS[hz.art], hz.x, hz.y - 10, { h: 44 })
      if (hz.off <= 0) {
        ctx.strokeStyle = 'rgba(125, 211, 252, .75)'
        ctx.lineWidth = 2 * k
        for (let i = 0; i < 3; i++) {
          const a = hz.spin + i * 2.1
          ctx.beginPath()
          ctx.arc(X(hz.x), Y(hz.y + 18), hz.r * k, a, a + 0.6)
          ctx.stroke()
        }
      }
    } else if (hz.kind === 'hoa') {
      shadow(hz.x, hz.y - 4, 16, 5)
      spr(HOA_SIGNS[hz.art], hz.x, hz.y - 10, { h: 58 })
    } else if (hz.kind === 'suv') {
      const sh = hz.shake ? Math.sin(time * 60) * hz.shake * 3 : 0
      shadow(hz.x, hz.y - 16, 42, 10)
      spr(SUVS[hz.art], hz.x + sh, hz.y - 24, { w: 88, flip: hz.side === 'L' })
    }
  }

  function drawBike() {
    const b = sim.bike
    const wy = camDist - 16
    if (save.guides && mode === 'play') {
      ctx.strokeStyle = 'rgba(248, 250, 252, .22)'
      ctx.setLineDash([6 * k, 6 * k])
      ctx.lineWidth = 1.5 * k
      ctx.beginPath(); ctx.ellipse(X(b.x), Y(camDist + 6), sim.cs.throwRange * k, sim.cs.throwRange * 0.75 * k, 0, 0, Math.PI * 2); ctx.stroke()
      ctx.setLineDash([])
    }
    shadow(b.x, wy, 26 - Math.min(10, b.z / 8), 8 - Math.min(3, b.z / 20))
    if (b.invuln > 0 && Math.floor(time * 14) % 2 === 0) return
    const squash = 1 - b.land * 0.08
    const facing = b.throwAnim > 0 ? b.throwDir < 0 : b.vx < -60
    const rot = b.lean * 0.5 + (b.wheelie > 0 ? -0.12 : 0) + (b.wobble > 0 ? Math.sin(time * 40) * 0.08 * b.wobble : 0)
    const im = IMG[RIDERS[save.rider]] || IMG[RIDERS[0]]
    if (!ready(im)) return
    const h = 80 * squash
    const w = (im.naturalWidth / im.naturalHeight) * 80
    ctx.save()
    ctx.translate(X(b.x), Y(wy) - b.z * k)
    ctx.rotate(rot)
    if (facing) ctx.scale(-1, 1)
    ctx.drawImage(im, (-w / 2) * k, -h * k, w * k, h * k)
    ctx.restore()
    if (b.throwAnim > 0) {
      // stand-in throw pose: an arm swing arc on the throwing side
      ctx.strokeStyle = 'rgba(255,255,255,.7)'
      ctx.lineWidth = 3 * k
      ctx.beginPath()
      const t = 1 - b.throwAnim / 0.28
      ctx.arc(X(b.x), Y(wy + 48) - b.z * k, 26 * k, b.throwDir < 0 ? Math.PI + 0.4 - t : -0.4 + t, b.throwDir < 0 ? Math.PI + 1.2 - t : 0.4 + t)
      ctx.stroke()
    }
  }

  function drawPapers() {
    for (const p of sim.paperList) {
      const prog = Math.min(1, p.traveled / p.max)
      const lift = Math.sin(prog * Math.PI) * 22 + 18
      shadow(p.x, p.y, 9, 3, 0.2)
      spr('newspaper-small', p.x, p.y, { w: 26, rot: p.spin, center: true, lift })
    }
    for (const l of landed) spr('newspaper-small', l.x, l.y, { w: 22, rot: l.r, center: true, alpha: 0.85 })
  }

  function drawFx(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      p.age += dt
      p.x += p.vx * dt
      p.y -= p.vy * dt
      if (p.age >= p.dur) { particles.splice(i, 1); continue }
      ctx.globalAlpha = 1 - p.age / p.dur
      ctx.fillStyle = p.color
      ctx.fillRect(X(p.x) - 2.5 * k, Y(p.y) - 2.5 * k, 5 * k, 5 * k)
    }
    ctx.globalAlpha = 1
    ctx.textAlign = 'center'
    ctx.font = `800 ${Math.max(11, Math.round(15 * k))}px Inter, system-ui, sans-serif`
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i]
      f.age += dt
      if (f.age > 1.1) { floaters.splice(i, 1); continue }
      const x = Math.max(70, Math.min(cw - 70, X(f.x)))
      const y = Y(f.y) - (40 + f.age * 34) * k
      ctx.globalAlpha = Math.min(1, (1.1 - f.age) * 3)
      ctx.lineWidth = 3
      ctx.strokeStyle = 'rgba(15, 23, 42, .85)'
      ctx.strokeText(f.text, x, y)
      ctx.fillStyle = f.color
      ctx.fillText(f.text, x, y)
    }
    ctx.globalAlpha = 1
  }

  function drawHud() {
    const w = Math.min(cw - 24, 320)
    const x = (cw - w) / 2, y = 10
    ctx.fillStyle = 'rgba(15, 23, 42, .78)'
    rrect(x - 8, y - 4, w + 16, 40, 10); ctx.fill()
    ctx.fillStyle = 'rgba(148, 163, 184, .3)'
    rrect(x, y + 2, w, 10, 5); ctx.fill()
    ctx.fillStyle = '#facc15'
    rrect(x, y + 2, Math.max(10, w * Math.min(1, sim.dist / sim.d.length)), 10, 5); ctx.fill()
    ctx.fillStyle = '#e2e8f0'
    ctx.font = '700 12px Inter, system-ui, sans-serif'
    ctx.textAlign = 'center'
    const streak = sim.streak >= 2 ? `  ·  Streak x${sim.streak}` : ''
    ctx.fillText(`Delivered ${sim.delivered}/${sim.d.houses}${streak}`, cw / 2, y + 29)
    if (sim.papers === 0) {
      ctx.fillStyle = '#f87171'
      ctx.fillText('Out of papers! Grab a bundle', cw / 2, y + 50)
    }
  }

  function draw(dt) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    if (!sim) { drawIdle(dt); return }
    drawGround()
    drawDriveways()
    drawFinish()
    for (const h of sim.houses) if (onScreen(h.y)) drawPorch(h)
    for (const rm of sim.ramps) if (onScreen(rm.y)) drawRamp(rm)
    // things that stand up, far ones first
    const list = []
    for (const h of sim.houses) {
      if (!onScreen(h.y)) continue
      list.push([h.y + 40, () => drawHouse(h)])
      list.push([h.y, () => drawMailbox(h)])
      if (h.car) list.push([PB.parkedCar(h).y, () => drawCar(h)])
    }
    for (const sc of sim.scenery) {
      if (!onScreen(sc.y)) continue
      if (sc.kind === 'doghouse') list.push([sc.y, () => drawDoghouse(sc)])
      else if (sc.kind === 'crowd') list.push([sc.y, () => drawCrowd(sc)])
      else if (sc.kind === 'tree') list.push([sc.y, () => { shadow(sc.x, sc.y - 4, 34 * sc.scale, 10 * sc.scale); spr(TREES[sc.art], sc.x, sc.y - 8, { w: 88 * sc.scale }) }])
      else list.push([sc.y, () => { shadow(sc.x, sc.y - 4, 20 * sc.scale, 6 * sc.scale); spr(TREES[(sc.art + 1) % 2], sc.x, sc.y - 6, { w: 52 * sc.scale }) }])
    }
    for (const tc of sim.trashcans) if (onScreen(tc.y)) list.push([tc.y, () => drawTrash(tc)])
    for (const bd of sim.bundles) if (!bd.got && onScreen(bd.y)) list.push([bd.y, () => drawBundle(bd)])
    for (const hz of sim.hazards) list.push([hz.y, () => drawHazard(hz)])
    list.push([camDist - 16, drawBike])
    list.sort((a, b) => b[0] - a[0])
    for (const [, fn] of list) fn()
    drawPapers()
    drawFx(dt)
    drawHud()
  }

  // Title backdrop: a slow scrolling street.
  let idle = null
  let idleDist = 300
  function drawIdle(dt) {
    if (!idle) {
      const run = PB.newRun()
      idle = PB.startDay(run, 7)
      idle.ahead = 99999
    }
    sim = idle
    idleDist = 300 + ((idleDist - 300 + 70 * dt) % 4000)
    camDist = idleDist
    idle.dist = camDist
    idle.bike.x = PB.MID + Math.sin(time * 0.6) * 60
    drawGround()
    drawDriveways()
    const list = []
    for (const h of idle.houses) {
      if (!onScreen(h.y)) continue
      list.push([h.y + 40, () => drawHouse(h)])
      list.push([h.y, () => drawMailbox(h)])
      if (h.car) list.push([PB.parkedCar(h).y, () => drawCar(h)])
    }
    for (const sc of idle.scenery) if (sc.kind === 'tree' && onScreen(sc.y)) list.push([sc.y, () => spr(TREES[sc.art], sc.x, sc.y - 8, { w: 88 * sc.scale })])
    list.push([camDist - 16, drawBike])
    list.sort((a, b) => b[0] - a[0])
    for (const [, fn] of list) fn()
    sim = null
  }

  // ---------- loop ----------
  const STEP = 1 / 60
  let last = performance.now(), acc = 0
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    time += dt
    if (mode === 'play' && sim) {
      acc += dt
      while (acc >= STEP && mode === 'play') {
        acc -= STEP
        PB.step(sim, gatherInput(), STEP)
        handleEvents()
        if (sim.wrecked) { endWrecked(); break }
        if (sim.done) { endDay(); break }
      }
      camDist = sim ? sim.dist : 0
    } else {
      acc = 0
      if (mode !== 'play') readPad() // keep button edges current; menus use the shared gamepad.js ring
    }
    placeCam(false)
    document.body.classList.toggle('playing', mode === 'play' || mode === 'paused')
    draw(mode === 'play' ? dt : 0)
    updateBar()
    requestAnimationFrame(frame)
  }

  // test hook for bots / screenshots
  window.__pb = {
    get sim() { return sim }, get mode() { return mode }, save,
    begin: beginDay,
    setDay(d) { ensureRun().day = d; persist() },
    give(c) { ensureRun().cash += c; persist() }
  }

  resize()
  openTitle()
  requestAnimationFrame(frame)
})()
