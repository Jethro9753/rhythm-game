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
