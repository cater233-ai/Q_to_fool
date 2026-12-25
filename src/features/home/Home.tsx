import { useEffect, useId, useMemo, useState } from 'react'
import { ChartNoAxesColumn, Pencil } from 'lucide-react'
import { HomeLayoutEditor } from './HomeLayoutEditor'
import { ActivityHeatmap } from './ActivityHeatmap'
import {
  indexRule,
  metricLabels,
  visibleMetrics,
  profileFields,
  type HomeLayout,
  type Metric,
} from './layout'
import { useApp } from '../../stores/workspace'
import { PluginRegion } from '../plugins/PluginRegion'
import { Avatar } from '../setup/IdentityFields'
import { connectionTitle, useSetup } from '../setup/state'
import { useQuestions } from '../study/questions'
import { dailyIndex, localDay, studySummary } from './summary'
import '../../styles/home.css'

const percent = (value: number | null) => (value === null ? '—' : value + '%')

function useToday() {
  const [today, setToday] = useState(() => localDay(new Date()))
  useEffect(() => {
    const refresh = () => setToday(localDay(new Date()))
    const midnight = new Date()
    midnight.setHours(24, 0, 0, 0)
    const timer = window.setTimeout(refresh, midnight.getTime() - Date.now() + 50)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [today])
  return today
}

function StudyStats({ metrics, goal, today }: { metrics: Metric[]; goal: number; today: number }) {
  const attempts = useApp((s) => s.study.attempts)
  const byId = useQuestions((s) => s.byId)
  const stats = useMemo(() => studySummary(attempts, byId, today), [attempts, byId, today])
  const index = dailyIndex(stats.credit, goal)
  const values: Record<Metric, string | number> = {
    questions: stats.questions.toLocaleString('zh-CN'),
    accuracy: percent(stats.accuracy),
    days: stats.days + ' 天',
    longest: stats.longest + ' 天',
    current: stats.current + ' 天',
    index: index === null ? '—' : index + ' 分',
    today: stats.today,
    firstAccuracy: percent(stats.firstAccuracy),
    corrected: stats.corrected,
    fresh: stats.fresh,
    repeated: stats.repeated,
    weekQuestions: stats.weekQuestions,
    weekAccuracy: percent(stats.weekAccuracy),
    weekDays: stats.weekDays + ' 天',
  }
  return (
    <dl className="home-stats" aria-label="刷题统计">
      {metrics.map((id) => (
        <div key={id} title={id === 'index' ? '每日目标 ' + goal + ' 题。' + indexRule : undefined}>
          <dt>{metricLabels[id]}</dt>
          <dd>{values[id]}</dd>
        </div>
      ))}
    </dl>
  )
}

function HomeContent({ layout, onEdit }: { layout: HomeLayout; onEdit?: () => void }) {
  const today = useToday()
  const statsId = useId()
  const { person, connection } = useSetup((s) => s.setup)
  const metrics = visibleMetrics(layout)
  const showProfile = profileFields.some((id) => !layout.hidden.includes(id))
  const showActivity = !layout.hidden.includes('activity')
  // 只保留统计时直接展示列表，避免首页空白。
  const showStatsButton = metrics.length > 0 && (showProfile || showActivity)
  const stats = (
    <PluginRegion name="home.stats">
      {metrics.length > 0 && <StudyStats metrics={metrics} goal={layout.dailyGoal} today={today} />}
    </PluginRegion>
  )
  return (
    <>
      <div className="home-actions">
        {showStatsButton && (
          <button type="button" popoverTarget={statsId}>
            <ChartNoAxesColumn />
            统计
          </button>
        )}
        {onEdit && (
          <button type="button" className="home-edit" aria-label="编辑首页布局" onClick={onEdit}>
            <Pencil />
            编辑
          </button>
        )}
      </div>
      <PluginRegion name="home">
        <div className="home-content" data-align={layout.align}>
          <PluginRegion name="home.profile">
            {showProfile && (
              <div className="home-person">
                {!layout.hidden.includes('avatar') && <Avatar person={person} />}
                {!layout.hidden.includes('name') && <h2>{person.name}</h2>}
                {!layout.hidden.includes('database') && <p>{connectionTitle(connection)}</p>}
              </div>
            )}
          </PluginRegion>
          <PluginRegion name="home.activity">
            {showActivity && <ActivityHeatmap today={today} />}
          </PluginRegion>
          {showStatsButton ? (
            <div id={statsId} className="stats-popup" popover="auto" aria-label="刷题统计">
              {stats}
            </div>
          ) : (
            stats
          )}
        </div>
      </PluginRegion>
    </>
  )
}

export function Home() {
  const layout = useApp((s) => s.homeLayout)
  const [editing, setEditing] = useState(false)
  if (editing)
    return (
      <HomeLayoutEditor initial={layout} close={() => setEditing(false)}>
        {(draft) => <HomeContent layout={draft} />}
      </HomeLayoutEditor>
    )
  return (
    <section className="home" aria-label="首页">
      <HomeContent layout={layout} onEdit={() => setEditing(true)} />
    </section>
  )
}
