import type { Song } from './types'

/** 第几拍（可以是小数）→ 秒 */
export function timeAt(song: Song, beat: number): number {
  const p = song.tempo
  let i = 1
  while (i < p.length - 1 && beat > p[i][0]) i++
  const [b0, t0] = p[i - 1], [b1, t1] = p[i]
  return t0 + ((beat - b0) * (t1 - t0)) / (b1 - b0)
}

/** 秒 → 第几拍（可以是小数） */
export function beatAt(song: Song, time: number): number {
  const p = song.tempo
  let i = 1
  while (i < p.length - 1 && time > p[i][1]) i++
  const [b0, t0] = p[i - 1], [b1, t1] = p[i]
  return b0 + ((time - t0) * (b1 - b0)) / (t1 - t0)
}

/** 这一刻每分钟多少拍 */
export function bpmAt(song: Song, beat: number): number {
  return 60 / (timeAt(song, beat + 0.5) - timeAt(song, beat - 0.5))
}
