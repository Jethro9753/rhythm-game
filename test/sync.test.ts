import { expect, it } from 'vitest'
import { makeSync } from '../src/core/sync'

/** 固定的「随机」抖动，每次测试一样 */
function wobble(ms: number) { let a = 7; return () => { a = (a * 16807) % 2147483647; return ((a / 2147483647) * 2 - 1) * ms / 1000 } }

it('读数抖 ±6 毫秒，换算出来平滑、准、不倒退', () => {
  const s = makeSync(), shake = wobble(6)
  let last = -Infinity
  for (let perf = 1000; perf < 61000; perf += 16.7) {
    const truth = (perf / 1000) * 1.00005 + 3 // 两个钟每秒差 0.05 毫秒
    s.see(truth + shake(), perf)
    const t = s.at(perf)
    if (perf > 1500) {
      expect(Math.abs(t - truth)).toBeLessThan(0.002)
      expect(t - last).toBeGreaterThan(0.015)
      expect(t - last).toBeLessThan(0.0185)
    }
    last = t
  }
})

it('声卡卡了一下，声音晚了 10 毫秒：一秒内跟上，中间不跳', () => {
  const s = makeSync()
  let last = 0
  for (let p = 0; p < 3000; p += 16) {
    s.see(p / 1000 + (p < 2000 ? 5 : 4.99), p)
    const t = s.at(p)
    if (p) expect(Math.abs(t - last - 0.016)).toBeLessThan(0.002)
    last = t
  }
  expect(s.at(3000)).toBeCloseTo(7.99, 3)
})

it('偶尔一次离谱的读数不理会，一直这样才信，一秒内到位', () => {
  const s = makeSync()
  for (let p = 0; p < 1000; p += 16) s.see(p / 1000 + 5, p)
  s.see(9, 1000)
  expect(s.at(1000)).toBeCloseTo(6)
  for (let p = 1016; p < 2000; p += 16) s.see(p / 1000 + 4.7, p) // 换成蓝牙耳机，晚了 300 毫秒
  expect(s.at(2000)).toBeCloseTo(6.7)
})

it('切到后台一分钟，回来第一次读数抖一下也不会跳', () => {
  const s = makeSync()
  for (let p = 0; p < 3000; p += 16) s.see(p / 1000 + 5, p)
  s.see(63 + 5 + 0.02, 63000)
  expect(Math.abs(s.at(63000) - 68)).toBeLessThan(0.0025)
})
