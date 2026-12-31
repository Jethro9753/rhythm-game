import type { Caller, Fx, Library, PlayOptions, Player, Song } from './types'
import { makeFx, makeRoom } from './fx'
import { makeSync } from './sync'
import { makeVoice } from './voice'

/** 给声卡留一点准备时间，保证第一下准点 */
const AHEAD = 0.06
/** 音乐和音效加起来不要顶破：总音量先压到这里，再过一道软限幅 */
const HEADROOM = 0.8
/** 停、换歌、暂停时都带一点点淡出，免得「啪」一声 */
const CLICK = 0.015
const OPEN = 20000, CLOSED = 380 // 压闷用的滤波器，赫兹

interface Voice { source: AudioBufferSourceNode; gain: GainNode }

export function makePlayer(library: Library): Player {
  const sync = makeSync()
  const volume = { music: 0.8, fx: 0.8 }
  let caller: Caller = 'm'
  let nodes: ReturnType<typeof wire> | undefined
  let loaded: { song: Song; buffer: AudioBuffer } | undefined
  let request = 0 // 只有最后一次 play 算数

  let voice: Voice | undefined
  let loop: [number, number] | undefined
  /** 声卡走到 startAt 时，正好是歌曲的第 from 秒 */
  let startAt = 0, from = 0
  /** moving：时间在走。歌放完了时间还会接着走，直到 pause 或 stop。held：不走的时候停在哪 */
  let moving = false, playing = false, paused = false, held = 0
  let lastPerf = -Infinity, lastTime = -Infinity

  function wire() {
    const ctx = new AudioContext({ latencyHint: 'interactive' })
    const master = ctx.createWaveShaper(), music = ctx.createGain(), muffler = ctx.createBiquadFilter(), dip = ctx.createGain(), fxBus = ctx.createGain()
    master.curve = softLimit()
    master.connect(ctx.destination)
    muffler.type = 'lowpass'
    muffler.frequency.value = OPEN
    muffler.Q.value = 0.5
    muffler.connect(dip).connect(music).connect(master)
    fxBus.connect(master)
    music.gain.value = volume.music * HEADROOM
    fxBus.gain.value = volume.fx * HEADROOM
    ctx.addEventListener('statechange', () => sync.reset())
    // 有的系统切到后台会把声卡停掉，回来时自己接着放
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && playing && ctx.state !== 'running') void ctx.resume().catch(() => {})
    })
    const room = makeRoom(ctx, fxBus), voice = makeVoice(ctx, fxBus, room)
    voice.set(caller)
    return { ctx, music, muffler, dip, fxBus, voice, fx: makeFx(ctx, fxBus, () => loaded?.song ?? { tonic: 0, minor: false }, voice, room) }
  }
  const audio = () => (nodes ??= wire())

  /** 读一次「哪一刻听到了哪里」 */
  function look(ctx: AudioContext) {
    const now = performance.now(), t = ctx.getOutputTimestamp?.()
    const heard = t?.contextTime ?? 0, perf = t?.performanceTime ?? 0
    // 有的浏览器给 0、给很久以前的，或者给的比声卡时间还新，都不能用
    if (perf > 0 && now - perf < 250 && heard > 0 && heard <= ctx.currentTime + 0.05 && heard > ctx.currentTime - 1) sync.see(heard, perf)
    else sync.see(ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0), now)
  }

  const wrap = (t: number) => (loop && t >= loop[1] ? loop[0] + ((t - loop[0]) % (loop[1] - loop[0])) : t)

  function time(perf?: number): number {
    if (!moving || !nodes) return held
    const { ctx } = nodes
    if (ctx.state !== 'running') return wrap(Math.max(lastTime, from - (startAt - ctx.currentTime)))
    look(ctx)
    const at = perf ?? performance.now()
    let t = from + sync.at(at) - startAt
    // 往后问的不许比上次小；按键发生在上一帧之前，照实算
    if (at >= lastPerf) {
      t = Math.max(t, lastTime)
      lastPerf = at
      lastTime = t
    }
    return wrap(t)
  }

  function silence(fade: number) {
    if (!voice || !nodes) return
    const { source, gain } = voice, now = nodes.ctx.currentTime
    source.onended = null
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(gain.gain.value, now)
    gain.gain.linearRampToValueAtTime(0, now + fade)
    source.stop(now + fade)
    voice = undefined
  }

  /** 从歌曲的 at 秒放起，先空走 lead 秒 */
  function start(buffer: AudioBuffer, at: number, lead: number, fade: number) {
    const { ctx, muffler } = audio()
    const source = ctx.createBufferSource(), gain = ctx.createGain()
    source.buffer = buffer
    if (loop) { source.loop = true; source.loopStart = loop[0]; source.loopEnd = loop[1] }
    startAt = ctx.currentTime + AHEAD + lead
    from = at
    gain.gain.setValueAtTime(0, startAt)
    gain.gain.linearRampToValueAtTime(1, startAt + fade)
    source.connect(gain).connect(muffler)
    source.start(startAt, at)
    voice = { source, gain }
    source.onended = () => { playing = false }
    lastPerf = lastTime = -Infinity
    moving = playing = true
    paused = false
  }

  async function load(song: Song): Promise<AudioBuffer> {
    if (loaded?.song.id !== song.id) {
      const bytes = await library.bytes(song)
      if (!bytes) throw new Error(`还没有《${song.title}》的音频`)
      loaded = { song, buffer: await audio().ctx.decodeAudioData(bytes) }
    }
    return loaded.buffer
  }

  function halt(fade: number) {
    held = time()
    silence(fade)
    moving = playing = false
  }

  function clearMuffle() {
    if (!nodes) return
    nodes.muffler.frequency.cancelScheduledValues(0)
    nodes.muffler.frequency.value = OPEN
  }

  // 还没有声卡时按到了音效，就先不出声
  const fx = <K extends keyof Fx>(name: K) => ((...a: Parameters<Fx[K]>) => {
    if (nodes?.ctx.state === 'running') (nodes.fx[name] as (...a: Parameters<Fx[K]>) => void)(...a)
  }) as Fx[K]

  return {
    async unlock() { await audio().ctx.resume() },

    async play(song, opts: PlayOptions = {}) {
      const mine = ++request
      if (moving) halt(0.12)
      paused = false
      const from = Math.max(0, opts.from ?? 0), lead = opts.lead ?? 0
      held = from - lead
      const buffer = await load(song)
      if (mine !== request) return
      loop = opts.loop
      clearMuffle()
      if (audio().ctx.state !== 'running') void audio().ctx.resume().catch(() => {})
      start(buffer, from, lead, opts.fade ?? 0.004)
    },

    pause() {
      if (!moving) return
      halt(CLICK)
      paused = true
    },

    resume(lead = 0) {
      if (!paused || !loaded) return
      // 倒数时按的暂停：音乐还没出来，接着从原来那里数
      const at = Math.max(held, loop ? Math.min(from, loop[0]) : from)
      start(loaded.buffer, at, Math.max(lead, at - held), CLICK)
    },

    stop(fade = CLICK) {
      request++
      if (moving) halt(fade)
      paused = false
    },

    get playing() { return playing },
    time,

    muffle(amount) {
      if (!nodes) return
      const f = nodes.muffler.frequency, now = nodes.ctx.currentTime
      const down = OPEN * (CLOSED / OPEN) ** Math.min(1, Math.max(0, amount))
      f.cancelScheduledValues(now)
      f.setValueAtTime(f.value, now)
      f.exponentialRampToValueAtTime(down, now + 0.04)
      if (amount > 0) {
        f.setValueAtTime(down, now + 0.22)
        f.exponentialRampToValueAtTime(OPEN, now + 1.3)
      }
    },

    duck(depth, secs) {
      if (!nodes) return
      const g = nodes.dip.gain, now = nodes.ctx.currentTime
      g.cancelScheduledValues(now)
      g.setValueAtTime(g.value, now)
      g.linearRampToValueAtTime(1 - depth, now + 0.012)
      g.setValueAtTime(1 - depth, now + secs * 0.6)
      g.linearRampToValueAtTime(1, now + secs)
    },

    setCaller(who) { caller = who; nodes?.voice.set(who) },

    setVolume(v) {
      Object.assign(volume, v)
      if (!nodes) return
      const now = nodes.ctx.currentTime
      nodes.music.gain.setTargetAtTime(volume.music * HEADROOM, now, 0.02)
      nodes.fxBus.gain.setTargetAtTime(volume.fx * HEADROOM, now, 0.02)
    },

    fx: { key: fx('key'), wrong: fx('wrong'), hit: fx('hit'), count: fx('count'), ui: fx('ui'), rise: fx('rise'), heat: fx('heat'), got: fx('got'), say: fx('say'), chant: fx('chant') },
  }
}

/** 0.8 以内原样，再大就慢慢弯下来，到 0.95 封顶。没有前后预读，不会添延迟 */
function softLimit(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(8193)
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1, a = Math.abs(x)
    curve[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2))
  }
  return curve
}
