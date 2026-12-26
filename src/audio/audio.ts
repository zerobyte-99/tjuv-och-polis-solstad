/** All sound is synthesised locally with Web Audio. Nothing is created before the first user gesture. */
import type { Sim } from '../sim/sim'

type Wave = OscillatorType
export class Sound {
  ctx: AudioContext | null = null
  private master!: GainNode
  private fx!: GainNode
  private music!: GainNode
  private noise!: AudioBuffer
  private engine!: { o: OscillatorNode; g: GainNode }
  private rotor!: { src: AudioBufferSourceNode; g: GainNode; lfo: OscillatorNode }
  private step = 0
  private siren = 0
  private beat = 0
  private nextBeat = 0
  played: string[] = []

  unlock(settings: { music: number; effects: number; muted: boolean }) {
    try {
      if (!this.ctx) this.build()
      if (this.ctx!.state === 'suspended' && !document.hidden) void this.ctx!.resume()
      this.mix(settings)
    } catch { this.ctx = null }
  }
  private build() {
    const ctx = (this.ctx = new AudioContext())
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -14; limiter.ratio.value = 8
    limiter.connect(ctx.destination)
    this.master = ctx.createGain(); this.master.connect(limiter)
    this.fx = ctx.createGain(); this.fx.connect(this.master)
    this.music = ctx.createGain(); this.music.connect(this.master)
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0, last = 0; i < data.length; i++) data[i] = last = (last + (Math.random() * 2 - 1) * 0.35) * 0.92
    const o = ctx.createOscillator(), g = ctx.createGain(), low = ctx.createBiquadFilter()
    o.type = 'sawtooth'; low.type = 'lowpass'; low.frequency.value = 340; g.gain.value = 0
    o.connect(low).connect(g).connect(this.fx); o.start()
    this.engine = { o, g }
    const src = ctx.createBufferSource(), rg = ctx.createGain(), chop = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain()
    src.buffer = this.noise; src.loop = true; rg.gain.value = 0; chop.gain.value = 0.5; lfo.frequency.value = 13; depth.gain.value = 0.5
    lfo.connect(depth).connect(chop.gain); src.connect(chop).connect(rg).connect(this.fx); src.start(); lfo.start()
    this.rotor = { src, g: rg, lfo }
  }
  mix(s: { music: number; effects: number; muted: boolean }) {
    if (!this.ctx) return
    this.master.gain.value = s.muted ? 0 : 1
    this.fx.gain.value = s.effects
    this.music.gain.value = s.music * 0.5
  }
  private tone(hz: number, dur: number, type: Wave = 'sine', delay = 0, end = hz, vol = 0.14, out = this.fx) {
    const c = this.ctx!, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain()
    o.type = type
    o.frequency.setValueAtTime(hz, t)
    o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + dur)
    g.gain.setValueAtTime(0.001, t)
    g.gain.linearRampToValueAtTime(vol, t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(g).connect(out)
    o.start(t); o.stop(t + dur + 0.02)
    o.onended = () => { o.disconnect(); g.disconnect() }
  }
  private hiss(dur: number, freq: number, vol = 0.25, delay = 0, type: BiquadFilterType = 'bandpass') {
    const c = this.ctx!, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
    s.buffer = this.noise; f.type = type; f.frequency.value = freq
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    s.connect(f).connect(g).connect(this.fx)
    s.start(t, Math.random() * 0.5, dur + 0.02)
    s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect() }
  }
  sfx(name: string) {
    this.played.push(name)
    if (this.played.length > 40) this.played.shift()
    if (!this.ctx) return
    const seq = (notes: number[], gap: number, type: Wave = 'triangle', len = gap * 1.6, vol = 0.14) => notes.forEach((n, i) => this.tone(n, len, type, i * gap, n, vol))
    if (name.startsWith('listen:')) {
      const [, what, v] = name.split(':'), vol = Number(v) * 0.3
      if (what === 'meow') this.tone(760, 0.5, 'sawtooth', 0, 430, vol * 0.5)
      else if (what === 'drum') { this.tone(150, 0.25, 'sine', 0, 60, vol); this.tone(150, 0.25, 'sine', 0.3, 60, vol) }
      else seq([660, 880, 660], 0.14, 'square', 0.12, vol * 0.4)
      return
    }
    switch (name) {
      case 'click': return this.tone(440, 0.07, 'sine', 0, 520, 0.08)
      case 'tick': return this.tone(720, 0.08, 'triangle')
      case 'alert': return seq([655, 896, 655, 896], 0.16, 'square', 0.13, 0.07)
      case 'radio': this.hiss(0.18, 2200, 0.2); return seq([1200, 900], 0.1, 'square', 0.07, 0.05)
      case 'enter': seq([523, 784], 0.09); return this.hiss(0.1, 500, 0.3)
      case 'rotor': return this.hiss(0.9, 260, 0.35, 0, 'lowpass')
      case 'land': return this.tone(150, 0.3, 'sine', 0, 60, 0.3)
      case 'crash': this.hiss(0.35, 900, 0.6); return this.tone(120, 0.3, 'square', 0, 45, 0.2)
      case 'topple': this.hiss(0.22, 1700, 0.35); return this.tone(260, 0.2, 'triangle', 0, 110)
      case 'bump': return this.tone(180, 0.28, 'sine', 0, 70, 0.28)
      case 'repair': return [0, 0.13, 0.26].forEach(d => { this.hiss(0.06, 3000, 0.3, d); this.tone(980, 0.06, 'square', d, 640, 0.05) })
      case 'cuffs': this.hiss(0.05, 4000, 0.5); this.hiss(0.05, 4000, 0.5, 0.14); return seq([1500, 1900], 0.14, 'square', 0.06, 0.05)
      case 'strip': return [0, 0.05, 0.1, 0.15, 0.2].forEach(d => this.hiss(0.05, 3200, 0.3, d))
      case 'stop': return this.tone(600, 0.5, 'sawtooth', 0, 160, 0.1)
      case 'spray': return this.hiss(0.45, 3800, 0.35, 0, 'highpass')
      case 'sneeze': this.tone(420, 0.25, 'triangle', 0, 640); return this.hiss(0.3, 1500, 0.5, 0.26)
      case 'fart': for (let i = 0; i < 9; i++) this.tone(130 - i * 7 + (i % 2) * 25, 0.09, 'sawtooth', i * 0.065, 70 - i * 3, 0.16); return this.hiss(0.6, 220, 0.45, 0, 'lowpass')
      case 'boing': return this.tone(180, 0.45, 'sine', 0, 720, 0.25)
      case 'party': seq([523, 659, 784, 1047, 784, 1047, 1319], 0.11); return this.hiss(0.5, 5000, 0.2, 0.1, 'highpass')
      case 'whoosh': return this.hiss(0.6, 700, 0.3)
      case 'splat': this.hiss(0.3, 350, 0.7, 0, 'lowpass'); return this.tone(200, 0.2, 'sine', 0, 60, 0.2)
      case 'stink': return this.tone(261, 0.8, 'triangle', 0, 80, 0.16)
      case 'pickup': return seq([660, 880, 1175], 0.07)
      case 'stage': return seq([587, 880], 0.12)
      case 'cheer': return seq([523, 659, 784, 1047], 0.1)
      case 'fanfare': seq([523, 523, 523, 659, 784, 659, 784, 1047], 0.13, 'triangle', 0.22, 0.16); return this.hiss(0.6, 6000, 0.12, 0.9, 'highpass')
      case 'sad': return seq([392, 330, 262], 0.18, 'sine', 0.3)
      case 'retry': return seq([350, 440], 0.12, 'sine')
      case 'bark': return [0, 0.22].forEach(d => { this.tone(520, 0.12, 'sawtooth', d, 270, 0.12); this.hiss(0.07, 900, 0.3, d) })
      case 'meow': return this.tone(820, 0.6, 'sawtooth', 0, 440, 0.09)
      case 'bell': case 'horn2': return [0, 0.2].forEach(d => { this.tone(2100, 0.35, 'sine', d, 2100, 0.1); this.tone(3150, 0.25, 'sine', d, 3150, 0.04) })
      case 'horn0': return [0, 0.22].forEach(d => { this.tone(392, 0.18, 'square', d, 392, 0.07); this.tone(494, 0.18, 'square', d, 494, 0.07) })
      case 'horn1': return [0, 0.2, 0.4].forEach(d => this.tone(520, 0.15, 'sawtooth', d, 300, 0.11))
      case 'horn3': for (let i = 0; i < 10; i++) this.hiss(0.09, 420, 0.5, i * 0.055); return this.tone(110, 0.5, 'sine', 0.6, 55, 0.4)
      case 'footstep': return this.hiss(0.06, 420, 0.16)
    }
  }
  update(sim: Sim, dt: number) {
    const c = this.ctx
    if (!c || c.state !== 'running') return
    const s = sim.s, live = !sim.paused && !s.puzzle
    const ground = live && s.scene === 'city' && s.seated && s.vehicle !== 'heli' && s.hp[s.vehicle] > 0
    const speed = Math.abs(s.speed)
    this.engine.o.frequency.setTargetAtTime((s.vehicle === 'bike' ? 68 : 46) + speed * (s.builds[s.vehicle].turbo ? 9 : 6.5), c.currentTime, 0.08)
    this.engine.g.gain.setTargetAtTime(ground ? 0.025 + Math.min(speed, 18) * 0.0025 : 0, c.currentTime, 0.1)
    const flying = live && s.scene === 'city' && sim.flying
    this.rotor.g.gain.setTargetAtTime(flying ? 0.14 : 0, c.currentTime, 0.2)
    this.rotor.lfo.frequency.setTargetAtTime(11 + speed * 0.3, c.currentTime, 0.2)
    if (live && s.siren && s.scene === 'city') { this.siren -= dt; if (this.siren <= 0) { this.siren = 0.9; this.tone(590, 0.45, 'triangle', 0, 820, 0.09); this.tone(820, 0.45, 'triangle', 0.45, 590, 0.09) } }
    if (live && !s.seated && s.speed > 1 && s.scene !== 'garage') { this.step -= dt * s.speed; if (this.step <= 0) { this.step = 1.7; this.sfx('footstep') } }
    // A short original theme: a light pentatonic melody over a soft bass.
    if (s.settings.music > 0 && !s.settings.muted && c.currentTime >= this.nextBeat) {
      const tune = [392, 0, 440, 523, 587, 0, 523, 440, 392, 0, 330, 392, 440, 0, 0, 0, 523, 0, 587, 659, 784, 0, 659, 587, 523, 0, 440, 392, 392, 0, 0, 0]
      const i = this.beat++ % tune.length, len = s.scene === 'station' ? 0.3 : 0.26
      if (tune[i]) this.tone(tune[i], len * 1.3, 'triangle', 0, tune[i], 0.05, this.music)
      if (i % 4 === 0) this.tone([131, 110, 147, 98][(i / 8) | 0], len * 3, 'sine', 0, undefined, 0.09, this.music)
      this.nextBeat = c.currentTime + len
    }
  }
  suspend() { void this.ctx?.suspend() }
  resume() { if (this.ctx && !document.hidden) void this.ctx.resume() }
  dispose() { void this.ctx?.close(); this.ctx = null }
}
/** Optional spoken Swedish, only with a voice installed on the device. */
export function speak(text: string, enabled: boolean) {
  if (!enabled || !('speechSynthesis' in window)) return
  const voice = speechSynthesis.getVoices().find(v => v.localService && v.lang.toLowerCase().startsWith('sv'))
  if (!voice) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.voice = voice; u.lang = voice.lang; u.rate = 0.95
  speechSynthesis.speak(u)
}
