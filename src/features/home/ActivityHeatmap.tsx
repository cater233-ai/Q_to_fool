import { memo, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useApp } from '../../stores/workspace'
import { dayLabel, intensity, modes, studyActivity, type ActivityMode } from './activity'
import '../../styles/activity.css'

const scales = ['0 题', '1 题', '2–4 题', '5–9 题', '10 题及以上']
type Activity = ReturnType<typeof studyActivity>

function chartItems(activity: Activity, mode: ActivityMode) {
  if (mode === 'day') {
    return activity.days.map(({ day, count }) => ({
      label: dayLabel(day) + ' · ' + count + ' 题',
      count,
    }))
  }
  return activity.weeks.map(({ start, end, count, total }) => {
    if (mode === 'total')
      return { label: '截至' + dayLabel(end) + ' · 累计 ' + total + ' 题', count: total }
    const range = start === end ? dayLabel(end) : dayLabel(start) + ' 至 ' + dayLabel(end)
    return { label: range + ' · ' + count + ' 题', count }
  })
}

interface CellProps {
  id: string
  item: { count: number; label: string }
  position: number
  slot: number
  peak: number
  active: boolean
  select: (i: number) => void
}

// 鼠标经过时只更新新旧两个格子。
const ActivityCell = memo(function ActivityCell({
  id,
  item,
  position,
  slot,
  peak,
  active,
  select,
}: CellProps) {
  const daily = slot >= 0
  return (
    <div
      id={id}
      role="option"
      aria-label={item.label}
      aria-selected={active}
      data-level={daily ? intensity(item.count) : undefined}
      style={daily ? { gridColumn: Math.floor(slot / 7) + 1, gridRow: (slot % 7) + 1 } : undefined}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') select(position)
      }}
      onClick={() => select(position)}
    >
      {!daily && (
        <div
          className="activity-bar"
          style={{ height: (100 * item.count) / peak + '%' }}
          data-empty={item.count === 0}
        />
      )}
    </div>
  )
})

function ActivityChart({ activity, mode }: { activity: Activity; mode: ActivityMode }) {
  const listId = useId()
  const viewport = useRef<HTMLDivElement>(null)
  const [selected, select] = useState<number | null>(null)
  const items = useMemo(() => chartItems(activity, mode), [activity, mode])
  const last = items.length - 1
  const active = selected ?? last
  const daily = mode === 'day'
  const peak = daily ? 0 : Math.max(1, ...items.map((item) => item.count))

  useLayoutEffect(() => {
    const view = viewport.current!
    // 窄窗口默认露出最近几周。用户手动滚动后保留查看位置。
    let atEnd = true
    const track = () => {
      atEnd = view.scrollWidth - view.clientWidth - view.scrollLeft < 2
    }
    const resize = new ResizeObserver(() => {
      if (atEnd) view.scrollLeft = view.scrollWidth
    })
    view.scrollLeft = view.scrollWidth
    view.addEventListener('scroll', track)
    resize.observe(view)
    const labels = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          entry.target.toggleAttribute('data-clipped', entry.intersectionRatio < 0.99)
        }
      },
      { root: view, threshold: 0.99 },
    )
    view.querySelectorAll('.activity-months span').forEach((label) => labels.observe(label))
    return () => {
      labels.disconnect()
      resize.disconnect()
      view.removeEventListener('scroll', track)
    }
  }, [])

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const step = daily ? 7 : 1
    const keys: Record<string, number> = {
      ArrowUp: active - 1,
      ArrowDown: active + 1,
      ArrowLeft: active - step,
      ArrowRight: active + step,
      Home: 0,
      End: last,
    }
    if (!Object.hasOwn(keys, event.key)) return
    event.preventDefault()
    const next = Math.max(0, Math.min(last, keys[event.key]))
    select(next)
    document
      .getElementById(listId + '-' + next)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  return (
    <>
      <div className="activity-scroll" ref={viewport}>
        <div className="activity-year">
          <div
            className="activity-chart"
            data-mode={mode}
            role="listbox"
            aria-label={'学习指数 · ' + modes[mode]}
            tabIndex={0}
            aria-activedescendant={listId + '-' + active}
            data-inspecting={selected !== null}
            onFocus={() => select((current) => current ?? last)}
            onKeyDown={navigate}
            onBlur={() => select(null)}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse' && !e.currentTarget.matches(':focus-visible'))
                select(null)
            }}
          >
            {items.map((item, i) => (
              <ActivityCell
                key={i}
                id={listId + '-' + i}
                item={item}
                position={i}
                slot={daily ? activity.offset + i : -1}
                peak={peak}
                active={active === i}
                select={select}
              />
            ))}
          </div>
          <div className="activity-months" aria-hidden>
            {activity.months.map(({ column, label }) => (
              <span
                key={column}
                style={{
                  gridColumn: Math.min(column + 1, activity.weeks.length - 2) + ' / span 3',
                  justifySelf: column > activity.weeks.length - 3 ? 'end' : 'start',
                }}
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="activity-foot">
        <span>
          {selected !== null
            ? items[selected].label
            : '近 365 天学习 ' +
              activity.activeDays +
              ' 天' +
              (daily ? '' : ' · 共 ' + activity.total + ' 题')}
        </span>
        {daily && (
          <span className="activity-scale" aria-label="每天刷题量，从少到多">
            少
            {scales.map((label, i) => (
              <i key={i} data-level={i} title={label} />
            ))}
            多
          </span>
        )}
      </div>
    </>
  )
}

export const ActivityHeatmap = memo(function ActivityHeatmap({ today }: { today: number }) {
  const attempts = useApp((s) => s.study.attempts)
  const activity = useMemo(() => studyActivity(attempts, today), [attempts, today])
  const [mode, setMode] = useState<ActivityMode>('day')
  return (
    <section className="activity" aria-label="学习指数热力图">
      <div className="activity-heading">
        <h3>学习指数</h3>
        <div role="group" aria-label="统计周期">
          {(Object.keys(modes) as ActivityMode[]).map((id) => (
            <button type="button" key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>
              {modes[id]}
            </button>
          ))}
        </div>
      </div>
      <ActivityChart key={mode + today} activity={activity} mode={mode} />
    </section>
  )
})
