const sound = ref(import.meta.client ? localStorage.getItem('sound') !== 'off' : true)
const effects = ref(import.meta.client ? localStorage.getItem('effects') !== 'off' : true)
const champion = ref(import.meta.client && localStorage.getItem('champion') === 'ice' ? 'ice' : 'fire')

let audio = null
let master = null
let noiseBuffer = null
let ambience = null
let crunch = null
let dry = null // straight to the speakers, without the arena's stone echo

// Builds a decaying-noise impulse so every sound rings like a stone arena.
function cave(seconds = 2.8) {
  const len = audio.sampleRate * seconds
  const buf = audio.createBuffer(2, len, audio.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6
  }
  return buf
}

function engine() {
  if (!audio) {
    audio = new AudioContext()
    master = audio.createGain()
    master.gain.value = 0.85
    const comp = audio.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.ratio.value = 5
    master.connect(comp).connect(audio.destination)
    dry = comp
    const verb = audio.createConvolver()
    verb.buffer = cave()
    const wet = audio.createGain()
    wet.gain.value = 0.32
    master.connect(verb).connect(wet).connect(comp)
    noiseBuffer = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    crunch = audio.createWaveShaper()
    const curve = new Float32Array(1024)
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1
      curve[i] = Math.tanh(x * 6)
    }
    crunch.curve = curve
    crunch.connect(master)
  }
  if (audio.state === 'suspended') audio.resume()
  return audio
}

function envelope(gain, t, vol, dur, attack = 0.02) {
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(vol, t + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
}

// lp = low-pass cutoff in Hz (0 = none); dist = route through the distortion.
function tone(freq, at, dur, type = 'sine', vol = 0.1, slideTo = 0, lp = 0, dist = false, attack = 0.02) {
  const t = audio.currentTime + at
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
  envelope(gain, t, vol, dur, attack)
  let node = osc
  if (lp) {
    const f = audio.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = lp
    node = node.connect(f)
  }
  node.connect(gain).connect(dist ? crunch : master)
  osc.start(t)
  osc.stop(t + dur + 0.05)
}

function noise(dur, at, freq, vol, type = 'lowpass', attack = 0.01, sweepTo = 0) {
  const t = audio.currentTime + at
  const src = audio.createBufferSource()
  const filter = audio.createBiquadFilter()
  const gain = audio.createGain()
  src.buffer = noiseBuffer
  filter.type = type
  filter.frequency.setValueAtTime(freq, t)
  if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t + dur)
  envelope(gain, t, vol, dur, attack)
  src.connect(filter).connect(gain).connect(master)
  src.start(t, Math.random(), dur + 0.05)
}

// A war drum: a pitch-dropping body plus a skin slap.
function drum(at, freq = 60, vol = 0.5) {
  tone(freq * 2.6, at, 0.5, 'sine', vol, freq, 0, false, 0.004)
  noise(0.08, at, 900, vol * 0.4, 'lowpass', 0.002)
}

// Blade-on-blade: inharmonic metal partials that ring out.
function metal(at, base = 1180, vol = 0.07) {
  ;[1, 1.47, 2.09, 2.76, 3.41].forEach((k, i) => tone(base * k * (0.98 + Math.random() * 0.04), at, 0.9 - i * 0.12, 'sine', vol / (1 + i * 0.4), 0, 0, false, 0.002))
  noise(0.06, at, 3000, vol * 2.2, 'highpass', 0.002)
}

// Dark brass: a sawtooth power chord through a closing low-pass.
function brass(at, root, dur = 0.9, vol = 0.06) {
  ;[root, root * 1.5, root * 2].forEach((f) => {
    tone(f, at, dur, 'sawtooth', vol, 0, 900, false, 0.06)
    tone(f * 1.006, at, dur, 'sawtooth', vol * 0.7, 0, 700, false, 0.06)
  })
}

