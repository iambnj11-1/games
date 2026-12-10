// All sound is made live with the Web Audio API: no MP3 files needed.
// Browsers block audio until the player clicks something, so the audio
// context is created on the first sound after a click.

let ctx = null
let master = null
let musicGain = null
let muted = false // one switch for music and sound effects
let volume = 0.8
let musicOn = true
let musicTimer = null
let nextBeatTime = 0
let step = 0

function ac() {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = muted ? 0 : 0.75 * volume
    master.connect(ctx.destination)
    musicGain = ctx.createGain()
    musicGain.gain.value = 0.22
    musicGain.connect(master)
  }
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

const jitter = () => 0.95 + Math.random() * 0.1

function tone({ freq = 440, type = 'sine', dur = 0.15, vol = 0.3, slide = 0, delay = 0, dest } = {}) {
  const c = ac()
  if (!c || muted) return
  const t = c.currentTime + delay
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq * jitter(), t)
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur)
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  o.connect(g).connect(dest || master)
  o.start(t)
  o.stop(t + dur + 0.02)
}

function noise({ dur = 0.1, vol = 0.3, filter = 1200, type = 'lowpass', delay = 0, dest } = {}) {
  const c = ac()
  if (!c || muted) return
  const t = c.currentTime + delay
  const len = Math.max(1, Math.floor(c.sampleRate * dur))
  const buf = c.createBuffer(1, len, c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len)
  const src = c.createBufferSource()
  src.buffer = buf
  const f = c.createBiquadFilter()
  f.type = type
  f.frequency.value = filter * jitter()
  const g = c.createGain()
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  src.connect(f).connect(g).connect(dest || master)
  src.start(t)
}

export const sfx = {
  click: () => tone({ freq: 660, type: 'square', dur: 0.04, vol: 0.08 }),
  hover: () => tone({ freq: 880, type: 'sine', dur: 0.03, vol: 0.03 }),
  draw: () => noise({ dur: 0.06, vol: 0.12, filter: 3000, type: 'highpass' }),
  card: () => {
    noise({ dur: 0.08, vol: 0.2, filter: 2500, type: 'bandpass' })
    tone({ freq: 300, type: 'triangle', dur: 0.08, vol: 0.12, slide: 200 })
  },
  hit: () => {
    noise({ dur: 0.12, vol: 0.35, filter: 900 })
    tone({ freq: 160, type: 'square', dur: 0.1, vol: 0.18, slide: -90 })
  },
  heavy: () => {
    noise({ dur: 0.3, vol: 0.5, filter: 500 })
    tone({ freq: 90, type: 'sawtooth', dur: 0.35, vol: 0.3, slide: -50 })
  },
  block: () => {
    tone({ freq: 1200, type: 'triangle', dur: 0.08, vol: 0.15 })
    tone({ freq: 1800, type: 'sine', dur: 0.12, vol: 0.08, delay: 0.02 })
  },
  cover: () => {
    tone({ freq: 520, type: 'triangle', dur: 0.1, vol: 0.14 })
    tone({ freq: 780, type: 'triangle', dur: 0.12, vol: 0.1, delay: 0.05 })
  },
  bleed: () => tone({ freq: 220, type: 'sine', dur: 0.2, vol: 0.18, slide: -120 }),
  buff: () => {
    tone({ freq: 440, type: 'square', dur: 0.08, vol: 0.08 })
    tone({ freq: 660, type: 'square', dur: 0.1, vol: 0.08, delay: 0.07 })
  },
  debuff: () => tone({ freq: 300, type: 'sawtooth', dur: 0.2, vol: 0.1, slide: -150 }),
  cash: () => {
    tone({ freq: 1320, type: 'square', dur: 0.06, vol: 0.08 })
    tone({ freq: 1760, type: 'square', dur: 0.12, vol: 0.08, delay: 0.06 })
  },
  heal: () => {
    tone({ freq: 523, type: 'sine', dur: 0.15, vol: 0.12 })
    tone({ freq: 784, type: 'sine', dur: 0.2, vol: 0.12, delay: 0.1 })
  },
  death: () => {
    noise({ dur: 0.4, vol: 0.3, filter: 400 })
    tone({ freq: 200, type: 'sawtooth', dur: 0.5, vol: 0.15, slide: -170 })
  },
  turn: () => tone({ freq: 392, type: 'triangle', dur: 0.12, vol: 0.1 }),
  victory: () => [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, type: 'square', dur: 0.18, vol: 0.1, delay: i * 0.1 })),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone({ freq: f, type: 'sawtooth', dur: 0.3, vol: 0.1, delay: i * 0.18 })),
  boss: () => {
    tone({ freq: 55, type: 'sawtooth', dur: 1.2, vol: 0.3, slide: 20 })
    noise({ dur: 1, vol: 0.2, filter: 200 })
    tone({ freq: 110, type: 'square', dur: 0.8, vol: 0.1, delay: 0.3 })
  },
  error: () => tone({ freq: 150, type: 'square', dur: 0.12, vol: 0.1 }),
}

// ---------------------------------------------------------------- background beat
// A simple boom-bap loop: kick, snare, hats and a minor bass line at 86 BPM.

const BPM = 86
const BASS = [55, 0, 0, 55, 0, 0, 65.4, 0, 49, 0, 0, 49, 0, 0, 43.65, 0]

function scheduleStep(time) {
  const c = ctx
  const s = step % 16
  const dest = musicGain
  const at = (fn) => fn(Math.max(0, time - c.currentTime))
  if (s === 0 || s === 10) at((d) => tone({ freq: 120, type: 'sine', dur: 0.25, vol: 0.9, slide: -80, delay: d, dest }))
  if (s === 4 || s === 12) at((d) => noise({ dur: 0.16, vol: 0.45, filter: 1800, type: 'bandpass', delay: d, dest }))
  if (s % 2 === 0) at((d) => noise({ dur: 0.03, vol: s % 4 === 2 ? 0.18 : 0.1, filter: 7000, type: 'highpass', delay: d, dest }))
  if (BASS[s]) at((d) => tone({ freq: BASS[s], type: 'triangle', dur: 0.3, vol: 0.5, delay: d, dest }))
  step += 1
}

function tick() {
  const c = ctx
  if (!c) return
  const stepDur = 60 / BPM / 4
  while (nextBeatTime < c.currentTime + 0.15) {
    scheduleStep(nextBeatTime)
    nextBeatTime += stepDur
  }
}

export function startMusic() {
  if (!musicOn || muted || musicTimer) return
  const c = ac()
  if (!c) return
  nextBeatTime = c.currentTime + 0.05
  step = 0
  musicTimer = setInterval(tick, 50)
}

export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer)
  musicTimer = null
}

/** Turn all sound (music and effects) off or on. */
export function setMuted(value) {
  muted = value
  if (master) master.gain.value = value ? 0 : 0.75 * volume
  if (value) stopMusic()
}

/** Master volume, 0 to 1. */
export function setVolume(value) {
  volume = Math.max(0, Math.min(1, value))
  if (master && !muted) master.gain.value = 0.75 * volume
}

export function setMusic(value) {
  musicOn = value
  if (!value) stopMusic()
}
