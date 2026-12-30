import { describe, expect, it } from 'vitest'
import list from '../src/data/songs.json'
import { bpmAt, timeAt } from '../src/core/clock'
import { comfortable, makeChart, MAX_RATE, pressed } from '../src/core/chart'
import type { Chart, Level, Song } from '../src/core/types'
import { fakeSong } from './songs'

const LEVELS: Level[] = ['easy', 'normal', 'hard', 'crazy']
const real = list as unknown as Song[]
const fakes = [70, 110, 128, 174, 220].map((bpm) => fakeSong(bpm, { id: `fake-${bpm}`, title: `假歌 ${bpm}` }))
const short = fakeSong(120, { id: 'short', title: '没有前奏尾奏', length: 60, tempo: [[0, 0], [120, 60]], parts: [{ at: 0, len: 120, kind: 'verse', energy: 0.5 }] })

const bars = (c: Chart, i: number) => (c.turns[i].hit + 0.5 - c.turns[i].start) / 4
const average = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length

describe.each([...fakes, short, ...real])('$title', (song) => {
  it.each(LEVELS)('%s：每条规矩都守住', (level) => {
    const chart = makeChart(song, level), { turns } = chart
    expect(makeChart(song, level)).toEqual(chart)
    expect(turns.length).toBeGreaterThan(8)

    turns.forEach((t, i) => {
      expect(t.i).toBe(i)
      expect(t.hit % 4).toBe(3)
      expect([4, 8]).toContain(t.hit + 0.5 - t.start)
      expect(t.flip.length).toBe(t.keys.length)
      if (i) expect([0.5, 4.5]).toContain(t.start - turns[i - 1].hit)
      const rate = t.keys.length / (timeAt(song, t.hit) - timeAt(song, t.start))
      expect(rate).toBeLessThanOrEqual(MAX_RATE[level])
      expect(comfortable(pressed(t), rate)).toBe(true)
      if (level === 'easy' || level === 'normal') expect(t.flip).not.toContain(true)
    })
    expect(turns[0].start).toBeGreaterThanOrEqual(4)

    const last = turns.at(-1)!, outro = song.parts.find((p) => p.kind === 'outro')
    expect(turns.filter((t) => t.finale)).toEqual([last])
    expect(last.hit + 0.5 - last.start).toBe(8)
    expect(last.keys.length).toBe(Math.max(...turns.map((t) => t.keys.length)))
    if (outro) expect(last.hit).toBeLessThan(outro.at)
    expect(timeAt(song, last.hit)).toBeLessThan(song.length)
  })

  it('回合长短和键数符合难度', () => {
    const easy = makeChart(song, 'easy'), normal = makeChart(song, 'normal'), hard = makeChart(song, 'hard'), crazy = makeChart(song, 'crazy')
    const slow = song.bpm <= 130 // 更快的歌会被上限压下来
    const kind = (beat: number) => song.parts.findLast((p) => p.at <= beat)!.kind
    easy.turns.slice(0, -1).forEach((t, i) => {
      expect(bars(easy, i)).toBe(2)
      expect(t.keys.length).toBeGreaterThanOrEqual(slow ? 3 : 2)
      expect(t.keys.length).toBeLessThanOrEqual(6)
    })
    normal.turns.slice(0, -1).forEach((t, i) => {
      const chorus = kind(t.start + 0.5) === 'chorus'
      expect(bars(normal, i)).toBe(chorus ? 1 : 2)
      expect(t.keys.length).toBeLessThanOrEqual(chorus ? 7 : 9)
      if (slow) expect(t.keys.length).toBeGreaterThanOrEqual(chorus ? 4 : 5)
    })
    for (const [c, lo, hi] of [[hard, 6, 9], [crazy, 8, 11]] as const) {
      c.turns.slice(0, -1).forEach((t, i) => {
        if (bars(c, i) === 1) expect(t.keys.length).toBeLessThanOrEqual(hi)
        if (slow) expect(t.keys.length).toBeGreaterThanOrEqual(lo)
      })
      expect(c.turns.filter((_, i) => bars(c, i) === 1).length).toBeGreaterThan(c.turns.length / 2)
      expect(c.turns.some((t) => t.flip.includes(true))).toBe(true)
    }
  })

  it('一档比一档键多，同一档里数量有变化', () => {
    const all = LEVELS.map((l) => makeChart(song, l)), dense = all.map((c) => average(c.turns.map((t, i) => t.keys.length / bars(c, i))))
    for (let i = 1; i < dense.length; i++) expect(dense[i]).toBeGreaterThan(dense[i - 1])
    if (song.bpm <= 130) for (const c of all) expect(new Set(c.turns.map((t) => t.keys.length)).size).toBeGreaterThanOrEqual(4)
  })

  it.each(LEVELS)('%s：越往后键越多，开头最少', (level) => {
    // 回合有长有短，比每小节几个键
    const chart = makeChart(song, level), n = chart.turns.map((t, i) => t.keys.length / bars(chart, i)), third = Math.floor(n.length / 3)
    expect(n[0]).toBe(Math.min(...n))
    expect(average(n.slice(-third))).toBeGreaterThan(average(n.slice(0, third)))
  })
})

it('上下来回倒、连按太多都算不顺手', () => {
  expect(comfortable([1, 2, 1], 2)).toBe(false)
  expect(comfortable([0, 1, 2, 3], 2)).toBe(true)
  expect(comfortable([0, 1, 2, 3], 4.5)).toBe(false)
  expect(comfortable([0, 0, 0], 2)).toBe(true)
  expect(comfortable([0, 0, 0], 4.5)).toBe(false)
  expect(comfortable([3, 3, 3, 3], 1)).toBe(false)
})

it('真歌单 14 首都在', () => expect(real.length).toBe(14))

it('慢慢加速的歌，对照折线两头换算得回来', () => {
  const song = fakeSong(115, { tempo: [[0, 0], [100, 52], [200, 103], [324, 165]] })
  expect(bpmAt(song, 20)).toBeCloseTo(6000 / 52)
  expect(makeChart(song, 'hard').turns.length).toBeGreaterThan(20)
})
