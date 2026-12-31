import type { Judge, Level, Result } from '../core/types'

export const LEVELS: { id: Level; name: string; say: string }[] = [
  { id: 'easy', name: '轻松', say: '一排 3 到 7 个键，按错不用重来' },
  { id: 'normal', name: '标准', say: '一排 5 到 11 个键' },
  { id: 'hard', name: '上头', say: '一排 6 到 14 个键，红键反着按' },
  { id: 'crazy', name: '不要命', say: '一排 8 到 16 个键，手慢了别怪我' },
]
export const JUDGES: Record<Judge, string> = { perfect: 'PERFECT', great: 'GREAT', good: 'COOL', bad: 'BAD', miss: 'MISS' }
// 大字开始：下面这些要做成立体字，改了就重跑 tools/glyphs.py
/** 场子热到第几级时喊什么 */
export const HEAT = ['', '热乎了！', '冒烟了！', '开锅了！', '炸了炸了！']
/** 连到第几下时喊什么 */
export const STREAK = ['', '来个鸡架！', '贼带劲！', '老带劲了！', '嘎嘎带劲！', '成精了！', '再来一锅！', '贼带劲！', '老带劲了！', '嘎嘎带劲！', '成精了！']
/** 没按好时喊什么：没按上、断了一长串、差一点 */
export const OOPS = ['白瞎了！', '哎呀妈呀！', '悬了！']
// 大字结束
/** 按完空格蹦什么大字，喊的也是这句。按中了是英文，整十连击、热度升级和没按好时是东北话 */
export function cheer(j: Judge, combo: number, lost = 0): string {
  if (j === 'miss') return OOPS[lost >= 10 ? 1 : 0]
  if (j === 'bad') return OOPS[2]
  return combo >= 10 && combo % 10 === 0 ? STREAK[Math.min(STREAK.length - 1, combo / 10)] : JUDGES[j]
}
export const RANK_SAY: Record<Result['rank'], string> = { SS: '嘎嘎带劲，没挑了', S: '贼带劲', A: '挺像样', B: '还行，有那味儿了', C: '凑合，再来一把', D: '先活动活动腿脚' }
/** 右上角小兜里的图标 */
export const ICON = {
  dumpling: '<svg viewBox="0 0 40 28"><path d="M2.6 21.6C3.4 9.4 12.4 2.6 20 2.6S36.6 9.4 37.4 21.6C31 26.4 9 26.4 2.6 21.6Z" fill="#fff6e2" stroke="#2a1b15" stroke-width="2.2" stroke-linejoin="round"/><path d="M6.4 14.4q2.6.4 3 3.2M11.2 8.6q2.6 1 2.6 4M17 5.6q2 1.6 1.4 4.6M23.6 5.6q.8 2.4-.8 4.8M29.4 8.8q-.2 2.8-2.4 4.4M33.8 14.4q-1.2 2.4-3.6 3" fill="none" stroke="#c79a63" stroke-width="1.7" stroke-linecap="round"/></svg>',
  rack: '<svg viewBox="0 0 40 28"><path d="M9 8C6.8 14 9 20.4 13.6 23.4M15.2 6.4C13.4 13 15 20.4 18.8 24.4M21.6 6C20.8 13 21.6 20.6 24 24.4M28 6.6C28.4 13 28 19.4 28.8 23" fill="none" stroke="#2a1b15" stroke-width="5" stroke-linecap="round"/><path d="M9 8C6.8 14 9 20.4 13.6 23.4M15.2 6.4C13.4 13 15 20.4 18.8 24.4M21.6 6C20.8 13 21.6 20.6 24 24.4M28 6.6C28.4 13 28 19.4 28.8 23" fill="none" stroke="#f6e0b4" stroke-width="2.4" stroke-linecap="round"/><path d="M3.4 9.6C10 3.6 25 2.6 36.4 5.4" fill="none" stroke="#2a1b15" stroke-width="8.4" stroke-linecap="round"/><path d="M3.4 9.6C10 3.6 25 2.6 36.4 5.4" fill="none" stroke="#c8571b" stroke-width="5.2" stroke-linecap="round"/><path d="M9 5.6h.1M15 4.4h.1M21.4 4h.1M28 4.4h.1" stroke="#ffeec2" stroke-width="1.8" stroke-linecap="round"/></svg>',
}
export const wan = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',')
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