const SFX = {
  click: () => { tone(160, 0, 0.07, 'triangle', 0.09, 90); noise(0.03, 0, 2400, 0.06, 'highpass', 0.002) },
  yes: () => { drum(0, 70, 0.5); metal(0.02, 1320, 0.05); brass(0.05, 146.8, 0.6, 0.04) },
  no: () => { drum(0, 50, 0.55); brass(0, 87.3, 0.8, 0.05); tone(92.5, 0, 0.8, 'sawtooth', 0.05, 70, 500) },
  maybe: () => { tone(311, 0, 1.1, 'sine', 0.05, 300); tone(440, 0.05, 1.1, 'sine', 0.04, 425); noise(0.9, 0, 3000, 0.04, 'bandpass', 0.3) },
  hint: () => { [880, 659.3, 523.3, 415.3, 329.6].forEach((f, i) => tone(f, i * 0.11, 1.2, 'triangle', 0.06)); noise(1.2, 0, 5000, 0.03, 'highpass', 0.5) },
  hit: () => { tone(110, 0, 0.25, 'square', 0.35, 40, 1200, true, 0.003); noise(0.22, 0, 1800, 0.45, 'lowpass', 0.002); drum(0, 55, 0.35) },
  clash: () => { metal(0, 1180 + Math.random() * 300, 0.08); noise(0.12, 0, 1400, 0.25, 'bandpass', 0.002) },
  whoosh: () => noise(0.32, 0, 400, 0.28, 'bandpass', 0.12, 2600),
  fire: () => { noise(0.7, 0, 900, 0.3, 'lowpass', 0.05, 300); for (let i = 0; i < 6; i++) noise(0.03, Math.random() * 0.5, 2500, 0.12, 'highpass', 0.002) },
  ice: () => { [2093, 2637, 3136, 3951].forEach((f, i) => tone(f, i * 0.04, 0.6, 'sine', 0.03)); noise(0.5, 0, 6000, 0.08, 'highpass', 0.01, 9000) },
  gong: () => { [98, 143.6, 211, 287.5, 401].forEach((f, i) => tone(f, 0, 4.5, 'sine', 0.13 / (i + 1), f * 0.99)); noise(0.15, 0, 2500, 0.12, 'highpass') },
  ko: () => { drum(0, 40, 0.8); tone(65, 0, 2.2, 'sawtooth', 0.12, 30, 300, true); noise(2, 0.02, 160, 0.5, 'lowpass', 0.01); metal(0.03, 900, 0.05) },
  fight: () => { drum(0, 55, 0.6); drum(0.18, 55, 0.6); brass(0.3, 73.4, 1.4, 0.07); SFX.gong() },
  thunder: () => { noise(3, 0, 180, 0.6, 'lowpass', 0.05); noise(0.5, 0.05, 1600, 0.25); noise(2, 0.6, 120, 0.4, 'lowpass', 0.3) },
  heartbeat: () => { tone(62, 0, 0.18, 'sine', 0.45, 40); tone(56, 0.24, 0.2, 'sine', 0.36, 36) },
  death: () => {
    drum(0, 40, 0.8)
    tone(73, 0, 3.2, 'sawtooth', 0.11, 28, 600)
    tone(77.8, 0, 3.2, 'sawtooth', 0.09, 30, 600)
    // a falling, wordless choir
    ;[293.7, 349.2, 440].forEach((f) => { tone(f, 0.3, 2.8, 'triangle', 0.035, f * 0.5, 0, false, 0.5); tone(f * 1.004, 0.3, 2.8, 'triangle', 0.03, f * 0.5, 0, false, 0.5) })
    noise(2.6, 0, 260, 0.5, 'lowpass', 0.05)
    noise(1.5, 1.2, 90, 0.4, 'lowpass', 0.4)
  },
  victory: () => {
    ;[0, 0.14, 0.28, 0.42].forEach((t) => drum(t, 60, 0.5))
    brass(0.42, 73.4, 0.5, 0.06) // D
    brass(0.9, 87.3, 0.5, 0.06) // F
    brass(1.38, 98, 0.45, 0.06) // G
    brass(1.8, 110, 2.2, 0.075) // A
    drum(1.8, 45, 0.8)
    setTimeout(() => SFX.gong(), 1800)
  }
}

function play(name) {
  if (!sound.value || !import.meta.client || !SFX[name]) return
  try {
    engine()
    SFX[name]()
  } catch {}
}

