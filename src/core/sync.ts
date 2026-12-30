/**
 * 声卡的时钟和网页的时钟各走各的，读数会抖；声卡偶尔卡一下，声音就真的往后错几毫秒。
 * 这里盯着两者的差：最近一小会儿的读数掐头去尾取平均，再平滑地靠过去。抖动不理，真错了一秒内跟上。
 */
export interface Sync {
  /** 读到一次：网页时间 perf（毫秒）那一刻，耳朵听到的是声卡时间 heard（秒） */
  see(heard: number, perf: number): void
  /** 网页时间（毫秒）→ 那一刻耳朵听到的声卡时间（秒） */
  at(perf: number): number
  /** 声卡停过，之前的不算数 */
  reset(): void
}

/** 看最近多少毫秒的读数 */
const RECENT = 600
/** 至少几次读数才敢动。切后台回来的头一两次不可信 */
const FEW = 5
/** 刚开始的这么多毫秒里直接用平均，不慢慢靠 */
const FRESH = 300
/** 靠过去的快慢，毫秒 */
const EASE = 150
/** 差出这么多秒是换了耳机之类，直接跳过去 */
const JUMP = 0.08

export function makeSync(): Sync {
  let gap = 0, since = 0, last = -Infinity
  let recent: { gap: number; perf: number }[] = []
  return {
    see(heard, perf) {
      if (perf <= last) return
      const first = last === -Infinity
      if (first) since = perf
      const step = perf - last
      last = perf
      recent = recent.filter((r) => perf - r.perf < RECENT)
      recent.push({ gap: heard - perf / 1000, perf })
      const fresh = perf - since < FRESH
      if (!fresh && recent.length < FEW) return
      const sorted = recent.map((r) => r.gap).sort((a, b) => a - b), cut = Math.floor(sorted.length / 4)
      const kept = sorted.slice(cut, sorted.length - cut), mid = kept.reduce((a, b) => a + b, 0) / kept.length
      if (fresh || Math.abs(mid - gap) > JUMP) gap = mid
      else gap += (mid - gap) * Math.min(1, Math.min(step, 50) / EASE)
    },
    at: (perf) => perf / 1000 + gap,
    reset() { last = -Infinity; recent = [] },
  }
}
