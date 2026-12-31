import type { Caller } from './types'
import f from '../data/voice-f.mp3?inline'
import m from '../data/voice-m.mp3?inline'
import x from '../data/voice-x.mp3?inline'
import data from '../data/voice.json'

/** 每段录音里，哪句话在第几秒、多长。同一句录了几遍就轮着用 */
const INDEX = data as unknown as Record<string, { first: number; clips: Record<string, [number, number][]> }>
const SOURCE: Record<string, string> = { m, f, x }

/** 录好的喊话。声音是用开源模型合成的，来源见 src/data/VOICE.md */
export function makeVoice(ctx: BaseAudioContext, out: AudioNode, room: AudioNode) {
  const bank: Record<string, Promise<{ buffer: AudioBuffer; shift: number } | null>> = {}, ready: Record<string, { buffer: AudioBuffer; shift: number } | null> = {}, last: Record<string, number> = {}
  let who: Caller = 'm', now: { src: AudioBufferSourceNode; gain: GainNode } | undefined

  function load(k: string) {
    return (bank[k] ??= (async () => {
      const b = atob(SOURCE[k].slice(SOURCE[k].indexOf(',') + 1)), a = new Uint8Array(b.length)
      for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i)
      const buffer = await ctx.decodeAudioData(a.buffer), q = buffer.getChannelData(0)
      // 各家浏览器解出来的开头空白不一样长，找第一声对齐
      let i = 0
      while (i < q.length && Math.abs(q[i]) < 0.05) i++
      return (ready[k] = { buffer, shift: i / buffer.sampleRate - INDEX[k].first })
    })().catch(() => (ready[k] = null)))
  }
  function play(k: string, words: string, delay: number, gain: number, rate: number, wet: number) {
    const v = ready[k], list = INDEX[k]?.clips[words]
    if (!v || !list?.length) return
    const n = (last[k + words] = ((last[k + words] ?? Math.floor(Math.random() * list.length)) + 1) % list.length), [at, len] = list[n]
    const src = ctx.createBufferSource(), g = ctx.createGain(), s = ctx.createGain(), t = ctx.currentTime + delay
    src.buffer = v.buffer; src.playbackRate.value = rate; g.gain.value = gain; s.gain.value = wet
    src.connect(g).connect(out); g.connect(s).connect(room)
    src.start(t, Math.max(0, at + v.shift), len)
    return { src, gain: g }
  }
  void load('x')
  return {
    set(w: Caller) { who = w; if (w !== 'off') void load(w) },
    /** lift 0..1：连着按准时，一声比一声高 */
    say(words: string, lift = 0) {
      if (who === 'off') return
      const p = play(who, words.replace(/[！!，。 ]/g, ''), 0, 1.2, 0.985 + Math.random() * 0.03 + 0.075 * lift, 0.3)
      if (!p) return
      // 一次只有一个人喊：上一句没喊完就收住
      if (now) { const t = ctx.currentTime; now.gain.gain.setTargetAtTime(0, t, 0.012); now.src.stop(t + 0.08) }
      now = p
    },
    chant(delay: number) { if (who !== 'off') play('x', '嘿', Math.max(0, delay), 0.5, 0.96 + Math.random() * 0.08, 0.5) },
  }
}
