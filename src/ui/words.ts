import type { Judge, Level, Result } from '../core/types'

export const LEVELS: { id: Level; name: string; say: string }[] = [
  { id: 'easy', name: '轻松', say: '一排 3 到 7 个键，按错不用重来' },
  { id: 'normal', name: '标准', say: '一排 5 到 11 个键' },
  { id: 'hard', name: '上头', say: '一排 6 到 14 个键，红键反着按' },
  { id: 'crazy', name: '不要命', say: '一排 8 到 16 个键，手慢了别怪我' },
]
export const JUDGES: Record<Judge, string> = { perfect: '带劲', great: '不赖', good: '还行', bad: '悬', miss: '白瞎' }
/** 按中时蹦出来的话，连得越多越夸张 */
export function cheer(j: Judge, combo: number, chain: number): string {
  if (j === 'perfect') return chain >= 30 ? '嘎嘎带劲！' : chain >= 20 ? '老带劲了！' : chain >= 10 ? '贼带劲！' : '带劲！'
  if (j === 'great') return combo >= 10 ? '真不赖！' : '不赖！'
  return { good: '还行', bad: '差点意思', miss: '白瞎了' }[j]
}
export const RANK_SAY: Record<Result['rank'], string> = { SS: '嘎嘎带劲，没挑了', S: '贼带劲', A: '挺像样', B: '还行，有那味儿了', C: '凑合，再来一把', D: '先活动活动腿脚' }
export const wan = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',')
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
