// Keyboard, touch buttons and gamepad, merged into one input state.
// steer: -1 (left) .. 1 (right). boost / throw: true for one frame per press.
export function makeInput(touchRoot) {
  const keys = new Set()
  const held = { left: false, right: false, brake: false }
  const pressed = { boost: false, throw: false, pause: false }
  let padPrev = {}

  addEventListener('keydown', e => {
    if (e.repeat) return
    keys.add(e.code)
    if (['Space', 'ShiftLeft', 'ShiftRight'].includes(e.code)) pressed.boost = true
    if (['KeyF', 'KeyE', 'KeyJ'].includes(e.code)) pressed.throw = true
    if (['Escape', 'KeyP'].includes(e.code)) pressed.pause = true
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault()
  })
  addEventListener('keyup', e => keys.delete(e.code))
  addEventListener('blur', () => keys.clear())

  // touch buttons: hold for steer/brake, tap for boost/throw
  for (const b of touchRoot.querySelectorAll('[data-k]')) {
    const k = b.dataset.k
    const down = e => {
      e.preventDefault(); try { b.setPointerCapture(e.pointerId) } catch {} b.classList.add('on')
      if (k in held) held[k] = true; else pressed[k] = true
    }
    const up = () => { b.classList.remove('on'); if (k in held) held[k] = false }
    b.addEventListener('pointerdown', down)
    b.addEventListener('pointerup', up)
    b.addEventListener('pointercancel', up)
    b.addEventListener('lostpointercapture', up)
    b.addEventListener('contextmenu', e => e.preventDefault())
  }

  const state = { steer: 0, brake: false, boost: false, throw: false, pause: false, usedTouch: false }
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') state.usedTouch = true }, { capture: true })

  state.poll = () => {
    let steer = 0, brake = false
    if (keys.has('ArrowLeft') || keys.has('KeyA')) steer -= 1
    if (keys.has('ArrowRight') || keys.has('KeyD')) steer += 1
    if (keys.has('ArrowDown') || keys.has('KeyS')) brake = true
    if (held.left) steer -= 1
    if (held.right) steer += 1
    if (held.brake) brake = true
    let boost = pressed.boost, thr = pressed.throw, pause = pressed.pause
    // every connected controller, not only slot 0 (shared helper /gamepad.js merges them)
    const pad = window.Pad?.read() || [...(navigator.getGamepads?.() || [])].find(p => p && p.connected)
    if (pad) {
      const x = pad.axes[0] || 0
      if (Math.abs(x) > 0.15) steer += x
      if (pad.buttons[14]?.pressed) steer -= 1
      if (pad.buttons[15]?.pressed) steer += 1
      if (pad.buttons[6]?.value > 0.3 || pad.buttons[13]?.pressed) brake = true
      const edge = i => pad.buttons[i]?.pressed && !padPrev[i]
      if (edge(0) || edge(7) || edge(5)) boost = true
      if (edge(2) || edge(1) || edge(4)) thr = true
      if (edge(9)) pause = true
      padPrev = Object.fromEntries(pad.buttons.map((b, i) => [i, b.pressed]))
    }
    pressed.boost = pressed.throw = pressed.pause = false
    state.steer = Math.max(-1, Math.min(1, steer))
    state.brake = brake; state.boost = boost; state.throw = thr; state.pause = pause
    return state
  }
  return state
}

// Tiny sound effects made in code (no audio files yet).
export function makeSound() {
  let ctx = null, on = localStorage.getItem('pb3d.sound') !== 'off'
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
  return {
    get on() { return on },
    toggle() { on = !on; localStorage.setItem('pb3d.sound', on ? 'on' : 'off'); if (on) ensure(); return on },
    unlock: ensure,
    coin: () => { tone(988, 988, 0.06); tone(1319, 1319, 0.12, 'square', 0.07, 0.06) },
    boost: () => tone(180, 900, 0.45, 'sawtooth', 0.06),
    throw: () => tone(700, 250, 0.18, 'triangle', 0.08),
    deliver: () => { tone(660, 660, 0.08, 'triangle', 0.1); tone(990, 990, 0.16, 'triangle', 0.1, 0.08) },
    bump: () => tone(140, 60, 0.2, 'square', 0.1),
    beep: hi => tone(hi ? 880 : 440, hi ? 880 : 440, hi ? 0.4 : 0.15, 'square', 0.08),
    jump: () => tone(300, 600, 0.2, 'triangle', 0.08),
  }
}
