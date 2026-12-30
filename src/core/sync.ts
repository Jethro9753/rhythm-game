/**
 * 声卡的时钟和网页的时钟各走各的，读数还会抖几毫秒。
 * 这里盯着两者的差，慢慢取平均，换算时只用平均后的差，所以画面和判定不会跟着抖。
 */
export interface Sync {
  /** 读到一次：网页时间 perf（毫秒）那一刻，耳朵听到的是声卡时间 heard（秒） */
  see(heard: number, perf: number): void
  /** 网页时间（毫秒）→ 那一刻耳朵听到的声卡时间（秒） */
  at(perf: number): number
  /** 声卡停过、换过，之前的不算数 */
  reset(): void
}

/** 差出这么多秒就不是抖动，是真的变了（换了耳机、电脑睡了一觉） */
const JUMP = 0.08
/** 变了要持续这么多毫秒才信 */
const JUMP_FOR = 120
/** 平均的快慢，毫秒 */
const SLOW = 1500

export function makeSync(): Sync {
  let gap = 0, seen = 0, last = 0, odd: number | null = null
  const start = (g: number, perf: number) => { gap = g; seen = 1; last = perf; odd = null }
  return {
    see(heard, perf) {
      const g = heard - perf / 1000
      if (!seen) return start(g, perf)
      if (perf <= last) return
      if (Math.abs(g - gap) > JUMP) {
        if (odd === null) odd = perf
        else if (perf - odd >= JUMP_FOR) start(g, perf)
        return
      }
      odd = null
      seen++
      // 刚开始读数少，直接求平均；之后慢慢跟。隔很久才来一次读数时也不全信它
      const k = Math.max(1 / seen, Math.min(0.1, (perf - last) / SLOW))
      gap += (g - gap) * k
      last = perf
    },
    at: (perf) => perf / 1000 + gap,
    reset() { seen = 0; odd = null },
  }
}
