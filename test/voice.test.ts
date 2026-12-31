import { describe, expect, it } from 'vitest'
import data from '../src/data/voice.json'
import glyphs from '../src/hud/glyphs.json'
import { cheer, HEAT, JUDGES, OOPS, STREAK } from '../src/ui/words'

const bare = (s: string) => s.replace(/[！!，。 ]/g, '')
const words = [JUDGES.perfect, JUDGES.great, JUDGES.good, ...HEAT, ...STREAK, ...OOPS, '三', '二', '一', '走你'].filter(Boolean)

describe('喊声', () => {
  it.each(['m', 'f'] as const)('%s：会蹦出来的字，每一句都录了', who => {
    const clips: Record<string, number[][]> = data[who].clips
    for (const w of words) expect(clips[bare(w)]?.length, w).toBeGreaterThan(0)
    // 「Perfect」一首歌要喊几十遍，至少三种喊法轮着来
    expect(clips.PERFECT.length).toBeGreaterThanOrEqual(3)
  })
  it('一段接一段，不重叠，也不太长', () => {
    for (const { first, clips } of Object.values(data) as { first: number; clips: Record<string, number[][]> }[]) {
      const all = Object.values(clips).flat().sort((a, b) => a[0] - b[0])
      expect(all[0][0]).toBeGreaterThan(first)
      all.forEach(([at, len], i) => { expect(len).toBeGreaterThan(0.1); expect(len).toBeLessThan(1.5); if (i) expect(at).toBeGreaterThan(all[i - 1][0] + all[i - 1][1]) })
    }
  })
  it('要蹦的大字都有立体字形', () => {
    for (const w of [...words.slice(0, -4), ...Object.values(JUDGES), '×0123456789']) for (const c of w) expect(glyphs, w).toHaveProperty([c === '！' ? '!' : c])
  })
  it('按中、整十、断了，各喊各的', () => {
    expect([cheer('perfect', 7), cheer('great', 10), cheer('perfect', 20), cheer('good', 0), cheer('miss', 0, 3), cheer('miss', 0, 15), cheer('bad', 0)]).toEqual(['PERFECT', '来个鸡架！', '贼带劲！', 'COOL', '白瞎了！', '哎呀妈呀！', '悬了！'])
    expect(cheer('perfect', 990)).toBe('成精了！')
  })
})
