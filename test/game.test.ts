import { describe, expect, it } from 'vitest'
import { timeAt } from '../src/core/clock'
import { makeChart } from '../src/core/chart'
import { makeGame } from '../src/core/game'
import type { Chart, Dir, GameEvent, GameOptions, Level } from '../src/core/types'
import { fakeSong } from './songs'

const song = fakeSong(120, { tempo: [[0, 0], [324, 162]], length: 162 }) // 一拍正好半秒

function chartOf(n: number, level: Level = 'normal', keys: Dir[] = [0, 3], flip = keys.map(() => false)): Chart {
  return { song: song.id, level, turns: Array.from({ length: n }, (_, i) => ({ i, start: 7.5 + i * 4, hit: 11 + i * 4, keys, flip, finale: i === n - 1 })) }
}
function setup(chart: Chart, opts?: GameOptions) {
  const game = makeGame(song, chart, opts), events: GameEvent[] = []
  game.on((e) => events.push(e))
  return { game, events, of: <T extends GameEvent['type']>(type: T) => events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type) }
}
/** 第 i 回合：键按完，空格差 ms 毫秒 */
function play(game: ReturnType<typeof makeGame>, i: number, ms: number) {
  const t = game.chart.turns[i], from = timeAt(song, t.start)
  t.keys.forEach((k, n) => game.press((t.flip[n] ? 3 - k : k) as Dir, from + 0.1 + n * 0.1))
  game.space(timeAt(song, t.hit) + ms / 1000)
}

describe('判定', () => {
  it.each([
    [0, 'perfect'], [45, 'perfect'], [-45, 'perfect'], [46, 'great'], [-85, 'great'], [86, 'good'], [130, 'good'],
    [-131, 'bad'], [180, 'bad'], [-181, 'miss'], [-600, 'miss'],
  ])('差 %i 毫秒是 %s', (ms, judge) => {
    const { game, of } = setup(chartOf(2))
    play(game, 0, ms)
    expect(of('hit').map((e) => e.judge)).toEqual([judge])
    expect(of('hit')[0].delta).toBeCloseTo(ms)
  })

  it('没按完就按空格是 miss；一直不按，过了时限也是 miss，而且只算一次', () => {
    const { game, of } = setup(chartOf(3))
    game.press(0, 3.9)
    game.space(5.5)
    expect(of('hit')[0]).toMatchObject({ judge: 'miss', combo: 0 })
    game.tick(7.5 + 0.18)
    expect(of('hit').length).toBe(1)
    game.tick(7.5 + 0.23)
    game.tick(7.5 + 0.24)
    game.space(7.5 + 0.24)
    expect(of('hit').length).toBe(2)
    expect(of('hit')[1].delta).toBeNull()
  })

  it('画面那一帧先到、按键后到，按键照自己的时间算', () => {
    const { game, of } = setup(chartOf(2))
    game.press(0, 4); game.press(3, 4.1)
    game.tick(5.5 + 0.2)
    game.space(5.5 + 0.17)
    expect(of('hit')[0].judge).toBe('bad')
  })

  it('上一拍按晚了的空格不算到新回合头上', () => {
    const { game, of } = setup(chartOf(3))
    game.tick(5.75)
    game.space(5.8)
    expect(of('hit').length).toBe(1)
    expect(game.turn?.i).toBe(1)
  })

  it('校准：玩家整体晚 100 毫秒，减掉以后是正中', () => {
    const { game, of } = setup(chartOf(1), { offset: 100 })
    game.press(0, 4); game.press(3, 4.2)
    game.tick(5.5 + 0.25)
    game.space(5.6)
    expect(of('hit')[0].judge).toBe('perfect')
    expect(of('hit')[0].delta).toBeCloseTo(0)
  })
})

