import test from 'node:test'
import assert from 'node:assert/strict'
import { dailyIndex, localDay, studySummary } from '../src/features/home/summary.ts'
import {
  defaultLayout,
  visibleMetrics,
  metricGroups,
  moveMetric,
  readLayout,
  profileFields,
} from '../src/features/home/layout.ts'

test('首页布局兼容旧工作区，过滤无效字段并补全统计项', () => {
  assert.deepEqual(readLayout(), defaultLayout)
  const layout = readLayout({
    align: 'invalid',
    order: ['accuracy', 'accuracy', 'invalid'],
    hidden: ['database', 'invalid', 'database'],
  })
  assert.deepEqual(
    layout.order.filter((id) => !layout.hidden.includes(id)),
    ['accuracy', 'questions', 'days', 'longest', 'current'],
  )
  assert.deepEqual(layout.hidden, ['database', ...defaultLayout.hidden])
  assert.equal(layout.align, 'center')
  assert.deepEqual(
    readLayout({ hidden: [...profileFields, ...layout.order, 'activity'] }),
    defaultLayout,
  )
  assert.ok(readLayout({ hidden: ['activity'] }).hidden.includes('activity'))
})
test('新增指标默认隐藏，启用后保留自定义顺序、目标和勾选状态', () => {
  const all = metricGroups.flatMap((group) => group.items)
  assert.deepEqual(all.sort(), [...defaultLayout.order].sort())
  const layout = readLayout({ order: ['index', 'today'], dailyGoal: 23 })
  assert.equal(layout.hidden.includes('index'), false)
  assert.equal(layout.dailyGoal, 23)
  assert.deepEqual(readLayout(layout), layout)
  assert.equal(readLayout({ dailyGoal: 0 }).dailyGoal, defaultLayout.dailyGoal)
  assert.equal(readLayout({ dailyGoal: 1.5 }).dailyGoal, defaultLayout.dailyGoal)
  const sparse = readLayout({ order: ['current', 'index', 'today'], hidden: ['index'] })
  assert.equal(moveMetric(sparse, 0, 1).order[2], 'current')
})
test('统计列表保持用户排序和隐藏状态，取消全部指标后不显示统计入口', () => {
  const layout = readLayout({ order: ['accuracy', 'days', 'questions'], hidden: ['days'] })
  assert.deepEqual(visibleMetrics(layout), ['accuracy', 'questions', 'longest', 'current'])
  assert.deepEqual(visibleMetrics({ ...layout, hidden: layout.order }), [])
})
test('调整统计顺序不修改原布局，首尾不可越界', () => {
  const moved = moveMetric(defaultLayout, 0, 1)
  assert.equal(moved.order[0], 'accuracy')
  assert.equal(defaultLayout.order[0], 'questions')
  assert.equal(moveMetric(moved, 0, -1), moved)
  assert.equal(moveMetric(moved, moved.order.length - 1, 1), moved)
})

const byId = new Map([
  [1, { answer: 1 }],
  [2, { answer: 2 }],
])
const today = localDay(new Date(2026, 0, 2))
const record = (day, id = 1, choice = 1) => ({
  id,
  choice,
  time: new Date(2026, 0, 2 + day, 12).getTime(),
})

test('首页没有作答时保持空正确率', () => {
  assert.deepEqual(studySummary([], byId, today), {
    questions: 0,
    accuracy: null,
    days: 0,
    longest: 0,
    current: 0,
    today: 0,
    firstAccuracy: null,
    corrected: 0,
    fresh: 0,
    repeated: 0,
    credit: null,
    weekQuestions: 0,
    weekAccuracy: null,
    weekDays: 0,
  })
})
test('累计题数按编号去重，正确率按每次作答，连续天数按当地日期跨年统计', () => {
  const attempts = [record(-1), record(-3), record(-2), record(-1, 2, 1), record(-6)]
  assert.deepEqual(studySummary(attempts, byId, today), {
    questions: 2,
    accuracy: 80,
    days: 4,
    longest: 3,
    current: 3,
    today: 0,
    firstAccuracy: null,
    corrected: 0,
    fresh: 0,
    repeated: 0,
    credit: null,
    weekQuestions: 2,
    weekAccuracy: 80,
    weekDays: 4,
  })
  assert.equal(studySummary(attempts, byId, today + 1).current, 0)
})
test('历史最长连续天数与本次连续天数分开统计', () => {
  const attempts = [-7, -6, -5, -1, 0, 1].map((day) => record(day))
  assert.deepEqual(studySummary(attempts, byId, today), {
    questions: 1,
    accuracy: 100,
    days: 5,
    longest: 3,
    current: 2,
    today: 1,
    firstAccuracy: 100,
    corrected: 0,
    fresh: 0,
    repeated: 1,
    credit: 1,
    weekQuestions: 1,
    weekAccuracy: 100,
    weekDays: 4,
  })
})
test('乱序作答按时间区分首答和末答，同题反复提交不重复得分', () => {
  const later = { ...record(0, 2, 2), time: record(0).time + 100 }
  const attempts = [later, record(0, 2, 1), record(0), record(0), record(-7, 1), later]
  const result = studySummary(attempts, byId, today)
  assert.equal(result.today, 2)
  assert.equal(result.fresh, 1)
  assert.equal(result.repeated, 1)
  assert.equal(result.corrected, 1)
  assert.equal(result.firstAccuracy, 50)
  assert.equal(result.credit, 1.5)
  assert.equal(dailyIndex(result.credit, 5), 30)
  assert.equal(dailyIndex(result.credit, 0), null)
  assert.equal(dailyIndex(result.credit, 1), 100)
  assert.equal(result.weekDays, 1)
  assert.equal(result.weekAccuracy, 80)
  const wrongAgain = studySummary(
    [...attempts, { ...later, choice: 0, time: later.time + 1 }],
    byId,
    today,
  )
  assert.equal(wrongAgain.credit, 1)
  assert.equal(wrongAgain.corrected, 0)
})
test('缺失答案、未来日期和无效时间不参与评分，跨天后重新统计', () => {
  const records = [record(0, 3), record(1), { ...record(0), time: NaN }]
  const summary = studySummary(records, byId, today)
  assert.equal(summary.firstAccuracy, null)
  assert.equal(dailyIndex(summary.credit, 5), null)
  assert.equal(summary.today, 1)
  assert.equal(studySummary(records, byId, today + 1).credit, 1)
  assert.equal(studySummary([record(0, 1, 2)], byId, today).credit, 0)
})
