/**
 * 听出一首歌用的是哪组音，让按键声落在歌的调上。
 * 返回大调主音离 A 高几个半音，可以带小数（有的歌整体偏高或偏低一点）。
 * 小调歌得到的是它的关系大调，两者用的五声音阶是同一组音，按键声只用这组音，所以不用分大小调。
 */
export function toneOf(samples: Float32Array, rate: number): number {
  const skip = Math.max(1, Math.floor(rate / 6000)), slow = rate / skip
  const SIZE = 4096, SPOTS = 40, STEPS = 36 // 每个八度分 36 格，一个半音三格
  const chroma = new Float64Array(STEPS)
  const span = SIZE * skip, piece = new Float32Array(SIZE)
  for (let s = 0; s < SPOTS; s++) {
    const from = Math.floor(((samples.length - span) * (s + 0.5)) / SPOTS)
    if (from < 0) return 0
    for (let i = 0; i < SIZE; i++) {
      let sum = 0
      for (let k = 0; k < skip; k++) sum += samples[from + i * skip + k]
      piece[i] = (sum / skip) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE))
    }
    const here = new Float64Array(STEPS)
    let all = 0
    for (let b = 0; b < STEPS * 3; b++) { // 220 Hz 往上三个八度，避开鼓和贝斯
      const c = 2 * Math.cos((2 * Math.PI * 220 * 2 ** (b / STEPS)) / slow)
      let a = 0, z = 0
      for (let i = 0; i < SIZE; i++) { const x = piece[i] + c * a - z; z = a; a = x }
      const power = Math.sqrt(Math.max(0, a * a + z * z - c * a * z))
      here[b % STEPS] += power
      all += power
    }
    if (all > 0) for (let b = 0; b < STEPS; b++) chroma[b] += here[b] / all
  }
  // 大调的七个音，常用的几个分量重些；其余五个音出现得越多越不像
  const like = [2, -1.5, 1.2, -1.5, 1.4, 0.6, -1.5, 1.8, -1.5, 1.2, -1.5, 0.6]
  let best = 0, most = -Infinity
  for (let r = 0; r < STEPS; r++) {
    let fit = 0
    for (let n = 0; n < 12; n++) fit += like[n] * chroma[(r + n * 3) % STEPS]
    if (fit > most) { most = fit; best = r }
  }
  return best / 3
}
