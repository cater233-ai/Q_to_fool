export const profileLabels = { avatar: '头像', name: '名字', database: '数据库' }
export const metricLabels = {
  questions: '累计刷题数',
  accuracy: '答题正确率',
  days: '累计学习天数',
  longest: '最长连续天数',
  current: '当前连续天数',
  index: '今日目标得分',
  today: '今日刷题数',
  firstAccuracy: '今日首答正确率',
  corrected: '今日订正数',
  fresh: '今日新题数',
  repeated: '今日复习数',
  weekQuestions: '近7天刷题数',
  weekAccuracy: '近7天正确率',
  weekDays: '近7天学习天数',
}
export type Metric = keyof typeof metricLabels
export const metricGroups = [
  {
    name: '今日学习',
    items: ['index', 'today', 'firstAccuracy', 'corrected', 'fresh', 'repeated'],
  },
  { name: '近 7 天', items: ['weekQuestions', 'weekAccuracy', 'weekDays'] },
  { name: '累计与连续', items: ['questions', 'accuracy', 'days', 'longest', 'current'] },
] as const satisfies readonly { name: string; items: readonly Metric[] }[]
export const indexRule =
  '同一天每题只计一次。首答和末答都对计 1 题，首答错、末答对计 0.5 题，末答错计 0 题。折算题数除以每日目标，满分 100。'
export function validGoal(goal?: number): goal is number {
  return goal !== undefined && Number.isSafeInteger(goal) && goal > 0 && goal <= 9999
}
export type HomeField = keyof typeof profileLabels | Metric | 'activity'
export const profileFields = Object.keys(profileLabels) as (keyof typeof profileLabels)[]
const metrics = Object.keys(metricLabels) as Metric[]
const fields: HomeField[] = [...profileFields, ...metrics, 'activity']
export const homeFieldCount = fields.length
const originalMetrics: Metric[] = ['questions', 'accuracy', 'days', 'longest', 'current']

export interface HomeLayout {
  align: 'center' | 'left'
  order: readonly Metric[]
  hidden: readonly HomeField[]
  dailyGoal: number
}

export const defaultLayout: HomeLayout = {
  align: 'center',
  order: metrics,
  hidden: metrics.filter((id) => !originalMetrics.includes(id)),
  dailyGoal: 5,
}

// 新增统计项默认不展示，避免升级改变用户已保存的首页。
export function readLayout(value?: Partial<HomeLayout> | null): HomeLayout {
  const order = Array.isArray(value?.order) ? value.order.filter((id) => metrics.includes(id)) : []
  const hidden = fields.filter(
    (id) =>
      (Array.isArray(value?.hidden) && value.hidden.includes(id)) ||
      (defaultLayout.hidden.includes(id) && !order.some((metric) => metric === id)),
  )
  const goal = value?.dailyGoal
  return {
    align: value?.align === 'left' ? 'left' : 'center',
    order: [...new Set([...order, ...metrics])],
    hidden: hidden.length === fields.length ? defaultLayout.hidden : hidden,
    dailyGoal: validGoal(goal) ? goal : defaultLayout.dailyGoal,
  }
}

export function visibleMetrics(layout: HomeLayout) {
  return layout.order.filter((id) => !layout.hidden.includes(id))
}
export function moveMetric(layout: HomeLayout, index: number, offset: -1 | 1): HomeLayout {
  const order = [...layout.order]
  let to = index + offset
  while (order[to] && layout.hidden.includes(order[to])) to += offset
  if (!order[index] || !order[to]) return layout
  order.splice(to, 0, ...order.splice(index, 1))
  return { ...layout, order }
}
