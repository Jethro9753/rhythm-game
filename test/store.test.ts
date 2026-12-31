import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { offsetFrom } from '../src/core/calibrate'
import { allBest, best, pouch, record } from '../src/core/records'
import { loadSettings, saveSettings } from '../src/core/settings'
import { pitchOf } from '../src/core/fx'
import { makeLibrary } from '../src/core/library'
import data from '../src/data/songs.json'
import type { Result, Song } from '../src/core/types'

const kept = new Map<string, string>()
beforeEach(() => {
  kept.clear()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) })
})
afterEach(() => vi.unstubAllGlobals())

describe('设置', () => {
  it('存了能读回来', () => {
    const s = { ...loadSettings(), level: 'hard' as const, offset: -35, voice: 'f' as const, calm: true }
    saveSettings(s)
    expect(loadSettings()).toEqual(s)
  })
  it('读坏了用默认值，坏一项只换那一项', () => {
    const fresh = loadSettings()
    for (const bad of ['{', 'null', '3', '[]', '"x"']) { kept.set('rhythm-game.settings', bad); expect(loadSettings()).toEqual(fresh) }
    kept.set('rhythm-game.settings', '{"level":"insane","music":7,"fx":"大","offset":20,"voice":"大哥"}')
    expect(loadSettings()).toEqual({ ...fresh, music: 1, offset: 20 })
  })
  it('浏览器不让存也不报错', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(() => saveSettings(loadSettings())).not.toThrow()
  })
})

describe('带歌的版本', () => {
  it('夹在网页里的歌直接能用，没夹的还是没有', async () => {
    const songs = data as unknown as Song[], [a, b] = songs
    vi.stubGlobal('document', { querySelector: (q: string) => (q === `script[data-song="${a.id}"]` ? { textContent: `\n${btoa('AB\xff')}\n` } : null) })
    const lib = makeLibrary(songs)
    expect([...(await lib.have())]).toEqual([a.id])
    expect([...new Uint8Array((await lib.bytes(a))!)]).toEqual([65, 66, 255])
    expect(await lib.bytes(b)).toBeNull()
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

describe('攒的饺子和鸡架', () => {
  it('一首一首往上加，存坏了从头攒', () => {
    expect(pouch()).toEqual({ dumpling: 0, rack: 0 })
    pouch({ dumpling: 41, rack: 3 }); pouch({ dumpling: 9, rack: 0 })
    expect(pouch()).toEqual({ dumpling: 50, rack: 3 })
    // 整个读不出来，就按这次打开期间记得的算；读出来是怪数，当没有
    kept.set('rhythm-game.pouch', '{'); expect(pouch()).toEqual({ dumpling: 50, rack: 3 })
    for (const bad of ['null', '{"dumpling":-4,"rack":"多"}', '{"dumpling":1.5}']) { kept.set('rhythm-game.pouch', bad); expect(pouch()).toEqual({ dumpling: 0, rack: 0 }) }
  })
  it('浏览器不让存，这一次打开期间也照样攒', () => {
    pouch({ dumpling: 2, rack: 1 }); vi.stubGlobal('localStorage', undefined)
    pouch({ dumpling: 3, rack: 0 })
    expect(pouch()).toEqual({ dumpling: 5, rack: 1 })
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

it('按键声落在歌的调上，一个比一个高', () => {
  const names = (tonic: number, minor: boolean) => [0, 1, 2, 3, 4, 5].map((s) => Math.round(12 * Math.log2(pitchOf({ tonic, minor }, s) / 440) + 9) % 12)
  expect(names(9, true)).toEqual([9, 0, 2, 4, 7, 9]) // A 小调：A C D E G A
  expect(names(1, false)).toEqual([1, 3, 5, 8, 10, 1]) // 升 C 大调
  for (let tonic = 0; tonic < 12; tonic++) for (let s = -8; s < 8; s++) {
    expect(pitchOf({ tonic, minor: true }, s + 1)).toBeGreaterThan(pitchOf({ tonic, minor: true }, s))
  }
})
