import type { Chart, Dir, Level, Part, Song, Turn } from './types'
import { beatAt, timeAt } from './clock'

/** 每秒最多几个键：键数 ÷（从能按到该按空格的秒数）。歌再快也不超过，宁可少给几个 */
export const MAX_RATE: Record<Level, number> = { easy: 2, normal: 4.3, hard: 5.6, crazy: 7.2 }
/** 比这个快就算「手快」，不给上下连按和三连 */
const FAST = 3.5

/** 每种长度（小节）的回合给几个键：[最少, 最多] */
const RANGE: Record<Level, Record<1 | 2, [number, number]>> = {
  easy: { 1: [2, 4], 2: [3, 6] },
  normal: { 1: [4, 7], 2: [5, 9] },
  hard: { 1: [6, 9], 2: [9, 13] },
  crazy: { 1: [8, 11], 2: [10, 15] },
}
const FINALE: Record<Level, number> = { easy: 7, normal: 11, hard: 14, crazy: 16 }
/** 反键：多少回合里有、有的话至少占几成 */
const FLIP: Record<Level, [number, number]> = { easy: [0, 0], normal: [0, 0], hard: [0.65, 0.15], crazy: [0.85, 0.25] }

const WAVE = [-0.3, 0.05, -0.12, 0.3]

/** 隔这么多小节以上，换段落时才空一小节 */
const REST_EVERY = 12

// 小动作，写的是手真正按的方向。0 左 1 下 2 上 3 右
const DOUBLES: Dir[][] = [[0, 0], [1, 1], [2, 2], [3, 3]]
const SIMPLE: Dir[][] = [[0, 1, 3], [0, 2, 3], [3, 2, 0], [3, 1, 0], [0, 3, 0], [3, 0, 3]]
const FULLER: Dir[][] = [
  [0, 1, 2, 3], [3, 2, 1, 0], // 上下楼梯
  [0, 3, 0, 3], [0, 2, 0], [3, 2, 3], [0, 1, 0], [3, 1, 3], // 来回
  [0, 0, 0], [1, 1, 1], [2, 2, 2], [3, 3, 3], // 三连
  [0, 2, 3, 1], [2, 3, 1, 0], [3, 1, 0, 2], [1, 0, 2, 3], // 滚一圈
  [0, 1, 3, 2], [1, 3, 2, 0], [3, 2, 0, 1], [2, 0, 1, 3], // 反着滚一圈
]
const MOVES: Record<Level, Dir[][]> = {
  easy: [...DOUBLES, ...SIMPLE],
  normal: [...DOUBLES, ...SIMPLE, ...FULLER],
  hard: [...DOUBLES, ...SIMPLE, ...FULLER],
  crazy: [...DOUBLES, ...SIMPLE, ...FULLER],
}

/**
 * 顺不顺手。上和下是同一根手指（中指）管的，来回倒就打架；同一个键也不能连太多下。
 * keys 是手真正按的方向，rate 是每秒几个键。
 */
export function comfortable(keys: Dir[], rate: number): boolean {
  const middle = (d: Dir) => d === 1 || d === 2
  let same = 1, switches = 0
  for (let i = 1; i < keys.length; i++) {
    same = keys[i] === keys[i - 1] ? same + 1 : 1
    switches = middle(keys[i]) && middle(keys[i - 1]) ? switches + (same === 1 ? 1 : 0) : 0
    if (same > (rate > FAST ? 2 : 3) || switches > (rate > FAST ? 0 : 1)) return false
  }
  return true
}

/** 反键要按相反方向：左右互换、上下互换 */
export const pressed = (turn: Turn): Dir[] => turn.keys.map((k, i) => (turn.flip[i] ? 3 - k : k) as Dir)

