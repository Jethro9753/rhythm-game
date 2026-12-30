import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { offsetFrom } from '../src/core/calibrate'
import { allBest, best, record } from '../src/core/records'
import { loadSettings, saveSettings } from '../src/core/settings'
import { toneOf } from '../src/core/tone'
import type { Result } from '../src/core/types'

const kept = new Map<string, string>()
beforeEach(() => {
  kept.clear()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) })
})
afterEach(() => vi.unstubAllGlobals())

describe('设置', () => {
  it('存了能读回来', () => {
    const s = { ...loadSettings(), level: 'hard' as const, offset: -35, calm: true }
    saveSettings(s)
    expect(loadSettings()).toEqual(s)
  })
  it('读坏了用默认值，坏一项只换那一项', () => {
    const fresh = loadSettings()
    for (const bad of ['{', 'null', '3', '[]', '"x"']) { kept.set('rhythm-game.settings', bad); expect(loadSettings()).toEqual(fresh) }
    kept.set('rhythm-game.settings', '{"level":"insane","music":7,"fx":"大","offset":20}')
    expect(loadSettings()).toEqual({ ...fresh, music: 1, offset: 20 })
  })
  it('浏览器不让存也不报错', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(() => saveSettings(loadSettings())).not.toThrow()
  })
})

const result = (score: number, over: Partial<Result> = {}): Result => ({
  song: 'x', level: 'easy', score, rank: 'A', counts: { perfect: 1, great: 0, good: 0, bad: 0, miss: 0 }, maxCombo: 1, maxChain: 1, auto: false, ...over,
})
describe('成绩', () => {
  it('只留最好的，返回是否破纪录', () => {
    expect(best('x', 'easy')).toBeNull()
    expect([record(result(500)), record(result(400)), record(result(500)), record(result(600))]).toEqual([true, false, false, true])
    expect(best('x', 'easy')?.score).toBe(600)
    expect(best('x', 'hard')).toBeNull()
    record(result(1, { level: 'hard' }))
    expect(allBest().length).toBe(2)
  })
  it('自动演示和 0 分不记', () => {
    expect([record(result(999, { auto: true })), record(result(0))]).toEqual([false, false])
    expect(allBest()).toEqual([])
  })
  it('存坏了当没有', () => {
    kept.set('rhythm-game.records', '{"x/easy":{"score":"很高"},"y/easy":null}')
    expect(allBest()).toEqual([])
    expect(record(result(5))).toBe(true)
  })
})

describe('校准', () => {
  const beats = Array.from({ length: 16 }, (_, i) => 2 + i * 0.5)
  it('算出整体晚多少，敲歪的不算', () => {
    const taps = beats.map((b, i) => b + 0.06 + (i % 2 ? 0.008 : -0.008))
    taps[3] += 0.17
    const got = offsetFrom(taps, beats)
    expect(Math.abs(got.offset - 60)).toBeLessThanOrEqual(1)
    expect(got).toMatchObject({ spread: 8, enough: true })
  })
  it('敲得太少、太散都说不够', () => {
    expect(offsetFrom([], beats)).toEqual({ offset: 0, spread: 0, enough: false })
    expect(offsetFrom(beats.slice(0, 4), beats).enough).toBe(false)
    expect(offsetFrom(beats.map((b, i) => b + ((i * 7) % 16) * 0.03 - 0.24), beats).enough).toBe(false)
  })
})

it.each([0, 3, 7.33, 10])('听得出歌的调：主音比 A 高 %f 个半音', (root) => {
  const rate = 24000, x = new Float32Array(rate * 24)
  const chords = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]]
  for (let i = 0; i < x.length; i++) {
    const t = i / rate
    for (const n of chords[Math.floor(t / 1.5) % 4]) x[i] += Math.sin(2 * Math.PI * 220 * 2 ** ((root + n) / 12) * t) / 4
  }
  const off = Math.abs(toneOf(x, rate) - root)
  expect(Math.min(off, 12 - off)).toBeLessThan(0.35)
})
