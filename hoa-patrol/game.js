// HOA Violation Patrol: drawing, input, sound, saving. Rules live in rules.js.
;(() => {
  const { W, H, TOWERS, ENEMIES, MAPS, RULES } = HOA
  const $ = id => document.getElementById(id)
  const cv = $('cv')
  const ctx = cv.getContext('2d')
  const stage = $('stage')

  // ---------- art ----------
  const IMG = {}
  const SPRITES = {
    hero: ['hero-hurt', 'hero-idle-clipboard', 'hero-point', 'hero-proud', 'hero-stand', 'hero-walk1', 'hero-walk2', 'hero-whistle1', 'hero-whistle2', 'hero-win'],
    enemies: ['flamingo-dazed', 'flamingo-down', 'flamingo-tumble', 'flamingo-walk1', 'flamingo-walk2', 'flamingo-idle', 'flamingo-lawn-walk1', 'flamingo-lawn-walk2', 'hedge-dazed', 'hedge-down', 'hedge-walk1', 'hedge-walk2', 'trailer-vintage', 'trimmings-pile1', 'trimmings-pile2', 'truck-moving', 'truck-moving-open', 'turkey-inflatable'],
    towers: ['citation', 'citation-lv2', 'sprinkler', 'speedbump-t1', 'speedbump-t2', 'paint-swatch', 'paint-swatch-lv2'],
    effects: ['ticket1', 'ticket2', 'violation-stamp', 'arrow-single-file', 'water-stream', 'hit-burst', 'star-gold', 'star-white'],
    icons: ['coins', 'heart', 'timer', 'lightning', 'upgrade', 'approved'],
    props: ['birdbath', 'flower-bed', 'sign-for-sale', 'trash-bin', 'hose-reel', 'dirt-patch', 'bush-round'],
    ui: ['logo', 'banner-win', 'banner-wave', 'banner-lose']
  }
  for (const [dir, names] of Object.entries(SPRITES)) {
    for (const n of names) {
      const im = new Image()
      im.src = `sprites/${dir}/${n}.webp`
      IMG[n] = im
    }
  }
  const MAP_IMG = MAPS.map((m, i) => { const im = new Image(); im.src = `maps/map${i + 1}.webp`; return im })
  const ready = im => im && im.complete && im.naturalWidth > 0

  // Draw a sprite standing on (x, y): bottom-centre anchor, given height (or width when w is set).
  function sprite(name, x, y, h, opts = {}) {
    const im = IMG[name]
    if (!ready(im)) return false
    let dh = h
    let dw = (im.naturalWidth / im.naturalHeight) * h
    if (opts.w) { dw = opts.w; dh = (im.naturalHeight / im.naturalWidth) * opts.w }
    ctx.save()
    ctx.translate(x, y)
    if (opts.rot) ctx.rotate(opts.rot)
    if (opts.flip) ctx.scale(-1, 1)
    if (opts.flipY) ctx.scale(1, -1)
    if (opts.alpha != null) ctx.globalAlpha *= opts.alpha
    ctx.drawImage(im, -dw / 2, opts.center ? -dh / 2 : -dh, dw, dh)
    ctx.restore()
    return true
  }

  // Tower art per tier, and which way each enemy sprite faces in the art (1 = right).
  const TOWER_ART = { citation: ['citation', 'citation-lv2'], sprinkler: ['sprinkler', 'sprinkler'], speedbump: ['speedbump-t1', 'speedbump-t2'], swatch: ['paint-swatch', 'paint-swatch-lv2'] }
  const ENEMY_ART = {
    flamingo: { frames: ['flamingo-walk1', 'flamingo-walk2'], h: 60, face: -1, dazed: 'flamingo-dazed', tumble: 'flamingo-tumble', down: 'flamingo-down' },
    lawnFlamingo: { frames: ['flamingo-lawn-walk1', 'flamingo-lawn-walk2'], h: 62, face: -1, down: 'flamingo-down' },
    hedge: { frames: ['hedge-walk1', 'hedge-walk2'], h: 48, face: 1, dazed: 'hedge-dazed', down: 'hedge-down' },
    trimming: { frames: ['trimmings-pile1', 'trimmings-pile2'], w: 40, face: 1 },
    trailer: { frames: ['trailer-vintage'], w: 94, face: -1 },
    turkey: { frames: ['turkey-inflatable'], h: 64, face: 1, bob: true },
    truck: { frames: ['truck-moving'], w: 120, face: 1, down: 'truck-moving-open' }
  }

  // ---------- save ----------
  const SAVE_KEY = 'hoa.save.v1'
  let save = { unlocked: 1, best: [0, 0, 0], stars: [0, 0, 0], sound: true }
  try { save = { ...save, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') } } catch {}
  const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)) } catch {} }

  // ---------- sound (synth, no files) ----------
  let ac = null
  let noise = null
  function audio() {
    if (!save.sound) return null
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    if (!ac) ac = new AC()
    if (ac.state === 'suspended') ac.resume()
    if (!noise) {
      const len = Math.floor(ac.sampleRate * 0.2)
      noise = ac.createBuffer(1, len, ac.sampleRate)
      const d = noise.getChannelData(0)
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    }
    return ac
  }
  function tone(type, f1, f2, dur, vol, delay = 0) {
    const a = audio()
    if (!a) return
    const t = a.currentTime + delay
    const o = a.createOscillator()
    const gn = a.createGain()
    o.type = type
    o.frequency.setValueAtTime(f1, t)
    o.frequency.exponentialRampToValueAtTime(f2, t + dur)
    gn.gain.setValueAtTime(vol, t)
    gn.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(gn).connect(a.destination)
    o.start(t)
    o.stop(t + dur + 0.01)
  }
  let sprinkCd = 0
  let stampCd = 0
  function sfx(kind) {
    const a = audio()
    if (!a) return
    const t = a.currentTime
    if (kind === 'whistle') {
      const o = a.createOscillator(); const l = a.createOscillator(); const lg = a.createGain(); const gn = a.createGain()
      o.type = 'sine'
      o.frequency.setValueAtTime(2250, t); o.frequency.exponentialRampToValueAtTime(2850, t + 0.08); o.frequency.exponentialRampToValueAtTime(2400, t + 0.28)
      l.frequency.setValueAtTime(34, t); lg.gain.setValueAtTime(110, t); l.connect(lg); lg.connect(o.frequency)
      gn.gain.setValueAtTime(0.001, t); gn.gain.linearRampToValueAtTime(0.1, t + 0.02); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.3)
      o.connect(gn).connect(a.destination); o.start(t); l.start(t); o.stop(t + 0.31); l.stop(t + 0.31)
    } else if (kind === 'stamp') {
      if (stampCd > 0) return
      stampCd = 0.06
      tone('triangle', 165, 52, 0.11, 0.13)
    } else if (kind === 'laser') tone('sawtooth', 1120, 290, 0.14, 0.07)
    else if (kind === 'sprinkler' || kind === 'pop') {
      if (kind === 'sprinkler') { if (sprinkCd > 0) return; sprinkCd = 0.25 }
      const s = a.createBufferSource(); s.buffer = noise
      const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(kind === 'pop' ? 900 : 2200, t); f.Q.setValueAtTime(1.4, t)
      const gn = a.createGain(); gn.gain.setValueAtTime(kind === 'pop' ? 0.12 : 0.07, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.13)
      s.connect(f).connect(gn).connect(a.destination); s.start(t); s.stop(t + 0.14)
    } else if (kind === 'build') { tone('triangle', 330, 660, 0.12, 0.1); tone('triangle', 660, 990, 0.1, 0.08, 0.08) }
    else if (kind === 'sell') tone('triangle', 520, 260, 0.16, 0.1)
    else if (kind === 'coin') tone('square', 1320, 1760, 0.06, 0.03)
    else if (kind === 'leak') tone('sawtooth', 220, 110, 0.3, 0.09)
    else if (kind === 'wave') { tone('square', 392, 392, 0.12, 0.05); tone('square', 523, 523, 0.18, 0.05, 0.13) }
    else if (kind === 'won') [523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, f, 0.2, 0.09, i * 0.12))
    else if (kind === 'lost') [392, 330, 262].forEach((f, i) => tone('triangle', f, f * 0.97, 0.28, 0.09, i * 0.2))
  }

  // ---------- state ----------
  let g = null
  let mode = 'title' // title | play | paused | end
  let selected = -1
  let moveTarget = null
  let fx = [] // visual effects
  let banner = null
  let heroAct = { kind: '', t: 0 }
  let showGuide = false
  let pointer = { x: W / 2, y: H / 2 }
  let usingPad = false
  let dockFocus = 0
  const keys = new Set()
  const cam = { s: 1, x: 0, y: 0, ox: 0, oy: 0, vw: W, vh: H }
  let dpr = 1

  // ---------- layout ----------
  function resize() {
    const r = stage.getBoundingClientRect()
    dpr = Math.min(2, window.devicePixelRatio || 1)
    cv.width = Math.round(r.width * dpr)
    cv.height = Math.round(r.height * dpr)
    // Fit the whole street when there's room; on a narrow phone, zoom in and follow the inspector.
    cam.s = Math.max(r.width / W, Math.min(r.height / H, (r.width / W) * 2.4))
    cam.vw = r.width / cam.s
    cam.vh = r.height / cam.s
    cam.ox = cam.vw > W ? (cam.vw - W) / 2 : 0
    cam.oy = cam.vh > H ? (cam.vh - H) / 2 : 0
  }
  addEventListener('resize', resize)
  resize()

  function updateCamera(dt, snap) {
    if (cam.vw >= W) { cam.x = 0; cam.free = false; return }
    if (cam.free) return
    const focus = selected >= 0 && g ? g.pads[selected] : g ? g.hero : { x: W / 2 }
    const want = Math.max(0, Math.min(W - cam.vw, focus.x - cam.vw / 2))
    cam.x = snap ? want : cam.x + (want - cam.x) * Math.min(1, dt * 4)
    if (cam.vh < H) {
      const wy = Math.max(0, Math.min(H - cam.vh, (focus.y || H / 2) - cam.vh / 2))
      cam.y = snap ? wy : cam.y + (wy - cam.y) * Math.min(1, dt * 4)
    } else cam.y = 0
  }

  function toWorld(clientX, clientY) {
    const r = cv.getBoundingClientRect()
    return { x: (clientX - r.left) / cam.s - cam.ox + cam.x, y: (clientY - r.top) / cam.s - cam.oy + cam.y }
  }

  // ---------- title / maps ----------
  function stars(n) { return '★'.repeat(n) + '☆'.repeat(3 - n) }
  function buildMapList() {
    const box = $('maps')
    box.innerHTML = ''
    MAPS.forEach((m, i) => {
      const b = document.createElement('button')
      b.className = 'map'
      const locked = i >= save.unlocked
      b.disabled = locked
      b.innerHTML = `<img src="maps/map${i + 1}.webp" alt="" /><span><b>${i + 1}. ${m.name}</b>${locked ? 'Locked. Win map ' + i + ' first.' : `<span class="st">${stars(save.stars[i] || 0)}</span>${save.best[i] ? 'Best ' + save.best[i] : m.blurb}`}</span>`
      b.querySelector('span span') && (b.querySelector('span span').style.padding = '0')
      b.addEventListener('click', () => startMap(i))
      box.appendChild(b)
    })
  }

  function show(id, on) { $(id).classList.toggle('hidden', !on) }

  function toTitle() {
    mode = 'title'
    g = null
    selected = -1
    buildMapList()
    show('titleO', true); show('pauseO', false); show('endO', false)
    $('mapName').textContent = 'HOA Patrol'
    $('wave').textContent = '-'
    renderDock()
  }

  function startMap(i) {
    audio()
    g = HOA.newGame(i)
    mode = 'play'
    selected = -1
    moveTarget = null
    fx = []
    banner = { text: 'BUILD FIRST', sub: 'Tap a + spot', kind: 'wave', t: 0, dur: 2.2 }
    show('titleO', false); show('pauseO', false); show('endO', false)
    $('mapName').textContent = MAPS[i].name
    updateCamera(0, true)
    renderDock()
  }

  function setPaused(on) {
    if (on && mode === 'play') { mode = 'paused'; show('pauseO', true); keys.clear() }
    else if (!on && mode === 'paused') { mode = 'play'; show('pauseO', false) }
    renderDock()
  }

  // ---------- dock (buttons under the street) ----------
  const dockRow = $('dockRow')
  const tip = $('tip')
  let dockSig = ''
  let dockButtons = []

  function dockState() {
    if (!g || mode === 'title') return { sig: 'title', tip: 'Pick a street to patrol.', buttons: [] }
    if (selected >= 0) {
      const pad = g.pads[selected]
      const bs = TOWERS.map((t, i) => {
        const act = HOA.slotAction(pad, i)
        const art = TOWER_ART[t.id][act.mode === 'upgrade' || act.mode === 'max' ? 1 : 0]
        const label = act.mode === 'max' ? 'Maxed' : act.mode === 'upgrade' ? `Upgrade $${act.cost}` : `$${act.cost}`
        return { id: 't' + i, img: `sprites/towers/${art}.webp`, text: t.label, small: label, gold: act.mode === 'upgrade', disabled: act.mode === 'max' || g.cash < act.cost, run: () => doPad(i) }
      })
      if (pad.tower) bs.push({ id: 'sell', text: 'Sell', small: `+$${HOA.sellRefund(pad.tower)}`, cls: 'sell', run: () => doSell() })
      bs.push({ id: 'close', text: '✕', small: 'Close', run: () => select(-1) })
      const t = pad.tower ? TOWERS[pad.tower.defIdx] : null
      const tipText = t ? `<b>${t.label}${pad.tower.tier === 2 ? ' T2' : ''}</b>: ${t.blurb}` : 'Pick a station to build here.'
      return { sig: `pad${selected}|${bs.map(b => b.small + b.disabled).join()}`, tip: tipText, buttons: bs }
    }
    const bs = [
      { id: 'whistle', img: 'sprites/effects/star-gold.webp', text: 'Whistle', small: '<span class="kbd">Space</span>', run: () => HOA.whistle(g), cd: () => g.whistleCd / RULES.whistleCd },
      { id: 'laser', img: 'sprites/icons/lightning.webp', text: 'Laser', small: '<span class="kbd">E / right-click</span>', run: () => fireLaser(), cd: () => g.laserCd / RULES.laserCd }
    ]
    if (!g.started) bs.push({ id: 'go', text: 'Start wave 1', small: '<span class="kbd">N</span>', gold: true, run: () => HOA.startWaves(g) })
    else if (g.betweenWaves) bs.push({ id: 'go', text: `Wave ${g.wave + 2} now`, small: '<span class="kbd">N</span>', gold: true, run: () => HOA.callWaveNow(g) })
    const touch = matchMedia('(hover: none)').matches
    const tipText = !g.started ? (touch ? 'Tap a <b>+</b> to build. Tap to walk, drag to look around.' : 'Click a <b>+</b> spot to build. Move with <b>WASD</b> or click the street.') : g.enemies.length ? 'Stand next to a station to make it fire <b>2x</b> faster.' : 'Clear! Build or upgrade before the next wave.'
    return { sig: `main|${bs.map(b => b.id).join()}|${tipText}`, tip: tipText, buttons: bs }
  }

  function renderDock(force) {
    const st = dockState()
    if (!force && st.sig === dockSig) return
    dockSig = st.sig
    tip.innerHTML = st.tip
    dockRow.innerHTML = ''
    dockButtons = st.buttons
    st.buttons.forEach((b, i) => {
      const el = document.createElement('button')
      el.type = 'button'
      if (b.gold) el.classList.add('gold')
      if (b.cls) el.classList.add(b.cls)
      if (usingPad && i === dockFocus) el.classList.add('focus')
      el.disabled = !!b.disabled
      el.innerHTML = `${b.img ? `<img src="${b.img}" alt="" />` : ''}<span>${b.text}</span>${b.small ? `<small>${b.small}</small>` : ''}${b.cd ? '<i class="cd"></i>' : ''}`
      el.addEventListener('click', () => { audio(); b.run(); renderDock(true) })
      b.el = el
      dockRow.appendChild(el)
    })
  }

  function tickDock() {
    renderDock()
    for (const b of dockButtons) {
      if (!b.cd || !b.el) continue
      const v = Math.max(0, Math.min(1, b.cd()))
      const bar = b.el.querySelector('.cd')
      if (bar) bar.style.width = `${v * 100}%`
      b.el.style.opacity = v > 0 ? 0.6 : 1
    }
  }

  // ---------- actions ----------
  function select(i) {
    selected = i
    if (i >= 0) cam.free = false
    dockFocus = 0
    renderDock(true)
  }
  function doPad(i) {
    if (selected < 0) return
    if (HOA.padAction(g, selected, i)) select(-1)
  }
  function doSell() {
    if (selected >= 0 && HOA.sell(g, selected)) select(-1)
  }
  function fireLaser(x, y) {
    if (!g || mode !== 'play') return
    HOA.laser(g, x, y)
  }
  function nearestPad(x, y, max) {
    let best = -1
    let bd = max
    g.pads.forEach((p, i) => { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = i } })
    return best
  }

  // ---------- events from the rules -> effects + sound ----------
  function handleEvents() {
    for (const ev of g.events) {
      if (ev.t === 'shot') {
        fx.push({ k: ev.kind, x1: ev.x1, y1: ev.y1, x2: ev.x2, y2: ev.y2, t: 0, dur: ev.kind === 'citation' ? 0.28 : ev.kind === 'sprinkler' ? 0.26 : 0.2, tier: ev.tier, flip: Math.random() < 0.5 })
        if (ev.kind === 'citation') sfx('stamp')
        else if (ev.kind === 'sprinkler') sfx('sprinkler')
      } else if (ev.t === 'laser') {
        fx.push({ k: 'laser', ...ev, t: 0, dur: 0.26 })
        heroAct = { kind: 'point', t: 0.4 }
        sfx('laser')
      } else if (ev.t === 'whistle') {
        fx.push({ k: 'ring', x: g.hero.x, y: g.hero.y, t: 0, dur: 0.45 })
        heroAct = { kind: 'whistle', t: 0.55 }
        sfx('whistle')
      } else if (ev.t === 'defeat') {
        const art = ENEMY_ART[ev.type]
        fx.push({ k: 'down', type: ev.type, x: ev.x, y: ev.y, face: ev.facing, t: 0, dur: art.down ? 1.1 : 0.55 })
        fx.push({ k: 'burst', x: ev.x, y: ev.y - 16, t: 0, dur: 0.3 })
        fx.push({ k: 'cash', x: ev.x, y: ev.y - 40, n: ev.cash, t: 0, dur: 0.9 })
        sfx('pop'); sfx('coin')
      } else if (ev.t === 'leak') {
        heroAct = { kind: 'hurt', t: 0.7 }
        fx.push({ k: 'flash', t: 0, dur: 0.35 })
        sfx('leak')
      } else if (ev.t === 'build' || ev.t === 'upgrade' || ev.t === 'swap') {
        const p = g.pads[ev.pad]
        fx.push({ k: 'stars', x: p.x, y: p.y - 30, t: 0, dur: 0.6 })
        sfx('build')
      } else if (ev.t === 'sell') sfx('sell')
      else if (ev.t === 'wave') { banner = { text: `WAVE ${ev.n}`, sub: `of ${g.map.waves.length}`, kind: 'wave', t: 0, dur: 1.8 }; sfx('wave') }
      else if (ev.t === 'won') finish(true)
      else if (ev.t === 'lost') finish(false)
    }
    g.events.length = 0
  }

  function finish(won) {
    const i = g.mapIdx
    const st = HOA.stars(g)
    let newBest = false
    if (won) {
      save.stars[i] = Math.max(save.stars[i] || 0, st)
      if (g.points > (save.best[i] || 0)) { save.best[i] = g.points; newBest = true }
      save.unlocked = Math.max(save.unlocked, Math.min(MAPS.length, i + 2))
      persist()
    }
    banner = won ? { text: 'STREET APPROVED!', sub: stars(st), kind: 'win', t: 0, dur: 99 } : { text: 'HOA FINED OUT', sub: `Wave ${g.wave + 1} of ${g.map.waves.length}`, kind: 'lose', t: 0, dur: 99 }
    sfx(won ? 'won' : 'lost')
    selected = -1
    setTimeout(() => {
      if (!g || g.mapIdx !== i) return
      mode = 'end'
      $('endTitle').textContent = won ? 'Street approved' : 'HOA fined out'
      $('endMsg').textContent = won
        ? `${MAPS[i].name} is up to code with ${g.lives} of ${g.maxLives} lives left. Score ${g.points}${newBest ? ' (new best!)' : ''}.` + (i + 1 < MAPS.length ? ` ${MAPS[i + 1].name} is open.` : ' You cleared every street!')
        : `Too many rule breakers got out on wave ${g.wave + 1}. Tip: stand next to your best station and use the whistle when a crowd shows up.`
      const next = won && i + 1 < MAPS.length
      $('endMain').textContent = next ? 'Next map' : 'Try again'
      $('endMain').onclick = () => startMap(next ? i + 1 : i)
      $('endAgain').classList.toggle('hidden', !next)
      show('endO', true)
      renderDock(true)
    }, 1700)
  }

  // ---------- input ----------
  cv.addEventListener('contextmenu', e => {
    e.preventDefault()
    if (!g || mode !== 'play') return
    const p = toWorld(e.clientX, e.clientY)
    fireLaser(p.x, p.y)
  })
  let downAt = null
  cv.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') pointer = toWorld(e.clientX, e.clientY)
    // Drag to look around when the street is zoomed in (phones).
    if (downAt && cam.vw < W) {
      const ddx = e.clientX - downAt.lx
      const ddy = e.clientY - downAt.ly
      downAt.lx = e.clientX
      downAt.ly = e.clientY
      if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 24) {
        cam.free = true
        cam.x = Math.max(0, Math.min(W - cam.vw, cam.x - ddx / cam.s))
        if (cam.vh < H) cam.y = Math.max(0, Math.min(H - cam.vh, cam.y - ddy / cam.s))
      }
    }
  })
  cv.addEventListener('pointerdown', e => { if (e.button === 0) downAt = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY }; usingPad = false })
  cv.addEventListener('pointerup', e => {
    if (e.button !== 0 || !downAt) return
    const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y)
    downAt = null
    if (moved > 24 || !g || mode !== 'play') return
    audio()
    const p = toWorld(e.clientX, e.clientY)
    const pi = nearestPad(p.x, p.y, e.pointerType === 'mouse' ? 30 : 40)
    if (pi >= 0) { select(selected === pi ? -1 : pi); return }
    if (selected >= 0) { select(-1); return }
    cam.free = false
    moveTarget = { x: Math.max(16, Math.min(W - 16, p.x)), y: Math.max(30, Math.min(H - 10, p.y)) }
    fx.push({ k: 'tap', x: moveTarget.x, y: moveTarget.y, t: 0, dur: 0.5 })
  })

  addEventListener('keydown', e => {
    const k = e.key.toLowerCase()
    if (k === 'escape' || k === 'p') {
      if (selected >= 0 && k === 'escape') select(-1)
      else if (mode === 'play') setPaused(true)
      else if (mode === 'paused') setPaused(false)
      return
    }
    if (!g || mode !== 'play') return
    usingPad = false
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault()
    keys.add(k)
    if (e.repeat) return
    if (k === ' ') HOA.whistle(g)
    else if (k === 'e') fireLaser(pointer.x, pointer.y)
    else if (k === 'g') showGuide = !showGuide
    else if (k === 'n') { if (!g.started) HOA.startWaves(g); else HOA.callWaveNow(g) }
    else if (k === 'b') { const pi = nearestPad(g.hero.x, g.hero.y, 120); select(pi === selected ? -1 : pi) }
    else if (selected >= 0 && k >= '1' && k <= '4') doPad(+k - 1)
    else if (selected >= 0 && k === 'x') doSell()
  })
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()))
  addEventListener('blur', () => { keys.clear(); setPaused(true) })
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true) })

  $('soundBtn').addEventListener('click', () => {
    save.sound = !save.sound
    persist()
    $('soundBtn').setAttribute('aria-pressed', String(save.sound))
    $('soundBtn').textContent = save.sound ? 'Sound' : 'Muted'
    if (save.sound) sfx('build')
  })
  $('soundBtn').setAttribute('aria-pressed', String(save.sound))
  $('soundBtn').textContent = save.sound ? 'Sound' : 'Muted'
  $('pauseBtn').addEventListener('click', () => { if (mode === 'play') setPaused(true); else if (mode === 'paused') setPaused(false) })
  $('resumeBtn').addEventListener('click', () => setPaused(false))
  $('restartBtn').addEventListener('click', () => startMap(g.mapIdx))
  $('quitBtn').addEventListener('click', toTitle)
  $('endAgain').addEventListener('click', () => startMap(g.mapIdx))
  $('endMaps').addEventListener('click', toTitle)

  // Gamepad: stick/d-pad moves, A whistle, X laser, Y opens the nearest + spot, Start pauses.
  // With a spot open: left/right picks a button, A presses it, B closes.
  let padPrev = {}
  let padMoveCd = 0
  function pollGamepad(dt) {
    const gp = (navigator.getGamepads ? [...navigator.getGamepads()] : []).find(Boolean)
    if (!gp) return { x: 0, y: 0 }
    const b = i => gp.buttons[i] && gp.buttons[i].pressed
    const pressed = i => b(i) && !padPrev[i]
    let x = Math.abs(gp.axes[0]) > 0.25 ? gp.axes[0] : 0
    let y = Math.abs(gp.axes[1]) > 0.25 ? gp.axes[1] : 0
    if (b(14)) x = -1
    if (b(15)) x = 1
    if (b(12)) y = -1
    if (b(13)) y = 1
    const any = x || y || gp.buttons.some(bt => bt.pressed)
    if (any) usingPad = true
    if (pressed(9)) { if (mode === 'play') setPaused(true); else if (mode === 'paused') setPaused(false) }
    if (g && mode === 'play') {
      if (selected >= 0) {
        padMoveCd -= dt
        if (x && padMoveCd <= 0) { dockFocus = (dockFocus + (x > 0 ? 1 : -1) + dockButtons.length) % dockButtons.length; padMoveCd = 0.22; renderDock(true) }
        if (!x) padMoveCd = 0
        if (pressed(0)) { const bt = dockButtons[dockFocus]; if (bt && !bt.disabled) { bt.run(); renderDock(true) } }
        if (pressed(1) || pressed(3)) select(-1)
        x = 0; y = 0
      } else {
        if (pressed(0)) HOA.whistle(g)
        if (pressed(2)) fireLaser()
        if (pressed(3)) { const pi = nearestPad(g.hero.x, g.hero.y, 140); if (pi >= 0) select(pi) }
        if (pressed(1) && (!g.started || g.betweenWaves)) { if (!g.started) HOA.startWaves(g); else HOA.callWaveNow(g) }
      }
    }
    padPrev = gp.buttons.map(bt => bt.pressed)
    return { x, y }
  }

  // ---------- update ----------
  function step(dt) {
    sprinkCd = Math.max(0, sprinkCd - dt)
    stampCd = Math.max(0, stampCd - dt)
    const pad = pollGamepad(dt)
    if (!g) return
    if (mode === 'play' || mode === 'end') {
      let dx = 0
      let dy = 0
      if (keys.has('w') || keys.has('arrowup')) dy -= 1
      if (keys.has('s') || keys.has('arrowdown')) dy += 1
      if (keys.has('a') || keys.has('arrowleft')) dx -= 1
      if (keys.has('d') || keys.has('arrowright')) dx += 1
      dx += pad.x
      dy += pad.y
      if (dx || dy) { moveTarget = null; cam.free = false }
      else if (moveTarget) {
        const d = Math.hypot(moveTarget.x - g.hero.x, moveTarget.y - g.hero.y)
        if (d < 4) moveTarget = null
        else { dx = (moveTarget.x - g.hero.x) / d; dy = (moveTarget.y - g.hero.y) / d; if (d < 12) { dx *= d / 12; dy *= d / 12 } }
      }
      g.hero.vx = mode === 'play' ? dx : 0
      g.hero.vy = mode === 'play' ? dy : 0
      if (mode === 'play') HOA.update(g, dt)
      handleEvents()
    }
    for (let i = fx.length - 1; i >= 0; i--) { fx[i].t += dt; if (fx[i].t >= fx[i].dur) fx.splice(i, 1) }
    if (banner) { banner.t += dt; if (banner.t > banner.dur) banner = null }
    heroAct.t = Math.max(0, heroAct.t - dt)
    updateCamera(dt)
  }

  // ---------- drawing ----------
  function shadow(x, y, rx, ry) {
    ctx.fillStyle = 'rgba(15,23,42,.32)'
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  function drawRoadStamps() {
    for (const pad of g.pads) {
      if (!pad.tower) continue
      const st = HOA.towerStats(pad.tower)
      const a = pad.anchor
      ctx.save()
      ctx.translate(a.x, a.y)
      ctx.globalAlpha = HOA.heroEnforces(g, pad) ? 0.95 : 0.75
      if (st.id === 'speedbump') {
        sprite('arrow-single-file', 0, 0, 0, { w: st.tier === 2 ? 50 : 42, center: true, rot: Math.cos(a.angle) < 0 ? a.angle + Math.PI : a.angle })
      } else {
        ctx.rotate(Math.cos(a.angle) < 0 ? a.angle + Math.PI : a.angle)
        if (st.id === 'swatch') {
          ctx.fillStyle = 'rgba(231,229,228,.24)'; ctx.strokeStyle = '#e7e5e4'; ctx.lineWidth = 2; ctx.setLineDash([5, 3])
          ctx.fillRect(-28, -14, 56, 28); ctx.strokeRect(-28, -14, 56, 28); ctx.setLineDash([])
          ctx.fillStyle = '#f5f5f4'; ctx.font = 'bold 8px system-ui'; ctx.textAlign = 'center'; ctx.fillText('BEIGE ONLY', 0, 3)
        } else if (st.id === 'sprinkler') {
          ctx.fillStyle = 'rgba(56,189,248,.24)'; ctx.strokeStyle = 'rgba(125,211,252,.75)'; ctx.lineWidth = 1.6
          ctx.beginPath(); ctx.ellipse(0, 0, st.tier === 2 ? 32 : 26, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
        } else {
          ctx.strokeStyle = 'rgba(251,191,36,.85)'; ctx.lineWidth = 2.5
          ctx.beginPath(); ctx.moveTo(-22, -13); ctx.lineTo(22, -13); ctx.moveTo(-22, 13); ctx.lineTo(22, 13); ctx.stroke()
          ctx.fillStyle = '#fde68a'; ctx.font = 'bold 8px system-ui'; ctx.textAlign = 'center'; ctx.fillText(st.tier === 2 ? '2X FINE' : 'FINE ZONE', 0, 3)
        }
      }
      ctx.restore()
    }
  }

  function drawPath() {
    ctx.save()
    ctx.strokeStyle = 'rgba(253,224,71,.7)'
    ctx.lineWidth = 3
    ctx.setLineDash([8, 7])
    for (const path of g.map.paths) {
      ctx.beginPath()
      path.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
      ctx.stroke()
      // arrow at the entrance
      const a = path[1]
      const b = path[2]
      const ang = Math.atan2(b.y - a.y, b.x - a.x)
      ctx.setLineDash([])
      ctx.fillStyle = 'rgba(253,224,71,.9)'
      ctx.beginPath()
      ctx.moveTo(a.x + Math.cos(ang) * 14, a.y + Math.sin(ang) * 14)
      ctx.lineTo(a.x + Math.cos(ang + 2.5) * 10, a.y + Math.sin(ang + 2.5) * 10)
      ctx.lineTo(a.x + Math.cos(ang - 2.5) * 10, a.y + Math.sin(ang - 2.5) * 10)
      ctx.fill()
      ctx.setLineDash([8, 7])
    }
    ctx.restore()
  }

  function drawPad(pad, i) {
    const sel = selected === i
    if (!pad.tower) {
      const pulse = !g.started ? 1 + Math.sin(g.time * 4 + i) * 0.08 : 1
      shadow(pad.x, pad.y + 4, 20, 8)
      ctx.save()
      ctx.translate(pad.x, pad.y)
      ctx.scale(pulse, pulse * 0.62)
      ctx.fillStyle = 'rgba(30,41,59,.82)'
      ctx.strokeStyle = sel ? '#ffffff' : '#fde047'
      ctx.lineWidth = sel ? 3.5 : 2.5
      ctx.setLineDash(sel ? [] : [6, 4])
      ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.restore()
      ctx.fillStyle = '#fde047'
      ctx.font = 'bold 18px system-ui'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('+', pad.x, pad.y + 1)
      ctx.textBaseline = 'alphabetic'
      return
    }
    const st = HOA.towerStats(pad.tower)
    const enforced = HOA.heroEnforces(g, pad)
    ctx.save()
    ctx.translate(pad.x, pad.y)
    ctx.scale(1, 0.62)
    ctx.fillStyle = enforced ? 'rgba(250,204,21,.32)' : 'rgba(15,23,42,.35)'
    ctx.strokeStyle = sel ? '#ffffff' : st.tier === 2 ? '#fde047' : 'rgba(255,255,255,.35)'
    ctx.lineWidth = sel ? 3.5 : 2.5
    ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    ctx.restore()
  }

  function drawTowerSprite(pad) {
    const tw = pad.tower
    const st = HOA.towerStats(tw)
    const art = TOWER_ART[st.id][st.tier - 1]
    const lift = tw.recoil * 2.5
    const h = st.tier === 2 ? 82 : 74
    const enforced = HOA.heroEnforces(g, pad)
    sprite(art, pad.x, pad.y + 6 - lift, h)
    if (st.tier === 2) sprite('star-gold', pad.x + 16, pad.y - h + 4, 0, { w: 16, center: true })
    if (enforced) sprite('lightning', pad.x - 16, pad.y - h + 8 + Math.sin(g.time * 8) * 2, 18)
  }

  function enemyFrame(e) {
    const art = ENEMY_ART[e.type]
    if (e.stunTimer > 0.25 && art.dazed) return art.dazed
    const fps = e.type === 'trimming' ? 4 : 5
    const moving = e.stunTimer <= 0
    return art.frames[moving ? Math.floor(e.age * fps * e.slowFactor) % art.frames.length : 0]
  }

  function drawEnemy(e) {
    const art = ENEMY_ART[e.type]
    const name = enemyFrame(e)
    const flip = art.face * e.facing < 0
    const bob = art.bob ? Math.sin(e.age * 5) * 2 : art.frames.length === 1 ? Math.abs(Math.sin(e.age * 9)) * -1.2 : 0
    shadow(e.x, e.y + 2, e.r, e.r * 0.36)
    const opts = { flip }
    if (art.w) opts.w = art.w
    if (e.hitTimer > 0) opts.alpha = 0.7
    sprite(name, e.x, e.y + 4 + bob, art.h || 0, opts)
    const top = e.y - (art.h || art.w * 0.5) - 4
    if (e.stunTimer > 0) {
      for (let k = 0; k < 3; k++) {
        const a = g.time * 5 + (k * Math.PI * 2) / 3
        sprite('star-gold', e.x + Math.cos(a) * 14, top + 4 + Math.sin(a) * 4, 0, { w: 9, center: true })
      }
    }
    if (e.markedTimer > 0) {
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.ellipse(e.x, e.y + 2, e.r + 5, (e.r + 5) * 0.45, 0, 0, Math.PI * 2); ctx.stroke()
    }
    const bw = Math.max(26, e.r * 2)
    ctx.fillStyle = '#0f172a'; ctx.fillRect(e.x - bw / 2, top - 6, bw, 5)
    ctx.fillStyle = e.hp / e.maxHp > 0.5 ? '#22c55e' : e.hp / e.maxHp > 0.25 ? '#facc15' : '#ef4444'
    ctx.fillRect(e.x - bw / 2 + 1, top - 5, (bw - 2) * Math.max(0, e.hp / e.maxHp), 3)
    const pips = []
    if (e.rules.has('single')) pips.push('#facc15')
    if (e.rules.has('beige')) pips.push('#e7e5e4')
    if (e.markedTimer > 0) pips.push('#ef4444')
    pips.forEach((col, idx) => {
      ctx.fillStyle = col; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.5
      ctx.beginPath(); ctx.arc(e.x - ((pips.length - 1) * 9) / 2 + idx * 9, top - 12, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    })
  }

  function drawHero() {
    const h = g.hero
    let name = 'hero-idle-clipboard'
    if (g.won) name = 'hero-win'
    else if (g.over) name = 'hero-hurt'
    else if (heroAct.t > 0 && heroAct.kind === 'hurt') name = 'hero-hurt'
    else if (heroAct.t > 0 && heroAct.kind === 'whistle') name = heroAct.t > 0.3 ? 'hero-whistle1' : 'hero-whistle2'
    else if (heroAct.t > 0 && heroAct.kind === 'point') name = 'hero-point'
    else if (h.moving) name = Math.floor(g.time * 6) % 2 ? 'hero-walk1' : 'hero-walk2'
    else if (g.betweenWaves) name = 'hero-proud'
    shadow(h.x, h.y + 2, 13, 5)
    const flip = h.facing < 0
    sprite(name, h.x, h.y + 4, name === 'hero-point' ? 70 : 68, { flip })
  }

  function drawFx(layer) {
    for (const f of fx) {
      const t = Math.min(1, f.t / f.dur)
      if (layer === 'ground') {
        if (f.k === 'tap') {
          ctx.strokeStyle = `rgba(253,224,71,${1 - t})`; ctx.lineWidth = 2
          ctx.beginPath(); ctx.ellipse(f.x, f.y, 6 + t * 14, (6 + t * 14) * 0.5, 0, 0, Math.PI * 2); ctx.stroke()
        } else if (f.k === 'down') {
          const art = ENEMY_ART[f.type]
          const flip = art.face * f.face < 0
          const fade = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4
          if (art.down) {
            const nm = art.tumble && t < 0.3 ? art.tumble : art.down
            const h = f.type === 'truck' ? 0 : f.type === 'hedge' ? 48 : 52
            sprite(nm, f.x, f.y + 4, h, { flip, alpha: fade, w: f.type === 'truck' ? 120 : undefined })
          } else {
            const nm = art.frames[0]
            const s = 1 - t * 0.6
            sprite(nm, f.x, f.y + 4, (art.h || 0) * s, { flip, alpha: 1 - t, w: art.w ? art.w * s : undefined })
          }
        }
        continue
      }
      if (f.k === 'citation') {
        const x = f.x1 + (f.x2 - f.x1) * t
        const y = f.y1 + (f.y2 - f.y1) * t - Math.sin(t * Math.PI) * 34
        sprite(f.flip ? 'ticket1' : 'ticket2', x, y, 0, { w: f.tier === 2 ? 22 : 18, center: true, rot: t * Math.PI * 2.2 })
        if (t > 0.85) sprite('violation-stamp', f.x2, f.y2 - 26, 0, { w: 26, center: true, alpha: 1 })
      } else if (f.k === 'sprinkler') {
        const ang = Math.atan2(f.y2 - f.y1, f.x2 - f.x1)
        const len = Math.hypot(f.x2 - f.x1, f.y2 - f.y1)
        const im = IMG['water-stream']
        if (ready(im)) {
          ctx.save()
          ctx.translate(f.x1, f.y1)
          ctx.rotate(ang)
          ctx.globalAlpha = 1 - t * 0.7
          const hh = (im.naturalHeight / im.naturalWidth) * len
          ctx.drawImage(im, 0, -hh / 2, len * Math.min(1, t * 2.2), hh)
          ctx.restore()
        }
      } else if (f.k === 'speedbump') {
        const x = f.x1 + (f.x2 - f.x1) * t
        const y = f.y1 + (f.y2 - f.y1) * t
        sprite('arrow-single-file', x, y, 0, { w: 22, center: true, alpha: 1 - t * 0.4 })
      } else if (f.k === 'swatch') {
        const x = f.x1 + (f.x2 - f.x1) * t
        const y = f.y1 + (f.y2 - f.y1) * t
        ctx.fillStyle = `rgba(214,211,209,${1 - t * 0.5})`; ctx.strokeStyle = '#78716c'; ctx.lineWidth = 1.5
        ctx.beginPath(); ctx.arc(x, y, 5 + t * 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
        if (t > 0.8) { ctx.fillStyle = 'rgba(231,229,228,.6)'; ctx.beginPath(); ctx.arc(f.x2, f.y2 - 14, 14, 0, Math.PI * 2); ctx.fill() }
      } else if (f.k === 'laser') {
        ctx.strokeStyle = `rgba(239,68,68,${1 - t * 0.6})`; ctx.lineWidth = 4 * (1 - t * 0.45)
        ctx.beginPath(); ctx.moveTo(f.x1, f.y1 - 22); ctx.lineTo(f.x2, f.y2 - 14); ctx.stroke()
        ctx.strokeStyle = `rgba(254,240,138,${1 - t * 0.5})`; ctx.lineWidth = 1.6; ctx.stroke()
        ctx.fillStyle = `rgba(239,68,68,${1 - t})`
        ctx.beginPath(); ctx.arc(f.x2, f.y2 - 14, f.hit ? 6 + t * 8 : 4, 0, Math.PI * 2); ctx.fill()
      } else if (f.k === 'ring') {
        ctx.strokeStyle = `rgba(253,224,71,${0.9 - t * 0.8})`; ctx.lineWidth = 4
        const r = RULES.whistleRadius * Math.min(1, t * 1.6)
        ctx.beginPath(); ctx.ellipse(f.x, f.y, r, r * 0.62, 0, 0, Math.PI * 2); ctx.stroke()
      } else if (f.k === 'burst') {
        sprite('hit-burst', f.x, f.y, 0, { w: 30 + t * 22, center: true, alpha: 1 - t })
      } else if (f.k === 'stars') {
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2
          sprite(k % 2 ? 'star-white' : 'star-gold', f.x + Math.cos(a) * t * 30, f.y + Math.sin(a) * t * 20 - t * 10, 0, { w: 12, center: true, alpha: 1 - t })
        }
      } else if (f.k === 'cash') {
        ctx.globalAlpha = 1 - t
        sprite('coins', f.x - 10, f.y - t * 24 + 6, 12)
        ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'left'; ctx.lineWidth = 3; ctx.strokeStyle = '#0f172a'; ctx.fillStyle = '#fde047'
        ctx.strokeText(`+$${f.n}`, f.x - 2, f.y - t * 24 + 2); ctx.fillText(`+$${f.n}`, f.x - 2, f.y - t * 24 + 2)
        ctx.globalAlpha = 1
      }
    }
  }

  function drawBanner(vw, vh) {
    if (!banner) return
    const b = banner
    const art = b.kind === 'win' ? 'banner-win' : b.kind === 'lose' ? 'banner-lose' : 'banner-wave'
    const ease = Math.min(1, b.t / 0.25)
    const out = b.dur < 50 && b.t > b.dur - 0.3 ? (b.dur - b.t) / 0.3 : 1
    const w = Math.min(vw * 0.86, b.kind === 'wave' ? 360 : 460)
    const cx = vw / 2
    const cy = b.kind === 'wave' ? 56 : vh * 0.42
    ctx.save()
    ctx.globalAlpha = Math.max(0, out)
    ctx.translate(cx, cy)
    ctx.scale(0.6 + ease * 0.4, 0.6 + ease * 0.4)
    sprite(art, 0, 0, 0, { w, center: true })
    const fs = Math.round(w * (b.kind === 'wave' ? 0.085 : 0.075))
    ctx.font = `700 ${fs}px Impact, "Arial Narrow Bold", sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = Math.max(3, fs * 0.16)
    ctx.strokeStyle = b.kind === 'win' ? '#7c4a03' : b.kind === 'lose' ? '#5b0d0d' : '#0c3a66'
    ctx.fillStyle = '#ffffff'
    ctx.strokeText(b.text, 0, -w * 0.012)
    ctx.fillText(b.text, 0, -w * 0.012)
    if (b.sub) {
      ctx.font = `700 ${Math.round(fs * 0.5)}px system-ui, sans-serif`
      ctx.lineWidth = 3
      ctx.strokeStyle = 'rgba(0,0,0,.65)'
      ctx.fillStyle = b.kind === 'win' ? '#fde047' : '#ffffff'
      ctx.strokeText(b.sub, 0, w * 0.13)
      ctx.fillText(b.sub, 0, w * 0.13)
    }
    ctx.restore()
  }

  function draw() {
    const cw = cv.width
    const ch = cv.height
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#101216'
    ctx.fillRect(0, 0, cw, ch)
    const mapIdx = g ? g.mapIdx : 0
    ctx.setTransform(cam.s * dpr, 0, 0, cam.s * dpr, (cam.ox - cam.x) * cam.s * dpr, (cam.oy - cam.y) * cam.s * dpr)
    if (ready(MAP_IMG[mapIdx])) ctx.drawImage(MAP_IMG[mapIdx], 0, 0, W, H)
    else { ctx.fillStyle = '#4d7c3f'; ctx.fillRect(0, 0, W, H) }
    if (!g) {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      return
    }
    if (showGuide || !g.started) drawPath()
    drawRoadStamps()
    g.pads.forEach(drawPad)
    // Range ring for the open spot (or the spot the hero is boosting).
    if (selected >= 0) {
      const p = g.pads[selected]
      const r = p.tower ? HOA.towerStats(p.tower).range : TOWERS[0].range
      ctx.fillStyle = 'rgba(253,224,71,.08)'; ctx.strokeStyle = 'rgba(253,224,71,.7)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5])
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([])
    }
    drawFx('ground')
    const items = []
    for (const pr of g.map.props) items.push({ y: pr.y, fn: () => sprite(pr.name, pr.x, pr.y, pr.h) })
    for (const pad of g.pads) if (pad.tower) items.push({ y: pad.y + 6, fn: () => drawTowerSprite(pad) })
    for (const e of g.enemies) items.push({ y: e.y, fn: () => drawEnemy(e) })
    items.push({ y: g.hero.y, fn: drawHero })
    items.sort((a, b) => a.y - b.y)
    for (const it of items) it.fn()
    drawFx('air')
    if (moveTarget) {
      ctx.strokeStyle = 'rgba(253,224,71,.6)'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.ellipse(moveTarget.x, moveTarget.y, 8, 4, 0, 0, Math.PI * 2); ctx.stroke()
    }
    // Screen-space overlays.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const vw = cw / dpr
    const vh = ch / dpr
    const flash = fx.find(f => f.k === 'flash')
    if (flash) { ctx.fillStyle = `rgba(226,87,74,${0.25 * (1 - flash.t / flash.dur)})`; ctx.fillRect(0, 0, vw, vh) }
    if (g.won || g.over) { ctx.fillStyle = 'rgba(11,12,16,.35)'; ctx.fillRect(0, 0, vw, vh) }
    // Off-screen hint arrows when the camera is zoomed in.
    if (cam.vw < W && g.enemies.length) {
      let left = 0
      let right = 0
      for (const e of g.enemies) { if (e.x < cam.x) left++; else if (e.x > cam.x + cam.vw) right++ }
      ctx.font = 'bold 12px system-ui'; ctx.textBaseline = 'middle'
      for (const [n, x, al, ch2] of [[left, 6, 'left', '◀'], [right, vw - 6, 'right', '▶']]) {
        if (!n) continue
        ctx.textAlign = al; ctx.fillStyle = 'rgba(11,12,16,.6)'
        ctx.fillRect(al === 'left' ? 2 : vw - 44, vh / 2 - 12, 42, 24)
        ctx.fillStyle = '#fde047'; ctx.fillText(`${ch2} ${n}`.trim(), x, vh / 2)
      }
      ctx.textBaseline = 'alphabetic'
    }
    drawBanner(vw, vh)
  }

  function hud() {
    if (!g) return
    $('wave').textContent = `${Math.min(g.wave + 1, g.map.waves.length)}/${g.map.waves.length}`
    $('cash').textContent = g.cash
    $('lives').textContent = g.lives
  }

  // Test hook for automated checks (speed up time, give cash).
  window.__hoa = { get g() { return g }, startMap, select, step: dt => step(dt) }

  let last = performance.now()
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    step(dt)
    draw()
    hud()
    tickDock()
    requestAnimationFrame(loop)
  }
  toTitle()
  requestAnimationFrame(loop)
})()