export function makeChart(song: Song, level: Level): Chart {
  const rand = random(`${song.id}/${level}`), wild = level === 'hard' || level === 'crazy'
  const turns: Turn[] = []
  const partAt = (bar: number): Part => song.parts.findLast((p) => p.at <= bar * 4) ?? song.parts[0]

  // 最后一个大回合占尾奏前的两小节；没有尾奏就放在歌快完的地方
  const outro = song.parts.find((p) => p.kind === 'outro')
  const lastBar = Math.floor((beatAt(song, song.length) - 2) / 4)
  const finale = Math.min(outro ? Math.floor(outro.at / 4) : lastBar, lastBar) - 2
  // 前奏长就跟着玩一会儿前奏，短就等它放完；最少空一小节半
  const intro = song.parts[0]?.kind === 'intro' ? (song.parts[0].at + song.parts[0].len) / 4 : 0
  const first = Math.min(4, Math.max(2, Math.floor(intro) - 2))

  function add(bar: number, bars: 1 | 2, last: boolean) {
    const start = bar * 4 - 0.5, hit = (bar + bars) * 4 - 1, i = turns.length
    const room = timeAt(song, hit) - timeAt(song, start)
    const progress = (bar - first) / Math.max(1, finale - first), { energy } = partAt(bar)
    const [lo, hi] = RANGE[level][bars]
    // 段落越热闹、歌越往后，键越多；四个回合一组有松有紧；头几个回合从最少的开始
    const push = Math.min(1, Math.max(0, energy * 0.5 + progress * 0.45 + WAVE[i % 4] + (rand() - 0.5) * 0.15)) * Math.min(1, Math.max(0, i - 1) / 6)
    const n = Math.max(1, Math.min(last ? FINALE[level] : Math.round(lo + push * (hi - lo)), Math.floor(MAX_RATE[level] * room)))

    const before = turns.at(-1)
    let hand = string(n, n / room, MOVES[level], rand)
    for (let k = 0; k < 5 && before && String(hand) === String(pressed(before)); k++) hand = string(n, n / room, MOVES[level], rand)
    const flip = wild && i >= 4 && (last || rand() < FLIP[level][0]) ? flips(n, FLIP[level][1] + 0.25 * (last ? 1 : push), rand) : hand.map(() => false)
    turns.push({ i, start, hit, keys: hand.map((d, k) => (flip[k] ? 3 - d : d) as Dir), flip, finale: last })
  }

  let rested = first
  for (let bar = first; bar < finale;) {
    const part = partAt(bar), entering = bar > first && partAt(bar - 1) !== part
    let bars: 1 | 2 = 2
    if (level === 'normal' && part.kind === 'chorus') bars = 1
    if (wild) {
      const breath = level === 'hard' ? 6 : 8
      // 头两个回合、前奏、安静的过门用 8 拍，其余每六个（最难的八个）里有一个 8 拍喘口气
      const calm = turns.length < 2 || part.kind === 'intro' || (part.kind === 'break' && part.energy < 0.5)
      if (!(calm || turns.length % breath === breath - 1) || bar + 2 > finale || partAt(bar + 1) !== part) bars = 1
    }
    const blocked = bars === 2 && (bar + 2 > finale || (level === 'normal' && partAt(bar + 1).kind === 'chorus'))
    if (blocked || (entering && bar - rested >= REST_EVERY)) {
      rested = ++bar
      continue
    }
    add(bar, bars, false)
    bar += bars
  }
  if (finale >= 2) add(finale, 2, true)
  return { song: song.id, level, turns }
}

/** 用小动作拼一串 n 个键 */
function string(n: number, rate: number, moves: Dir[][], rand: () => number): Dir[] {
  let keys: Dir[] = []
  while (keys.length < n) {
    // 从两边之间倒手总是顺的，实在拼不上就用它
    let next: Dir[] = [...keys, keys.at(-1) === 0 ? 3 : 0]
    for (let k = 0; k < 20; k++) {
      const one = [...keys, ...moves[Math.floor(rand() * moves.length)]].slice(0, n)
      if (comfortable(one, rate)) { next = one; break }
    }
    keys = next
  }
  return keys
}

/** 哪几个是反键：多数时候挨在一起，好认 */
function flips(n: number, share: number, rand: () => number): boolean[] {
  const many = Math.max(1, Math.round(n * share)), out = Array<boolean>(n).fill(false)
  const from = Math.floor(rand() * (n - many + 1)), apart = many > 1 && many * 2 <= n && rand() < 0.3
  for (let k = 0; k < many; k++) out[apart ? k * 2 + (from % 2) : from + k] = true
  return out.slice(0, n)
}

/** 由文字定下来的随机数，同样的文字每次给出同样的一串 */
function random(text: string): () => number {
  let a = 2166136261
  for (let i = 0; i < text.length; i++) a = Math.imul(a ^ text.charCodeAt(i), 16777619)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
