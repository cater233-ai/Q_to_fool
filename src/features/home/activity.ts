import type { Attempt } from '../study/study.ts'
import { localDay } from './summary.ts'

const dayMs = 86400000
export const activityDays = 365
export const modes = { day: '每天', week: '每周', total: '累计总量' }
export type ActivityMode = keyof typeof modes

export function dayLabel(day: number) {
  const date = new Date(day * dayMs)
  return date.getUTCFullYear() + '年' + (date.getUTCMonth() + 1) + '月' + date.getUTCDate() + '日'
}

export function intensity(count: number) {
  if (count >= 10) return 4
  if (count >= 5) return 3
  if (count >= 2) return 2
  return count > 0 ? 1 : 0
}

// 同一天跨题库只计一次，跨天重做算作新的学习活动。
export function studyActivity(attempts: readonly Attempt[], today: number) {
  const start = today - activityDays + 1
  const questions = new Map<number, Set<number>>()
  for (const { id, time } of attempts) {
    const day = localDay(new Date(time))
    if (!Number.isFinite(day) || day < start || day > today) continue
    let ids = questions.get(day)
    if (!ids) {
      ids = new Set()
      questions.set(day, ids)
    }
    ids.add(id)
  }

  // 每列从周一开始。首尾两周仅统计区间内的日期。
  const offset = (new Date(start * dayMs).getUTCDay() + 6) % 7
  const months: { column: number; label: string }[] = []
  const weeks: { start: number; end: number; count: number; total: number }[] = []
  let total = 0
  const days = Array.from({ length: activityDays }, (_, i) => {
    const day = start + i
    const count = questions.get(day)?.size ?? 0
    const column = Math.floor((offset + i) / 7)
    const date = new Date(day * dayMs)
    if (date.getUTCDate() === 1) months.push({ column, label: date.getUTCMonth() + 1 + '月' })
    total += count
    const week = (weeks[column] ??= { start: day, end: day, count: 0, total: 0 })
    week.end = day
    week.count += count
    week.total = total
    return { day, count }
  })
  return { days, weeks, offset, months, activeDays: questions.size, total }
}
