import { beatAt } from '../core/clock'
import type { Part, Song } from '../core/types'
import { clamp, damp, fract } from './kit'

/** 每一帧告诉场景：音乐走到哪了、有多热闹 */
export interface Tick {
  dt: number
  /** 画面自己的钟，秒，不随音乐停 */
  now: number
  time: number
  beat: number
  bar: number
  /** 这一拍走了多少 0..1 */
  phase: number
  /** 重拍包络：拍点上 1，很快落下 */
  kick: number
  low: number
  mid: number
  high: number
  part: Part
  /** 0..1，段落热闹程度，平滑过 */
  energy: number
  /** 0..4，平滑过 */
  fever: number
  /** 刚按出一个 perfect 时 1，慢慢落下 */
  hit: number
}

const level = (s: string, i: number) => { const c = s.charCodeAt(i); return Number.isNaN(c) ? 0 : (c > 90 ? c - 87 : c - 48) / 35 }

export class Conductor {
  private k: Tick
  private cueAt = 0
  private last = -1e9
  constructor(readonly song: Song) {
    this.k = { dt: 0, now: 0, time: 0, beat: 0, bar: 0, phase: 0, kick: 0, low: 0, mid: 0, high: 0, part: song.parts[0], energy: song.parts[0].energy, fever: 0, hit: 0 }
  }
  /** 往前走一帧，返回这一帧跨过的拍和提示点 */
  step(time: number, dt: number, fever: number, onBeat: (n: number) => void, onCue: (name: string) => void): Tick {
    const k = this.k, s = this.song, b = beatAt(s, time)
    const jump = b < this.last - 0.5 || b > this.last + 8
    k.dt = dt; k.now += dt; k.time = time; k.beat = b; k.bar = b / 4; k.phase = fract(b); k.kick = b < 0 ? 0 : Math.exp(-k.phase * 5.5)
    const q = b * 4, i = Math.floor(q), f = q - i
    const at = (p: string) => (i < 0 ? 0 : level(p, i) * (1 - f) + level(p, i + 1) * f)
    const follow = (v: number, to: number) => (to > v ? damp(v, to, 45, dt) : damp(v, to, 9, dt))
    k.low = follow(k.low, at(s.pulse.low)); k.mid = follow(k.mid, at(s.pulse.mid)); k.high = follow(k.high, at(s.pulse.high))
    let p = s.parts[0]
    for (const v of s.parts) if (b >= v.at) p = v
    k.part = p
    k.energy = damp(k.energy, p.energy, 2.2, dt); k.fever = damp(k.fever, fever, 3, dt); k.hit = damp(k.hit, 0, 3.2, dt)
    if (jump) { this.cueAt = s.cues.findIndex(c => c[0] >= b); if (this.cueAt < 0) this.cueAt = s.cues.length; k.energy = p.energy; k.fever = fever } else {
      for (let n = Math.floor(this.last) + 1; n <= Math.floor(b); n++) if (n >= 0) onBeat(n)
      while (this.cueAt < s.cues.length && s.cues[this.cueAt][0] <= b) onCue(s.cues[this.cueAt++][1])
    }
    this.last = b
    return k
  }
  punch(v = 1) { this.k.hit = Math.max(this.k.hit, v) }
  get tick() { return this.k }
  /** 段落里走了多少 0..1 */
  static into(k: Tick) { return clamp((k.beat - k.part.at) / Math.max(1, k.part.len)) }
}