function startAmbience() {
  if (!sound.value || ambience || !import.meta.client) return
  try {
    engine()
    const out = audio.createGain()
    out.gain.setValueAtTime(0.0001, audio.currentTime)
    out.gain.exponentialRampToValueAtTime(1, audio.currentTime + 4)
    out.connect(master)

    const droneFilter = audio.createBiquadFilter()
    droneFilter.type = 'lowpass'
    droneFilter.frequency.value = 200
    const droneGain = audio.createGain()
    droneGain.gain.value = 0.045
    droneFilter.connect(droneGain).connect(out)
    const oscs = [55, 55.35, 82.4].map((f) => {
      const o = audio.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = f
      o.connect(droneFilter)
      o.start()
      return o
    })
    const lfo = audio.createOscillator()
    const lfoGain = audio.createGain()
    lfo.frequency.value = 0.06
    lfoGain.gain.value = 80
    lfo.connect(lfoGain).connect(droneFilter.frequency)
    lfo.start()

    const wind = audio.createBufferSource()
    wind.buffer = noiseBuffer
    wind.loop = true
    const windFilter = audio.createBiquadFilter()
    windFilter.type = 'bandpass'
    windFilter.frequency.value = 420
    windFilter.Q.value = 0.8
    const windGain = audio.createGain()
    windGain.gain.value = 0.035
    const windLfo = audio.createOscillator()
    const windLfoGain = audio.createGain()
    windLfo.frequency.value = 0.11
    windLfoGain.gain.value = 260
    windLfo.connect(windLfoGain).connect(windFilter.frequency)
    wind.connect(windFilter).connect(windGain).connect(out)
    wind.start()
    windLfo.start()

    // far-off war drums every few seconds
    const drums = setInterval(() => {
      if (!sound.value || document.hidden) return
      const t0 = Math.random() * 0.3
      drum(t0, 48, 0.12)
      drum(t0 + 0.32, 48, 0.09)
      if (Math.random() < 0.4) drum(t0 + 0.64, 44, 0.14)
    }, 4200)

    ambience = { out, nodes: [...oscs, lfo, wind, windLfo], drums }
  } catch {}
}

function stopAmbience() {
  if (!ambience) return
  const { out, nodes, drums } = ambience
  ambience = null
  clearInterval(drums)
  try {
    out.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.8)
    setTimeout(() => nodes.forEach((n) => n.stop()), 900)
  } catch {}
}

function toggleSound() {
  sound.value = !sound.value
  localStorage.setItem('sound', sound.value ? 'on' : 'off')
  if (sound.value) {
    play('click')
    startAmbience()
  } else {
    stopAmbience()
  }
}

function toggleEffects() {
  effects.value = !effects.value
  localStorage.setItem('effects', effects.value ? 'on' : 'off')
}

function chooseChampion(kind) {
  champion.value = kind === 'ice' ? 'ice' : 'fire'
  localStorage.setItem('champion', champion.value)
}

