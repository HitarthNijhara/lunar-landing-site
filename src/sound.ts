// Small synthesised sound kit (WebAudio, no files). Everything runs through one quiet master gain
// and respects a remembered mute switch. Audio only starts after the first user gesture.

let ctx: AudioContext | null = null
let master: GainNode | null = null
let noiseBuf: AudioBuffer | null = null
const listeners = new Set<(m: boolean) => void>()

let muted = (() => {
  try {
    return localStorage.getItem("lunar-muted") === "1"
  } catch {
    return false
  }
})()

const MASTER = 0.5 // overall level; each sound is quiet on top of this

function ac() {
  if (typeof window === "undefined") return null
  if (!ctx) {
    try {
      ctx = new AudioContext()
      master = ctx.createGain()
      master.gain.value = muted ? 0 : MASTER
      master.connect(ctx.destination)
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const d = noiseBuf.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    } catch {
      return null
    }
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {})
  return ctx
}

export const sound = {
  get muted() {
    return muted
  },
  setMuted(m: boolean) {
    muted = m
    try {
      localStorage.setItem("lunar-muted", m ? "1" : "0")
    } catch {
      /* storage blocked */
    }
    if (master && ctx) master.gain.setTargetAtTime(m ? 0 : MASTER, ctx.currentTime, 0.05)
    listeners.forEach((f) => f(m))
  },
  subscribe(f: (m: boolean) => void) {
    listeners.add(f)
    return () => {
      listeners.delete(f)
    }
  },
}

function tone(freq: number, dur: number, vol: number, type: OscillatorType = "sine", at = 0, glide?: number) {
  const c = ac()
  if (!c || !master || muted) return
  const t = c.currentTime + at
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(master)
  o.start(t)
  o.stop(t + dur + 0.02)
}

function noise(dur: number, vol: number, filter: BiquadFilterType, f0: number, f1?: number, q = 0.7) {
  const c = ac()
  if (!c || !master || !noiseBuf || muted) return
  const t = c.currentTime
  const s = c.createBufferSource()
  s.buffer = noiseBuf
  const bq = c.createBiquadFilter()
  bq.type = filter
  bq.Q.value = q
  bq.frequency.setValueAtTime(f0, t)
  if (f1) bq.frequency.exponentialRampToValueAtTime(f1, t + dur)
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  s.connect(bq).connect(g).connect(master)
  s.start(t)
  s.stop(t + dur + 0.05)
}

export const sfx = {
  click: () => tone(1250, 0.045, 0.05, "triangle"),
  hover: () => tone(2100, 0.025, 0.012, "sine"),
  tick: (speed = 0) => tone(900 + Math.min(1400, speed * 35), 0.035, 0.04, "triangle"),
  page: () => {
    noise(0.42, 0.05, "bandpass", 500, 2600, 1.2)
    tone(420, 0.25, 0.025, "sine", 0.04, 620)
  },
  open: () => {
    tone(660, 0.09, 0.035, "sine")
    tone(990, 0.12, 0.03, "sine", 0.05)
  },
  close: () => tone(700, 0.1, 0.03, "sine", 0, 440),
  beep: () => tone(1480, 0.08, 0.035, "square"),
  countdown: (go = false) => tone(go ? 1320 : 880, go ? 0.3 : 0.12, 0.05, "sine"),
  touchdown: () => {
    noise(0.35, 0.18, "lowpass", 380, 90)
    tone(70, 0.4, 0.12, "sine", 0, 45)
  },
  success: () => {
    ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.5, 0.04, "sine", i * 0.09))
  },
  crash: () => {
    noise(1.1, 0.3, "lowpass", 1400, 60)
    tone(55, 0.9, 0.16, "sawtooth", 0, 30)
  },
  pickup: () => {
    ;[880, 1174.66, 1567.98].forEach((f, i) => tone(f, 0.22, 0.045, "triangle", i * 0.06))
  },
  warn: () => tone(560, 0.14, 0.03, "square"),
  bump: (k = 0.5) => {
    noise(0.18, 0.08 + k * 0.14, "lowpass", 260, 80)
    tone(90, 0.16, 0.05 + k * 0.06, "sine", 0, 55)
  },
}

