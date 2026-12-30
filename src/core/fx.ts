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

/** 音效全部现场合成。tone() 给出正在放的歌是什么调 */
export function makeFx(ctx: BaseAudioContext, out: AudioNode, tone: () => Tone): Fx {
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const n = noise.getChannelData(0)
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1

  // 一小段房间的回声，尾音都送到这里
  const room = ctx.createConvolver(), echo = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.1), ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const e = echo.getChannelData(c)
    for (let i = 0; i < e.length; i++) e[i] = (Math.random() * 2 - 1) * (1 - i / e.length) ** 4
  }
  room.buffer = echo
  const wet = ctx.createGain()
  wet.gain.value = 0.5
  room.connect(wet).connect(out)

  const pitch = (step: number) => pitchOf(tone(), step)
  /** 主和弦的三个音，小调的三度在音阶里靠前一位 */
  const triad = () => (tone().minor ? [0, 1, 3] : [0, 2, 3])

  /** 音量：一下子起来，再自然落下去 */
  function envelope(at: number, peak: number, fall: number, rise: number, tail: number): GainNode {
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(peak, at + rise)
    g.gain.exponentialRampToValueAtTime(peak * 0.001, at + rise + fall)
    g.connect(out)
    if (tail) { const s = ctx.createGain(); s.gain.value = tail; g.connect(s).connect(room) }
    return g
  }

  interface Note { type?: OscillatorType; to?: number; bend?: number; peak: number; fall: number; rise?: number; tail?: number; delay?: number }
  /** 一个音；给了 to 就在 bend 秒里滑到那个频率 */
  function note(freq: number, o: Note) {
    const at = ctx.currentTime + (o.delay ?? 0), rise = o.rise ?? 0.002, osc = ctx.createOscillator()
    osc.type = o.type ?? 'sine'
    osc.frequency.setValueAtTime(freq, at)
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + (o.bend ?? o.fall))
    osc.connect(envelope(at, o.peak, o.fall, rise, o.tail ?? 0))
    osc.start(at)
    osc.stop(at + rise + o.fall)
  }

  /** 一口气声，过一个滤波器：拍手、沙锤、闷响都用它 */
  function burst(filter: BiquadFilterType, freq: number, o: { q?: number; peak: number; fall: number; tail?: number }) {
    const at = ctx.currentTime, src = ctx.createBufferSource(), f = ctx.createBiquadFilter()
    src.buffer = noise
    f.type = filter
    f.frequency.value = freq
    f.Q.value = o.q ?? 0.8
    src.connect(f).connect(envelope(at, o.peak, o.fall, 0.001, o.tail ?? 0))
    src.start(at, Math.random() * 0.4)
    src.stop(at + o.fall + 0.01)
  }

  /** 短促的一下拨弦 */
  function pluck(freq: number, peak: number, fall: number, tail: number, delay = 0) {
    note(freq, { type: 'triangle', peak, fall, tail, delay })
    note(freq * 2, { peak: peak * 0.35, fall: fall * 0.6, tail, delay })
    note(freq * 3, { peak: peak * 0.12, fall: fall * 0.25, delay })
  }

  const kick = (peak: number, fall: number) => note(170, { to: 48, bend: 0.07, peak, fall })

  const hits: Record<Judge, (combo: number) => void> = {
    perfect(combo) {
      const up = Math.min(1, combo / 28) // 连得越多越亮
      kick(0.75, 0.26)
      burst('bandpass', 1900, { q: 0.7, peak: 0.42, fall: 0.11, tail: 0.25 })
      burst('highpass', 6500, { peak: 0.08 + 0.12 * up, fall: 0.12 + 0.2 * up, tail: 0.3 })
      const chord = [...triad(), ...triad().map((s) => s + 5)].slice(0, 3 + Math.floor(up * 3))
      chord.forEach((s, i) => pluck(pitch(s), 0.13 - i * 0.012, 0.35 + 0.25 * up, 0.35 + 0.25 * up, i * 0.012))
    },
    great(combo) {
      const up = Math.min(1, combo / 28)
      kick(0.65, 0.22)
      burst('bandpass', 1700, { q: 0.8, peak: 0.3, fall: 0.09, tail: 0.12 })
      triad().forEach((s, i) => pluck(pitch(s), 0.09, 0.24 + 0.1 * up, 0.2, i * 0.012))
    },
    good() {
      kick(0.5, 0.18)
      burst('bandpass', 1300, { q: 0.9, peak: 0.18, fall: 0.07 })
      pluck(pitch(0), 0.08, 0.18, 0.1)
    },
    bad() {
      note(130, { to: 60, bend: 0.09, peak: 0.5, fall: 0.2 })
      burst('lowpass', 420, { peak: 0.35, fall: 0.12 })
    },
    miss() {
      note(150, { type: 'triangle', to: 52, bend: 0.28, peak: 0.45, fall: 0.36, rise: 0.006 })
      burst('lowpass', 260, { peak: 0.4, fall: 0.22 })
    },
  }

  return {
    key(i, of) {
      // 最后一个键总是落在主音上，长的一串就从更低的地方爬上来
      pluck(pitch(5 - (of - 1 - i)), 0.2, 0.17, 0.12)
      burst('highpass', 5000, { peak: 0.05, fall: 0.02 })
    },
    wrong() {
      note(196, { type: 'triangle', to: 139, bend: 0.1, peak: 0.28, fall: 0.15 })
      burst('lowpass', 700, { peak: 0.2, fall: 0.06 })
    },
    hit: (judge, combo) => hits[judge](combo),
    count(k) {
      if (k) pluck(pitch(0), 0.22, 0.2, 0.15)
      else { pluck(pitch(5), 0.24, 0.5, 0.35); pluck(pitch(3), 0.12, 0.45, 0.3) }
    },
    ui(kind) {
      if (kind === 'move') pluck(pitch(3), 0.08, 0.06, 0.05)
      if (kind === 'ok') { pluck(pitch(3), 0.14, 0.14, 0.2); pluck(pitch(5), 0.16, 0.28, 0.3, 0.07) }
      if (kind === 'back') { pluck(pitch(3), 0.12, 0.12, 0.12); pluck(pitch(0), 0.12, 0.2, 0.15, 0.07) }
    },
  }
}