describe('方向键', () => {
  it('按错：easy 停在原地，normal 从头来', () => {
    for (const [level, typed] of [['easy', 1], ['normal', 0], ['hard', 0]] as const) {
      const { game, of } = setup(chartOf(1, level))
      game.press(0, 4)
      game.press(1, 4.1)
      expect(game.typed).toBe(typed)
      expect(of('key').at(-1)).toEqual({ type: 'key', ok: false, index: 1, dir: 1, done: false })
    }
  })
  it('反键要按相反的方向', () => {
    const { game, of } = setup(chartOf(1, 'hard', [0, 1], [true, true]))
    game.press(3, 4); game.press(2, 4.1)
    expect(of('key').map((e) => [e.ok, e.done])).toEqual([[true, false], [true, true]])
  })
  it('回合开始前、按完以后再按都不算', () => {
    const { game, of } = setup(chartOf(1))
    game.press(0, 3)
    game.press(0, 4); game.press(3, 4.1); game.press(3, 4.2)
    expect(of('key').length).toBe(2)
    expect(game.typed).toBe(2)
  })
})

describe('连击、热度、得分', () => {
  it('热度在 4、8、16、28 升级，bad 降一级，miss 归零', () => {
    const { game, of } = setup(chartOf(40))
    for (let i = 0; i < 28; i++) play(game, i, 90)
    expect(of('fever').map((e) => e.level)).toEqual([1, 2, 3, 4])
    play(game, 28, 150)
    expect([game.combo, game.fever]).toEqual([0, 3])
    for (let i = 29; i < 33; i++) play(game, i, 0)
    expect([game.combo, game.chain, game.fever]).toEqual([4, 4, 3])
    play(game, 33, 60)
    expect([game.combo, game.chain]).toEqual([5, 0])
    game.space(timeAt(song, chartOf(40).turns[34].hit))
    expect([game.combo, game.fever]).toEqual([0, 0])
    expect(of('fever').length).toBe(6)
  })

  it.each(['easy', 'normal', 'hard', 'crazy'] as Level[])('%s：全 perfect 正好一百万', (level) => {
    const { game, of } = setup(makeChart(song, level))
    game.chart.turns.forEach((_, i) => play(game, i, 0))
    game.tick(song.length)
    expect(game.score).toBe(1_000_000)
    expect(of('end')[0].result).toMatchObject({ score: 1_000_000, rank: 'SS', maxCombo: game.chart.turns.length, maxChain: game.chart.turns.length, auto: false })
    expect(of('hit').reduce((a, e) => a + e.gain, 0)).toBe(1_000_000)
  })

  it('全 miss 是 0 分 D', () => {
    const { game, of } = setup(chartOf(5))
    game.tick(100)
    expect(of('end')[0].result).toMatchObject({ score: 0, rank: 'D', maxCombo: 0 })
  })
})

describe('时间跳变和自动演示', () => {
  it('一次跳到最后，和一帧一帧走，事件完全一样', () => {
    for (const auto of [true, false]) for (const level of ['easy', 'normal', 'hard', 'crazy'] as Level[]) {
      const chart = makeChart(song, level), a = setup(chart, { auto }), b = setup(chart, { auto })
      for (let t = -2; t < song.length; t += 1 / 60) a.game.tick(t)
      a.game.tick(song.length)
      b.game.tick(-2)
      b.game.tick(song.length)
      b.game.tick(song.length + 1)
      expect(b.events).toEqual(a.events)
      expect(b.of('hit').length).toBe(chart.turns.length)
      expect(b.of('turn').length).toBe(chart.turns.length)
      expect(b.of('end').length).toBe(1)
    }
  })

  it('自动演示全是 perfect，不理会手按的和校准', () => {
    const { game, of } = setup(makeChart(song, 'hard'), { auto: true, offset: 80 })
    for (let t = 0; t < song.length; t += 0.05) { game.press(1, t); game.space(t); game.tick(t) }
    game.tick(song.length)
    expect(of('key').every((e) => e.ok)).toBe(true)
    expect(of('end')[0].result).toMatchObject({ score: 1_000_000, auto: true })
  })

  it('时间往回走（暂停后重新倒数）什么都不重复', () => {
    const { game, events } = setup(chartOf(4))
    game.tick(6)
    const n = events.length
    game.tick(3); game.tick(5.9)
    expect(events.length).toBe(n)
  })

  it('取消监听后不再收到', () => {
    const game = makeGame(song, chartOf(2))
    let n = 0
    const off = game.on(() => n++)
    game.tick(4)
    off()
    game.tick(50)
    expect(n).toBe(1)
  })
})
