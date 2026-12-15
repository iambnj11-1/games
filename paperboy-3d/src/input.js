// Keyboard, touch buttons and gamepad, merged into one input state.
//   steer    -1 (left) .. 1 (right), eased in so it never snaps to full lock
//   gas      0..1. Keyboard and touch pedal on their own (1). On a controller RT is the gas.
//   brake    0..1 (LT on a controller is analog)
//   boost / throw / pause: true for one frame per press
//   throwL / throwR / kick: true for one frame per press (used by Downtown Dash)
//
// Controller (standard layout, Xbox names): left stick or d-pad steer, RT gas, LT brake,
// A boost, X or B throw, Start pause. Rumble on hits, landings and boosts where the browser can.
const STICK_DEAD = 0.12 // stick values under this count as centered
const STICK_CURVE = 1.6 // > 1 = small stick moves give small turns
const STEER_RISE = 6.5 // how fast digital steering (keys, touch, d-pad) ramps to full, per second
const STEER_FALL = 10 // and back to center

export function makeInput(touchRoot) {
  const keys = new Set()
  const held = { left: false, right: false, brake: false }
  const pressed = { boost: false, throw: false, pause: false, throwL: false, throwR: false, kick: false }
  let padPrev = {}
  let digital = 0 // eased digital steering

  const state = { steer: 0, gas: 1, brake: 0, boost: false, throw: false, pause: false, usedTouch: false, device: 'keys' }

  addEventListener('keydown', e => {
    state.device = 'keys'
    if (e.repeat) return
    keys.add(e.code)
    if (['Space', 'ShiftLeft', 'ShiftRight'].includes(e.code)) pressed.boost = true
    if (['KeyF', 'KeyE', 'KeyJ'].includes(e.code)) pressed.throw = true
    if (['Escape', 'KeyP'].includes(e.code)) pressed.pause = true
    // Downtown Dash: Q throws to the left, E to the right, F kicks
    if (e.code === 'KeyQ') pressed.throwL = true
    if (e.code === 'KeyE') pressed.throwR = true
    if (e.code === 'KeyF') pressed.kick = true
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault()
  })
  addEventListener('keyup', e => keys.delete(e.code))
  addEventListener('blur', () => keys.clear())

  // touch buttons: hold for steer/brake, tap for boost/throw
  for (const b of touchRoot.querySelectorAll('[data-k]')) {
    const k = b.dataset.k
    const down = e => {
      e.preventDefault(); try { b.setPointerCapture(e.pointerId) } catch {} b.classList.add('on')
      state.device = 'touch'
      if (k in held) held[k] = true; else pressed[k] = true
    }
    const up = () => { b.classList.remove('on'); if (k in held) held[k] = false }
    b.addEventListener('pointerdown', down)
    b.addEventListener('pointerup', up)
    b.addEventListener('pointercancel', up)
    b.addEventListener('lostpointercapture', up)
    b.addEventListener('contextmenu', e => e.preventDefault())
  }
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') state.usedTouch = true }, { capture: true })

  state.poll = (dt = 1 / 60) => {
    let dig = 0, stick = 0, brake = 0
    if (keys.has('ArrowLeft') || keys.has('KeyA')) dig -= 1
    if (keys.has('ArrowRight') || keys.has('KeyD')) dig += 1
    if (keys.has('ArrowDown') || keys.has('KeyS')) brake = 1
    if (held.left) dig -= 1
    if (held.right) dig += 1
    if (held.brake) brake = 1
    let boost = pressed.boost, thr = pressed.throw, pause = pressed.pause
    let throwL = pressed.throwL, throwR = pressed.throwR, kick = pressed.kick
    let gas = 1
    // every connected controller, not only slot 0 (shared helper /gamepad.js merges them)
    const pad = window.Pad?.read() || [...(navigator.getGamepads?.() || [])].find(p => p && p.connected)
    if (pad) {
      const v = i => pad.buttons[i]?.value || (pad.buttons[i]?.pressed ? 1 : 0)
      const x = pad.axes[0] || 0
      const ax = Math.abs(x)
      if (ax > STICK_DEAD) stick = Math.sign(x) * Math.pow((ax - STICK_DEAD) / (1 - STICK_DEAD), STICK_CURVE)
      if (pad.buttons[14]?.pressed) dig -= 1
      if (pad.buttons[15]?.pressed) dig += 1
      const lt = v(6), rt = v(7)
      const any = ax > 0.3 || lt > 0.1 || rt > 0.1 || pad.buttons.some((b, i) => b.pressed && i !== 6 && i !== 7)
      if (any) state.device = 'pad'
      if (state.device === 'pad') {
        gas = rt > 0.05 ? rt : 0
        if (lt > 0.08) brake = Math.max(brake, lt)
        if (pad.buttons[13]?.pressed) brake = 1
      }
      const edge = i => pad.buttons[i]?.pressed && !padPrev[i]
      if (edge(0)) boost = true
      if (edge(2) || edge(1)) { thr = true; kick = true } // X or B (kick in Downtown Dash)
      if (edge(4)) throwL = true // LB: throw left (Downtown Dash)
      if (edge(5)) throwR = true // RB: throw right (Downtown Dash)
      if (edge(9)) pause = true
      padPrev = Object.fromEntries(pad.buttons.map((b, i) => [i, b.pressed]))
    }
    // ease digital steering in and out
    dig = Math.max(-1, Math.min(1, dig))
    if (dig === 0) digital -= Math.sign(digital) * Math.min(Math.abs(digital), STEER_FALL * dt)
    else {
      if (digital !== 0 && Math.sign(digital) !== Math.sign(dig)) digital = 0
      digital += dig * STEER_RISE * dt
      digital = Math.max(-1, Math.min(1, digital))
    }
    pressed.boost = pressed.throw = pressed.pause = pressed.throwL = pressed.throwR = pressed.kick = false
    state.steer = Math.max(-1, Math.min(1, digital + stick))
    state.gas = gas; state.brake = brake; state.boost = boost; state.throw = thr; state.pause = pause
    state.throwL = throwL; state.throwR = throwR; state.kick = kick
    return state
  }

  // Controller rumble (Chrome/Edge with Xbox or PlayStation pads). Does nothing elsewhere.
  state.rumble = (strong, weak, ms) => {
    if (state.device !== 'pad') return
    for (const p of navigator.getGamepads?.() || []) {
      try { p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }) } catch {}
    }
  }
  return state
}

