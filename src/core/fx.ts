import type { Fx, Judge } from './types'

/** 五声音阶，和流行歌怎么叠都不刺耳 */
const MAJOR = [0, 2, 4, 7, 9], MINOR = [0, 3, 5, 7, 10]
const A5 = 880

/** 主音 0=C … 11=B，和 Song 里的一样 */
export interface Tone { tonic: number; minor: boolean }

/** 五声音阶里的第 step 个音是多少赫兹。0 是主音，5 是高八度的主音，可以是负数 */
export function pitchOf({ tonic, minor }: Tone, step: number): number {
  const above = (((tonic - 9) % 12) + 12) % 12, base = above > 6 ? above - 12 : above // 离 A 最近的那个主音
  return A5 * 2 ** ((base + 12 * Math.floor(step / 5) + (minor ? MINOR : MAJOR)[((step % 5) + 5) % 5]) / 12)
}

/** 音效全部现场合成。tone() 给出正在放的歌是什么调。喊话是录好的，另外给 */
export function makeFx(ctx: BaseAudioContext, out: AudioNode, tone: () => Tone, voice: Pick<Fx, 'say' | 'chant'>, room: AudioNode): Fx {
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), n = noise.getChannelData(0)
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1
  // 滋啦滋啦：肉下炭火那种，一粒一粒地炸
  const fry = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.9), ctx.sampleRate), f = fry.getChannelData(0)
  for (let i = 0, k = 0, v = 0; i < f.length; i++) { if (--k < 0) { k = 40 + Math.random() * 900; v = Math.random() ** 3 } v *= 0.9965; f[i] = (Math.random() * 2 - 1) * (0.1 + v) }

  // 鼓都从这里过：推一把，边上磨圆，听着更实
  const drum = ctx.createWaveShaper(), curve = new Float32Array(1025)
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / 512) - 1) * 1.9) / Math.tanh(1.9)
  drum.curve = curve; drum.connect(out)

  const pitch = (step: number) => pitchOf(tone(), step)
  /** 主和弦的三个音，小调的三度在音阶里靠前一位 */
  const triad = () => (tone().minor ? [0, 1, 3] : [0, 2, 3])

  /** 音量：一下子起来，再自然落下去 */
  function envelope(at: number, peak: number, fall: number, rise: number, tail: number, to: AudioNode = out): GainNode {
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(peak, at + rise)
    g.gain.exponentialRampToValueAtTime(peak * 0.001, at + rise + fall)
    g.connect(to)
    if (tail) { const s = ctx.createGain(); s.gain.value = tail; g.connect(s).connect(room) }
    return g
  }

  interface Note { type?: OscillatorType; to?: number; bend?: number; peak: number; fall: number; rise?: number; tail?: number; delay?: number; via?: AudioNode; detune?: number; /** 低通从几赫兹收到几赫兹 */ shut?: [number, number] }
  /** 一个音；给了 to 就在 bend 秒里滑到那个频率 */
  function note(freq: number, o: Note) {
    const at = ctx.currentTime + (o.delay ?? 0), rise = o.rise ?? 0.002, osc = ctx.createOscillator()
    osc.type = o.type ?? 'sine'
    osc.frequency.setValueAtTime(freq, at)
    if (o.detune) osc.detune.value = o.detune
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + (o.bend ?? o.fall))
    const env = envelope(at, o.peak, o.fall, rise, o.tail ?? 0, o.via)
    if (o.shut) {
      const q = ctx.createBiquadFilter()
      q.type = 'lowpass'; q.Q.value = 1.4
      q.frequency.setValueAtTime(o.shut[0], at); q.frequency.exponentialRampToValueAtTime(o.shut[1], at + o.fall)
      osc.connect(q).connect(env)
    } else osc.connect(env)
    osc.start(at)
    osc.stop(at + rise + o.fall)
  }

  /** 一口气声，过一个滤波器：拍手、镲、闷响都用它 */
  function burst(filter: BiquadFilterType, freq: number, o: { q?: number; peak: number; fall: number; tail?: number; delay?: number; from?: AudioBuffer }) {
    const at = ctx.currentTime + (o.delay ?? 0), src = ctx.createBufferSource(), f = ctx.createBiquadFilter()
    src.buffer = o.from ?? noise
    f.type = filter
    f.frequency.value = freq
    f.Q.value = o.q ?? 0.8
    src.connect(f).connect(envelope(at, o.peak, o.fall, 0.001, o.tail ?? 0))
    src.start(at, o.from ? 0 : Math.random() * 0.4)
    src.stop(at + o.fall + 0.01)
  }

  /** 短促的一下拨弦 */
  function pluck(freq: number, peak: number, fall: number, tail: number, delay = 0) {
    note(freq, { type: 'triangle', peak, fall, tail, delay })
    note(freq * 2, { peak: peak * 0.35, fall: fall * 0.6, tail, delay })
    note(freq * 3, { peak: peak * 0.12, fall: fall * 0.25, delay })
  }

  /** 大鼓：先「啪」一下，再「咚」地沉下去 */
  function boom(peak: number, fall: number, deep = 44) {
    note(210, { to: deep, bend: 0.075, peak, fall, via: drum })
    burst('highpass', 2600, { peak: peak * 0.3, fall: 0.012 })
  }
  /** 一屋子人一起拍手：前后错开几下，再拖一点尾巴 */
  function clap(peak: number, tail: number) {
    for (const [d, k] of [[0, 0.7], [0.009, 0.75], [0.019, 1]] as const) burst('bandpass', 1450, { q: 1.1, peak: peak * k, fall: d < 0.019 ? 0.02 : 0.15, tail, delay: d })
    burst('highpass', 4200, { peak: peak * 0.22, fall: 0.07, delay: 0.019 })
  }
  /** 亮堂堂的一下和弦，落在歌的调上 */
  function stab(steps: number[], peak: number, fall: number, tail: number) {
    for (const s of steps) for (const d of [-9, 9]) note(pitch(s) / 2, { type: 'sawtooth', detune: d, peak: peak / 2, fall, tail, rise: 0.003, shut: [5200, 700] })
  }
  /** 一串小铃铛往上跑 */
  const ring = (from: number, n: number, peak: number) => { for (let i = 0; i < n; i++) pluck(pitch(from + i), peak * (1 - i * 0.06), 0.32, 0.5, 0.03 + i * 0.034) }

  let swell: { src: AudioScheduledSourceNode[]; gain: GainNode } | undefined
  function calm() {
    if (!swell) return
    const now = ctx.currentTime, { src, gain } = swell
    gain.gain.cancelScheduledValues(now); gain.gain.setTargetAtTime(0, now, 0.008)
    for (const s of src) s.stop(now + 0.05)
    swell = undefined
  }

  const hits: Record<Judge, (combo: number) => void> = {
    perfect(combo) {
      const up = Math.min(1, combo / 28) // 连得越多越亮、越响
      boom(0.95, 0.34 + 0.16 * up)
      clap(0.6, 0.35 + 0.25 * up)
      stab([...triad(), 5], 0.17 + 0.05 * up, 0.2 + 0.14 * up, 0.3)
      burst('highpass', 6500, { peak: 0.1 + 0.16 * up, fall: 0.16 + 0.5 * up, tail: 0.4 })
      ring(5, 3 + Math.floor(up * 3), 0.1)
    },
    great(combo) {
      const up = Math.min(1, combo / 28)
      boom(0.8, 0.27)
      clap(0.42, 0.25)
      stab(triad(), 0.13, 0.17 + 0.06 * up, 0.2)
    },
    good() {
      boom(0.6, 0.2)
      burst('bandpass', 1300, { q: 0.9, peak: 0.26, fall: 0.07, tail: 0.1 })
      pluck(pitch(0), 0.1, 0.18, 0.1)
    },
    bad() {
      note(130, { to: 60, bend: 0.09, peak: 0.55, fall: 0.2, via: drum })
      burst('lowpass', 420, { peak: 0.35, fall: 0.12 })
      note(330, { type: 'triangle', to: 208, bend: 0.16, peak: 0.13, fall: 0.2, delay: 0.03 })
    },
    miss() {
      note(150, { type: 'triangle', to: 46, bend: 0.3, peak: 0.6, fall: 0.42, rise: 0.004, via: drum })
      burst('lowpass', 260, { peak: 0.45, fall: 0.24 })
      note(392, { type: 'sawtooth', to: 150, bend: 0.34, peak: 0.09, fall: 0.38, delay: 0.02, shut: [2200, 300] })
    },
  }

  return {
    key(i, of) {
      // 最后一个键总是落在主音上，长的一串就从更低的地方爬上来
      pluck(pitch(5 - (of - 1 - i)), 0.21, 0.17, 0.12)
      note(520, { to: 170, bend: 0.018, peak: 0.16, fall: 0.03 })
      burst('highpass', 5000, { peak: 0.06, fall: 0.02 })
    },
    wrong() {
      note(196, { type: 'triangle', to: 139, bend: 0.1, peak: 0.28, fall: 0.15 })
      burst('lowpass', 700, { peak: 0.2, fall: 0.06 })
    },
    rise(secs) {
      calm()
      if (secs < 0.14) return
      const at = ctx.currentTime, end = at + Math.min(1.6, secs), gain = ctx.createGain(), src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), osc = ctx.createOscillator(), low = ctx.createGain()
      src.buffer = noise; src.loop = true; f.type = 'bandpass'; f.Q.value = 1.3
      f.frequency.setValueAtTime(500, at); f.frequency.exponentialRampToValueAtTime(7000, end)
      osc.type = 'triangle'; osc.frequency.setValueAtTime(pitch(0) / 4, at); osc.frequency.exponentialRampToValueAtTime(pitch(0), end); low.gain.value = 0.35
      gain.gain.setValueAtTime(0.004, at); gain.gain.exponentialRampToValueAtTime(0.2, end); gain.gain.linearRampToValueAtTime(0, end + 0.05)
      src.connect(f).connect(gain); osc.connect(low).connect(gain); gain.connect(out)
      src.start(at); osc.start(at); src.stop(end + 0.06); osc.stop(end + 0.06)
      swell = { src: [src, osc], gain }
    },
    hit(judge, combo) { calm(); hits[judge](combo) },
    heat(level) {
      boom(1, 0.9, 34)
      burst('highpass', 3800, { peak: 0.34, fall: 1.2, tail: 0.5 })
      stab([0, 3, 5, 5 + triad()[1], 8], 0.2, 0.6, 0.5)
      ring(3, 5 + level, 0.12)
    },
    got(kind) {
      if (kind === 'dumpling') { note(300, { to: 760, bend: 0.055, peak: 0.17, fall: 0.09 }); burst('lowpass', 900, { peak: 0.1, fall: 0.04 }) } else {
        pluck(pitch(5), 0.2, 0.3, 0.4); pluck(pitch(8), 0.22, 0.5, 0.5, 0.09)
        burst('highpass', 3600, { peak: 0.5, fall: 0.85, from: fry })
      }
    },
    count(k) {
      if (k) pluck(pitch(0), 0.22, 0.2, 0.15)
      else { pluck(pitch(5), 0.24, 0.5, 0.35); pluck(pitch(3), 0.12, 0.45, 0.3); boom(0.7, 0.3) }
    },
    ui(kind) {
      if (kind === 'move') pluck(pitch(3), 0.08, 0.06, 0.05)
      if (kind === 'ok') { pluck(pitch(3), 0.14, 0.14, 0.2); pluck(pitch(5), 0.16, 0.28, 0.3, 0.07) }
      if (kind === 'back') { pluck(pitch(3), 0.12, 0.12, 0.12); pluck(pitch(0), 0.12, 0.2, 0.15, 0.07) }
    },
    say: voice.say, chant: voice.chant,
  }
}

/** 一小段房间的回声，音效和喊话的尾音都送到这里 */
export function makeRoom(ctx: BaseAudioContext, out: AudioNode): AudioNode {
  const room = ctx.createConvolver(), echo = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.1), ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const e = echo.getChannelData(c)
    for (let i = 0; i < e.length; i++) e[i] = (Math.random() * 2 - 1) * (1 - i / e.length) ** 4
  }
  room.buffer = echo
  const wet = ctx.createGain()
  wet.gain.value = 0.5
  room.connect(wet).connect(out)
  return room
}
