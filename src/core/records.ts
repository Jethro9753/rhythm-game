import type { Level, Result } from './types'

const KEY = 'rhythm-game.records'
const keyOf = (song: string, level: Level) => `${song}/${level}`

/** 浏览器不让存时，至少这一次打开期间记得住 */
let memory: Record<string, Result> = {}

function load(): Record<string, Result> {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    const ok = Object.entries(Object(all) as Record<string, Result>)
      .filter(([k, r]) => r && Number.isFinite(r.score) && r.counts && k === keyOf(r.song, r.level))
    return { ...memory, ...Object.fromEntries(ok) }
  } catch { return { ...memory } }
}

export function best(songId: string, level: Level): Result | null {
  return load()[keyOf(songId, level)] ?? null
}

export function allBest(): Result[] {
  return Object.values(load())
}

/** 记一次成绩，返回是否破纪录。第一次打、得分大于 0 也算破 */
export function record(result: Result): boolean {
  if (result.auto) return false
  const all = load(), key = keyOf(result.song, result.level)
  if (result.score <= (all[key]?.score ?? 0)) return false
  all[key] = result
  try { localStorage.setItem(KEY, JSON.stringify(all)); memory = {} } catch { memory = all }
  return true
}

const POUCH = 'rhythm-game.pouch'
/** 一首歌挣了几个饺子、几个鸡架：一个 perfect 一个饺子，每连上十下一个鸡架 */
export interface Pouch { dumpling: number; rack: number }
let held: Pouch = { dumpling: 0, rack: 0 }

/** 一共攒了多少。给了 more 就先放进去 */
export function pouch(more?: Pouch): Pouch {
  try {
    const v = Object(JSON.parse(localStorage.getItem(POUCH) ?? '{}')), n = (x: unknown) => (Number.isSafeInteger(x) && (x as number) > 0 ? (x as number) : 0)
    held = { dumpling: n(v.dumpling), rack: n(v.rack) }
  } catch { /* 存不了就只在这一次打开期间攒着 */ }
  if (more) {
    held = { dumpling: held.dumpling + more.dumpling, rack: held.rack + more.rack }
    try { localStorage.setItem(POUCH, JSON.stringify(held)) } catch { /* 同上 */ }
  }
  return held
}
