/**
 * 跟着拍子敲几下，算出这台电脑的声音晚了多少。
 * taps：敲下去的时间，beats：拍子的时间，都是秒（Player.time(event.timeStamp) 和 timeAt(song, 拍) 的结果）。
 * 返回毫秒：offset 直接放进 GameOptions.offset；spread 是敲得有多散；enough 表示够准，可以用。
 */
export function offsetFrom(taps: number[], beats: number[]): { offset: number; spread: number; enough: boolean } {
  if (!taps.length || !beats.length) return { offset: 0, spread: 0, enough: false }
  const late = taps.map((t) => {
    let d = Infinity
    for (const b of beats) if (Math.abs(t - b) < Math.abs(d)) d = t - b
    return d * 1000
  })
  // 敲漏、敲重的那几下离得远，去掉再平均
  const mid = median(late), away = median(late.map((d) => Math.abs(d - mid)))
  const kept = late.filter((d) => Math.abs(d - mid) <= Math.max(30, away * 3))
  const offset = kept.reduce((a, b) => a + b, 0) / kept.length
  const spread = Math.sqrt(kept.reduce((a, b) => a + (b - offset) ** 2, 0) / kept.length)
  return { offset: Math.round(offset), spread: Math.round(spread), enough: kept.length >= 8 && kept.length >= taps.length * 0.6 && spread <= 35 }
}

function median(a: number[]): number {
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