// Tiny sound effects made in code (no audio files yet), plus a wind hum that follows speed.
export function makeSound() {
  let ctx = null, on = localStorage.getItem('pb3d.sound') !== 'off'
  let wind = null
  const ensure = () => { if (!ctx) { try { ctx = new AudioContext() } catch { return null } } if (ctx.state === 'suspended') ctx.resume(); return ctx }
  const tone = (f1, f2, dur, type = 'square', vol = 0.08, delay = 0) => {
    if (!on) return
    const a = ensure(); if (!a) return
    const t = a.currentTime + delay
    const o = a.createOscillator(), g = a.createGain()
    o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur)
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02)
  }
  function makeWind(a) {
    const len = a.sampleRate * 2, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    const src = a.createBufferSource(); src.buffer = buf; src.loop = true
    const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 400; f.Q.value = 0.7
    const g = a.createGain(); g.gain.value = 0
    src.connect(f).connect(g).connect(a.destination); src.start()
    return { f, g }
  }
  return {
    get on() { return on },
    toggle() { on = !on; localStorage.setItem('pb3d.sound', on ? 'on' : 'off'); if (on) ensure(); else if (wind) wind.g.gain.value = 0; return on },
    unlock: ensure,
    // speed 0..1; call every frame (0 to silence)
    wind(speed, boosting) {
      if (!on || !ctx) return
      if (!wind) wind = makeWind(ctx)
      const t = ctx.currentTime
      wind.g.gain.setTargetAtTime(speed * (boosting ? 0.07 : 0.035), t, 0.1)
      wind.f.frequency.setTargetAtTime(300 + speed * 900 + (boosting ? 500 : 0), t, 0.1)
    },
    coin: () => { tone(988, 988, 0.06); tone(1319, 1319, 0.12, 'square', 0.07, 0.06) },
    boost: () => tone(180, 900, 0.45, 'sawtooth', 0.06),
    throw: () => tone(700, 250, 0.18, 'triangle', 0.08),
    deliver: () => { tone(660, 660, 0.08, 'triangle', 0.1); tone(990, 990, 0.16, 'triangle', 0.1, 0.08) },
    bump: () => tone(140, 60, 0.2, 'square', 0.1),
    beep: hi => tone(hi ? 880 : 440, hi ? 880 : 440, hi ? 0.4 : 0.15, 'square', 0.08),
    jump: () => tone(300, 600, 0.2, 'triangle', 0.08),
    pow: () => { tone(170, 45, 0.24, 'square', 0.13); tone(1100, 300, 0.07, 'sawtooth', 0.05) },
    whiff: () => tone(500, 200, 0.12, 'triangle', 0.05),
    checkpoint: () => { tone(784, 784, 0.07, 'triangle', 0.09); tone(1175, 1175, 0.12, 'triangle', 0.09, 0.07) },
    cheer: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.25, 'triangle', 0.09, i * 0.12)) },
  }
}
