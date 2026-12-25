import { useState, type ReactNode } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { commands } from '../../services/commands'
import {
  defaultLayout,
  homeFieldCount,
  indexRule,
  metricGroups,
  metricLabels,
  moveMetric,
  profileFields,
  profileLabels,
  validGoal,
  visibleMetrics,
  type HomeField,
  type HomeLayout,
} from './layout'
import '../../styles/home-editor.css'

interface Props {
  initial: HomeLayout
  close: () => void
  children: (draft: HomeLayout) => ReactNode
}

export function HomeLayoutEditor({ initial, close, children }: Props) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState('')
  const { order, hidden } = draft
  const selectedMetrics = visibleMetrics(draft)
  const showGoal = selectedMetrics.includes('index')
  const invalidGoal = showGoal && !validGoal(draft.dailyGoal)
  function visibility(id: HomeField, label: string) {
    const visible = !hidden.includes(id)
    const last = visible && hidden.length === homeFieldCount - 1
    return (
      <label title={last ? '至少保留一项' : undefined}>
        <input
          type="checkbox"
          checked={visible}
          disabled={last}
          onChange={() =>
            setDraft({
              ...draft,
              hidden: visible ? [...hidden, id] : hidden.filter((field) => field !== id),
            })
          }
        />
        {label}
      </label>
    )
  }
  async function save() {
    try {
      await commands.invoke('home.layout', draft)
      close()
    } catch {
      setError('无法保存首页布局，请检查本地存储。')
    }
  }
  return (
    <section className="home home-designer" aria-label="编辑首页布局">
      <div className="layout-actions">
        <h2>编辑首页布局</h2>
        <button onClick={close}>取消</button>
        <button className="layout-save" disabled={invalidGoal} onClick={save}>
          保存布局
        </button>
      </div>
      <div className="layout-workspace">
        <section className="layout-preview" aria-label="首页预览">
          {children(draft)}
        </section>
        <aside className="layout-controls" aria-label="布局选项">
          <div className="layout-align">
            <h3>对齐方式</h3>
            <div>
              {(['left', 'center'] as const).map((align) => (
                <button
                  key={align}
                  aria-pressed={draft.align === align}
                  onClick={() => setDraft({ ...draft, align })}
                >
                  {align === 'left' ? '居左' : '居中'}
                </button>
              ))}
            </div>
          </div>
          <h3>首页内容</h3>
          {profileFields.map((id) => (
            <div key={id} className="layout-option">
              {visibility(id, profileLabels[id])}
            </div>
          ))}
          <div className="layout-option">{visibility('activity', '学习指数热力图')}</div>
          <h3>刷题统计</h3>
          {selectedMetrics.map((id, index) => (
            <div key={id} className="layout-option">
              {visibility(id, metricLabels[id])}
              <button
                disabled={index === 0}
                aria-label={'上移' + metricLabels[id]}
                onClick={() => setDraft(moveMetric(draft, order.indexOf(id), -1))}
              >
                <ChevronUp />
              </button>
              <button
                disabled={index === selectedMetrics.length - 1}
                aria-label={'下移' + metricLabels[id]}
                onClick={() => setDraft(moveMetric(draft, order.indexOf(id), 1))}
              >
                <ChevronDown />
              </button>
            </div>
          ))}
          {showGoal && (
            <div className="layout-goal">
              <label>
                每日目标
                <input
                  type="number"
                  min={1}
                  max={9999}
                  step={1}
                  value={draft.dailyGoal || ''}
                  aria-invalid={invalidGoal}
                  onChange={(event) =>
                    setDraft({ ...draft, dailyGoal: Number(event.target.value) })
                  }
                />
                题
              </label>
              {invalidGoal && <p role="alert">请输入 1 到 9999 的整数。</p>}
              <details>
                <summary>目标得分怎么算？</summary>
                <p>{indexRule}</p>
              </details>
            </div>
          )}
          {metricGroups.map((group) => {
            const available = group.items.filter((id) => hidden.includes(id))
            if (!available.length) return null
            return (
              <section className="metric-group" key={group.name}>
                <h3>{group.name}</h3>
                {available.map((id) => (
                  <div key={id} className="layout-option">
                    {visibility(id, metricLabels[id])}
                  </div>
                ))}
              </section>
            )
          })}
          <button className="layout-reset" onClick={() => setDraft(defaultLayout)}>
            恢复默认布局
          </button>
          {error && <p role="alert">{error}</p>}
        </aside>
      </div>
    </section>
  )
}
