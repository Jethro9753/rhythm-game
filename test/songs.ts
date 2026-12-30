import type { Part, Song } from '../src/core/types'

/** 测试用的假歌：前奏、主歌、铺垫、副歌、过门、副歌、尾奏 */
export function fakeSong(bpm = 128, over: Partial<Song> = {}): Song {
  const parts: Part[] = []
  let at = 0
  for (const [kind, len, energy] of [
    ['intro', 32, 0.3], ['verse', 64, 0.5], ['build', 16, 0.7], ['chorus', 64, 0.9],
    ['break', 20, 0.3], ['verse', 32, 0.6], ['chorus', 64, 1], ['outro', 32, 0.4],
  ] as [Part['kind'], number, number][]) { parts.push({ at, len, kind, energy }); at += len }
  const lead = 0.4, length = lead + (at * 60) / bpm
  return {
    id: 'fake', n: 1, title: '假歌', file: '01-假歌.m4a', packets: [0, Math.ceil((length * 48000) / 1024)], length, bpm, tonic: 9, minor: true,
    tempo: [[0, lead], [at, length]], parts, cues: [], pulse: { low: '', mid: '', high: '' }, ...over,
  }
}