/** Continuous sounds (engine roar, rover motor): set level 0..1 every frame. */
export function loop(kind: "engine" | "motor") {
  let src: AudioScheduledSourceNode | null = null
  let gain: GainNode | null = null
  let filt: BiquadFilterNode | null = null
  const start = () => {
    const c = ac()
    if (!c || !master || !noiseBuf) return false
    gain = c.createGain()
    gain.gain.value = 0
    if (kind === "engine") {
      const s = c.createBufferSource()
      s.buffer = noiseBuf
      s.loop = true
      filt = c.createBiquadFilter()
      filt.type = "lowpass"
      filt.frequency.value = 300
      s.connect(filt).connect(gain)
      src = s
    } else {
      const o = c.createOscillator()
      o.type = "sawtooth"
      o.frequency.value = 60
      filt = c.createBiquadFilter()
      filt.type = "lowpass"
      filt.frequency.value = 500
      o.connect(filt).connect(gain)
      src = o
    }
    gain.connect(master)
    src.start()
    return true
  }
  return {
    set(level: number) {
      if (!src && level > 0.01 && !start()) return
      if (!ctx || !gain || !filt) return
      const t = ctx.currentTime
      const l = Math.max(0, Math.min(1, level))
      if (kind === "engine") {
        gain.gain.setTargetAtTime(l * 0.16, t, 0.06)
        filt.frequency.setTargetAtTime(180 + l * 700, t, 0.08)
      } else {
        gain.gain.setTargetAtTime(l * 0.03, t, 0.08)
        ;(src as OscillatorNode).frequency.setTargetAtTime(55 + l * 70, t, 0.08)
      }
    },
    stop() {
      try {
        src?.stop()
      } catch {
        /* already stopped */
      }
      src = null
    },
  }
}

// ---------------------------------------------------------------------------------------------
// Background score: a slow generative ambient piece. Detuned pads move through four chords
// (Dm9, B♭maj7, Fmaj9, C/E) under a long synthetic reverb, with a soft sub drone and the odd high
// "star" ping. Everything is synthesised, routed through the same master gain, so the sound
// toggle mutes it too.
// ---------------------------------------------------------------------------------------------

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const CHORDS = [
  [38, 53, 57, 60, 64], // Dm9
  [34, 50, 53, 57, 64], // B♭maj7(9)
  [41, 57, 60, 64, 67], // Fmaj9
  [40, 48, 55, 62, 64], // C/E add9
]
const STARS = [74, 76, 79, 81, 84, 86, 88]

let musicOn = false
let musicBus: GainNode | null = null
let reverb: ConvolverNode | null = null
let timers: number[] = []

function impulse(c: AudioContext, seconds: number) {
  const len = Math.floor(c.sampleRate * seconds)
  const b = c.createBuffer(2, len, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6
  }
  return b
}

function playChord(c: AudioContext, notes: number[], dur: number) {
  if (!musicBus || !reverb) return
  const t = c.currentTime
  const filt = c.createBiquadFilter()
  filt.type = "lowpass"
  filt.Q.value = 0.4
  filt.frequency.setValueAtTime(380, t)
  filt.frequency.linearRampToValueAtTime(1100, t + dur * 0.5)
  filt.frequency.linearRampToValueAtTime(420, t + dur)
  const env = c.createGain()
  env.gain.setValueAtTime(0.0001, t)
  env.gain.linearRampToValueAtTime(0.11, t + 4.5)
  env.gain.setValueAtTime(0.11, t + dur - 3)
  env.gain.linearRampToValueAtTime(0.0001, t + dur + 3.5)
  filt.connect(env)
  env.connect(musicBus)
  env.connect(reverb)
  notes.forEach((m, i) => {
    const bass = i === 0
    for (const det of bass ? [0] : [-7, 7]) {
      const o = c.createOscillator()
      o.type = bass ? "sine" : "sawtooth"
      o.frequency.value = hz(m)
      o.detune.value = det
      const g = c.createGain()
      g.gain.value = bass ? 0.5 : 0.07
      o.connect(g).connect(filt)
      o.start(t)
      o.stop(t + dur + 4)
    }
  })
}

function star(c: AudioContext) {
  if (!reverb) return
  const t = c.currentTime
  const o = c.createOscillator()
  o.type = "sine"
  o.frequency.value = hz(STARS[Math.floor(Math.random() * STARS.length)])
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.035, t + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2)
  o.connect(g).connect(reverb)
  o.start(t)
  o.stop(t + 2.4)
}

export const music = {
  get on() {
    return musicOn
  },
  start() {
    const c = ac()
    if (!c || !master || musicOn) return
    musicOn = true
    musicBus = c.createGain()
    musicBus.gain.setValueAtTime(0.0001, c.currentTime)
    musicBus.gain.linearRampToValueAtTime(0.32, c.currentTime + 6)
    musicBus.connect(master)
    reverb = c.createConvolver()
    reverb.buffer = impulse(c, 5)
    const wet = c.createGain()
    wet.gain.value = 0.9
    reverb.connect(wet).connect(musicBus)
    const DUR = 13
    let i = 0
    const next = () => {
      if (!musicOn) return
      playChord(c, CHORDS[i++ % CHORDS.length], DUR)
      timers.push(window.setTimeout(next, (DUR - 2) * 1000))
    }
    next()
    const twinkle = () => {
      if (!musicOn) return
      star(c)
      timers.push(window.setTimeout(twinkle, 2600 + Math.random() * 5200))
    }
    timers.push(window.setTimeout(twinkle, 3000))
  },
  stop() {
    musicOn = false
    timers.forEach(clearTimeout)
    timers = []
    if (musicBus && ctx) {
      const b = musicBus
      b.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.8)
      setTimeout(() => b.disconnect(), 4000)
    }
    musicBus = null
    reverb = null
  },
}