// ---------- the realm outdoors: wind, crickets, the altar fire, footsteps ----------
// Lives while the realm is open. update() is called every frame with how far the fire is and
// whether a foot just touched the ground; the mute button silences it like everything else.
function realmSounds() {
  if (!import.meta.client) return null
  try { engine() } catch { return null }
  const now = () => audio.currentTime
  const out = audio.createGain()
  out.gain.value = 0.0001
  out.connect(dry)
  const loop = (filterType, freq, q, vol) => {
    const src = audio.createBufferSource()
    src.buffer = noiseBuffer
    src.loop = true
    src.playbackRate.value = 0.7 + Math.random() * 0.6
    const f = audio.createBiquadFilter()
    f.type = filterType
    f.frequency.value = freq
    f.Q.value = q
    const g = audio.createGain()
    g.gain.value = vol
    src.connect(f).connect(g).connect(out)
    src.start()
    return { src, f, g }
  }
  // wind over the grass, in slow gusts
  const wind = loop('bandpass', 380, 0.6, 0.05)
  const windHi = loop('highpass', 2600, 0.5, 0.006)
  const gust = audio.createOscillator()
  const gustDepth = audio.createGain()
  gust.frequency.value = 0.07
  gustDepth.gain.value = 0.035
  gust.connect(gustDepth).connect(wind.g.gain)
  gust.start()
  // the altar fire: a low roar and crackles, louder near the centre
  const roar = loop('lowpass', 260, 0.7, 0)
  const fireBus = audio.createGain()
  fireBus.gain.value = 0
  fireBus.connect(out)
  let fireLevel = 0
  const crackle = () => {
    if (fireLevel < 0.02) return
    const t = now() + Math.random() * 0.05
    const src = audio.createBufferSource()
    src.buffer = noiseBuffer
    const f = audio.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = 1500 + Math.random() * 3500
    f.Q.value = 3
    const g = audio.createGain()
    const vol = (0.05 + Math.random() * 0.22) * fireLevel
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03 + Math.random() * 0.06)
    src.connect(f).connect(g).connect(fireBus)
    src.start(t, Math.random() * 2, 0.15)
  }
  // crickets: short trills from different places in the dark
  const chirp = () => {
    const t = now() + 0.05
    const freq = 3900 + Math.random() * 900
    const pan = audio.createStereoPanner ? audio.createStereoPanner() : null
    const vol = 0.006 + Math.random() * 0.01
    const pulses = 3 + Math.floor(Math.random() * 3)
    const osc = audio.createOscillator()
    osc.frequency.value = freq
    const g = audio.createGain()
    g.gain.setValueAtTime(0.0001, t)
    for (let i = 0; i < pulses; i++) {
      const p = t + i * 0.045
      g.gain.setValueAtTime(0.0001, p)
      g.gain.linearRampToValueAtTime(vol, p + 0.008)
      g.gain.linearRampToValueAtTime(0.0001, p + 0.03)
    }
    osc.connect(g)
    if (pan) { pan.pan.value = Math.random() * 2 - 1; g.connect(pan).connect(out) } else g.connect(out)
    osc.start(t)
    osc.stop(t + pulses * 0.045 + 0.05)
  }
  const timers = [
    setInterval(() => { if (sound.value && !document.hidden) for (let i = 0; i < 3; i++) if (Math.random() < 0.6) crackle() }, 70),
    setInterval(() => { if (sound.value && !document.hidden && Math.random() < 0.55) chirp() }, 420)
  ]
  // a footstep on dry ground and grass
  function step(speed) {
    const t = now()
    const vol = Math.min(1, speed / 4) * 0.16
    const thud = audio.createBufferSource()
    thud.buffer = noiseBuffer
    const lf = audio.createBiquadFilter()
    lf.type = 'lowpass'
    lf.frequency.value = 500 + Math.random() * 200
    const g = audio.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12)
    thud.connect(lf).connect(g).connect(out)
    thud.start(t, Math.random() * 2, 0.2)
    const rustle = audio.createBufferSource()
    rustle.buffer = noiseBuffer
    const hf = audio.createBiquadFilter()
    hf.type = 'bandpass'
    hf.frequency.value = 3200 + Math.random() * 1500
    hf.Q.value = 0.9
    const g2 = audio.createGain()
    g2.gain.setValueAtTime(0.0001, t)
    g2.gain.exponentialRampToValueAtTime(vol * 0.35, t + 0.02)
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.18)
    rustle.connect(hf).connect(g2).connect(out)
    rustle.start(t, Math.random() * 2, 0.25)
  }
  if (ambience) ambience.out.gain.setTargetAtTime(0.25, now(), 1) // the arena hum fades back
  let on = false
  return {
    update({ fireDist = 99, stepped = false, speed = 0 } = {}) {
      if (audio.state === 'suspended') return
      if (on !== sound.value) {
        on = sound.value
        out.gain.setTargetAtTime(on ? 1 : 0.0001, now(), on ? 1.2 : 0.15)
      }
      fireLevel = Math.max(0, Math.min(1, 1 - (fireDist - 3) / 15)) ** 1.6
      roar.g.gain.setTargetAtTime(fireLevel * 0.09, now(), 0.3)
      fireBus.gain.setTargetAtTime(fireLevel, now(), 0.3)
      if (stepped && on) step(speed)
    },
    stop() {
      timers.forEach(clearInterval)
      if (ambience && sound.value) ambience.out.gain.setTargetAtTime(1, now(), 1)
      out.gain.setTargetAtTime(0.0001, now(), 0.2)
      setTimeout(() => {
        ;[wind.src, windHi.src, roar.src, gust].forEach((n) => { try { n.stop() } catch {} })
        out.disconnect()
      }, 1200)
    }
  }
}

export function useSettings() {
  return { sound, effects, champion, toggleSound, toggleEffects, chooseChampion, play, startAmbience, realmSounds }
}
