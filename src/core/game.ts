import type { Chart, Dir, Fever, Game, GameEvent, GameOptions, Judge, Result, Song, Turn } from './types'
import { timeAt } from './clock'

/** 差多少毫秒以内算哪一档，再外面是 miss */
export const WINDOW = { perfect: 45, great: 85, good: 130, bad: 180 } as const
/** 每一档拿到这一回合满分的几成 */
const SHARE: Record<Judge, number> = { perfect: 1, great: 0.8, good: 0.5, bad: 0.2, miss: 0 }
/** 评级线：得分到这里就是这个级别 */
export const RANKS: [number, Result['rank']][] = [[960_000, 'SS'], [900_000, 'S'], [800_000, 'A'], [650_000, 'B'], [450_000, 'C'], [0, 'D']]
const FULL = 1_000_000
/** 连续 good 及以上到这个数，升到第 1、2、3、4 级 */
const FEVER_AT = [4, 8, 16, 28]
/** 每帧检查「过时没按」时多等一会儿：按键的时间更早，但可能排在这一帧后面才送到 */
const LATE_MS = 40
/** 新一回合刚开始、还没按方向键时的空格，多半是上一拍按晚了，不算在新回合头上 */
const STRAY_MS = 200
/** 最后一下空格之后再过几拍算结束，留给角色摆个收尾动作 */
const TAIL_BEATS = 4

const EPS = 1e-9

function judge(delta: number): Judge {
  const d = Math.abs(delta) - 1e-6 // 秒换算成毫秒有零头，正好压线的算进来
  return d <= WINDOW.perfect ? 'perfect' : d <= WINDOW.great ? 'great' : d <= WINDOW.good ? 'good' : d <= WINDOW.bad ? 'bad' : 'miss'
}

export function makeGame(song: Song, chart: Chart, opts: GameOptions = {}): Game {
  const auto = opts.auto ?? false
  const shift = auto ? 0 : (opts.offset ?? 0) / 1000
  const strict = chart.level !== 'easy'
  const { turns } = chart
  const startOf = turns.map((t) => timeAt(song, t.start)), hitOf = turns.map((t) => timeAt(song, t.hit))
  const endAt = turns.length ? Math.min(song.length, timeAt(song, turns[turns.length - 1].hit + TAIL_BEATS)) : 0
  const top = shares(turns)

  const counts: Record<Judge, number> = { perfect: 0, great: 0, good: 0, bad: 0, miss: 0 }
  const listeners = new Set<(e: GameEvent) => void>()
  let at = 0 // 正在进行、或者下一个要开始的回合
  let live = false
  let typed = 0, score = 0, combo = 0, chain = 0, maxCombo = 0, maxChain = 0, over = false
  let fever: Fever = 0

  const emit = (e: GameEvent) => { for (const fn of [...listeners]) fn(e) }

  function begin() {
    live = true
    typed = 0
    emit({ type: 'turn', turn: turns[at] })
  }

  function type(dir: Dir) {
    const turn = turns[at], index = typed
    if (index >= turn.keys.length) return
    const want = turn.flip[index] ? 3 - turn.keys[index] : turn.keys[index]
    const ok = dir === want
    typed = ok ? index + 1 : strict ? 0 : index
    emit({ type: 'key', ok, index, dir, done: typed === turn.keys.length })
  }

  /** 这一回合有结果了 */
  function settle(delta: number | null) {
    const i = at++, turn = turns[i]
    const j = delta === null || typed < turn.keys.length ? 'miss' : judge(delta)
    const good = j === 'perfect' || j === 'great' || j === 'good'
    live = false
    counts[j]++
    combo = good ? combo + 1 : 0
    chain = j === 'perfect' ? chain + 1 : 0
    maxCombo = Math.max(maxCombo, combo)
    maxChain = Math.max(maxChain, chain)
    const gain = Math.round(top[i] * SHARE[j])
    score += gain
    const was = fever
    if (j === 'miss') fever = 0
    else if (j === 'bad') fever = Math.max(0, fever - 1) as Fever
    else fever = Math.max(fever, FEVER_AT.filter((n) => combo >= n).length) as Fever
    emit({ type: 'hit', judge: j, delta, turn, combo, chain, gain, score })
    if (fever !== was) emit({ type: 'fever', level: fever })
  }

  /** 自动演示：方向键在出现之后、空格之前的半拍里均匀敲完 */
  function autoKey(i: number): number {
    const n = turns[at].keys.length, from = startOf[at], to = timeAt(song, turns[at].hit - 0.5)
    return from + ((to - from) * (i + 0.5)) / n
  }

  /** 把 t 之前该发生的事按先后全部补上。wait：过了时限再多等多少毫秒才算没按 */
  function advance(t: number, wait: number) {
    while (at < turns.length) {
      if (!live) {
        if (t < startOf[at] - EPS) return
        begin()
      } else if (auto) {
        const { keys, flip } = turns[at]
        if (typed < keys.length) {
          if (t < autoKey(typed)) return
          type((flip[typed] ? 3 - keys[typed] : keys[typed]) as Dir)
        } else {
          if (t < hitOf[at]) return
          settle(0)
        }
      } else {
        if (t <= hitOf[at] + (WINDOW.bad + wait) / 1000 + EPS) return
        settle(null)
      }
    }
    if (!over && t >= endAt) {
      over = true
      emit({ type: 'end', result: {
        song: chart.song, level: chart.level, score, rank: RANKS.find(([min]) => score >= min)![1],
        counts: { ...counts }, maxCombo, maxChain, auto,
      } })
    }
  }

  return {
    song, chart,
    get turn() { return live ? turns[at] : null },
    get typed() { return live ? typed : 0 },
    get score() { return score },
    get combo() { return combo },
    get chain() { return chain },
    get fever() { return fever },
    counts,
    press(dir, t) {
      if (auto) return
      t -= shift
      advance(t, 0)
      // 歌特别快时，下一串已经出来了、上一拍还没过时限：按了方向键就是不等上一拍了
      if (live && at + 1 < turns.length && t >= startOf[at + 1]) { settle(null); advance(t, 0) }
      if (live) type(dir)
    },
    space(t) {
      if (auto) return
      t -= shift
      advance(t, 0)
      if (!live || (typed === 0 && t < startOf[at] + STRAY_MS / 1000)) return
      settle((t - hitOf[at]) * 1000)
    },
    tick(t) { advance(t - shift, LATE_MS) },
    on(fn) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
  }
}

/** 每个回合的满分：按「键数 + 4」分，零头摊在各回合里，加起来正好 1000000 */
function shares(turns: Turn[]): number[] {
  const weight = turns.map((t) => t.keys.length + 4), all = weight.reduce((a, b) => a + b, 0)
  let sum = 0, given = 0
  return weight.map((w) => {
    sum += w
    const g = Math.round((FULL * sum) / all) - given
    given += g
    return g
  })
}
