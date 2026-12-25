import test from 'node:test'
import assert from 'node:assert/strict'
import { dayLabel, intensity, studyActivity } from '../src/features/home/activity.ts'
import { localDay } from '../src/features/home/summary.ts'

const date = (year, month, day) => new Date(year, month - 1, day, 12)
const record = (time, id = 1) => ({ time: time.getTime(), id, choice: 1 })

test('近 365 天按本地日期去重，包含首尾两天，排除无效日期和区间外记录', () => {
  const today = date(2025, 1, 1)
  const earlier = new Date(2024, 11, 31, 23, 59, 59)
  const activity = studyActivity(
    [
      record(today),
      record(today),
      record(today, 2),
      record(earlier),
      record(date(2024, 1, 3)),
      record(date(2024, 1, 2)),
      record(date(2025, 1, 2)),
      record(new Date(NaN)),
    ],
    localDay(today),
  )
  assert.equal(activity.days.length, 365)
  assert.equal(activity.activeDays, 3)
  assert.equal(activity.days[0].count, 1)
  assert.equal(dayLabel(activity.days[0].day), '2024年1月3日')
  assert.equal(activity.days.at(-1).count, 2)
  assert.equal(activity.total, 4)
  assert.equal(activity.weeks.at(-1).count, 3)
  assert.equal(activity.weeks.at(-1).total, 4)
})

test('闰日和周一跨年分列，月份标签落在每月一日所在周', () => {
  const activity = studyActivity(
    [record(date(2023, 12, 31)), record(date(2024, 1, 1)), record(date(2024, 2, 29))],
    localDay(date(2024, 3, 1)),
  )
  assert.equal(activity.days.at(-2).count, 1)
  assert.equal(dayLabel(activity.days.at(-2).day), '2024年2月29日')
  assert.equal(activity.weeks.length, 53)
  const jan = activity.months.find((item) => item.label === '1月').column
  assert.equal(dayLabel(activity.weeks[jan].start), '2024年1月1日')
  assert.equal(activity.weeks[jan - 1].total, 1)
  assert.equal(activity.weeks[jan].total, 2)
  assert.equal(activity.weeks.at(-1).total, 3)
})

test('各星期起点均对应 53 列，最后一天为今天，不用未来日期补齐', () => {
  for (let i = 0; i < 7; i++) {
    const today = localDay(date(2025, 1, 6 + i))
    const activity = studyActivity([], today)
    assert.equal(activity.offset, i)
    assert.equal(activity.weeks.length, 53)
    assert.equal(activity.weeks[0].end - activity.weeks[0].start, 6 - i)
    assert.equal(activity.weeks.at(-1).end, today)
    assert.equal(activity.total, 0)
    assert.equal(activity.activeDays, 0)
    assert.ok(activity.days.every((d) => d.count === 0))
  }
})

test('无记录为灰色，刷题量在 1、2、5、10 题时逐级加深', () => {
  assert.deepEqual([0, 1, 2, 4, 5, 9, 10, 500].map(intensity), [0, 1, 2, 2, 3, 3, 4, 4])
})
