import type { Judge, Level, Result } from '../core/types'

export const LEVELS: { id: Level; name: string }[] = [{ id: 'easy', name: '轻松' }, { id: 'normal', name: '标准' }, { id: 'hard', name: '上头' }]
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
