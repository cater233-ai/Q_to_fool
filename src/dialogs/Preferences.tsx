import { useEffect, useRef, type PointerEvent } from 'react'
import { PanelLeft, SlidersHorizontal, Database, FolderSync, Keyboard, Bot, X } from 'lucide-react'
import { AgentConfig } from '../features/agent/AgentConfig'
import { Categories } from './Categories'
import { useApp } from '../stores/workspace'
import { commands } from '../services/commands'
import type { SettingsPage } from '../contracts/desktop'

import { panels, settings } from './labels'
const tabs = {
  sidebar: PanelLeft,
  general: SlidersHorizontal,
  database: Database,
  data: FolderSync,
  keys: Keyboard,
  agent: Bot,
} as const

function Switch({ name, on, toggle }: { name: string; on: boolean; toggle: () => void }) {
  return (
    <div className="row">
      <span>{name}</span>
      <button
        aria-label={name}
        role="switch"
        className="toggle"
        aria-checked={on}
        onClick={toggle}
      />
    </div>
  )
}
function Contents() {
  const { tab, panel, dark, compact, study } = useApp()
  if (panel === 'view' || (panel === 'settings' && tab === 'general'))
    return (
      <>
        <Switch
          name="展开左栏"
          on={!compact}
          toggle={() => commands.invoke('sidebar.compact', !compact)}
        />
        <Switch
          name="深色主题"
          on={dark}
          toggle={() => commands.invoke('view.theme', dark ? 'light' : 'dark')}
        />
        <div className="row">
          <span>左栏宽度</span>
          <button onClick={() => commands.invoke('sidebar.width', 210)}>恢复默认</button>
        </div>
      </>
    )
  if (panel === 'plugins')
    return (
      <>
        <Switch
          name="记忆卡片（内置示例）"
          on={study.cards}
          toggle={() =>
            commands.invoke('plugin.enable', { pluginId: 'memory', enabled: !study.cards })
          }
        />
        <p className="muted">开启后可以从左栏或通过 Agent 打开记忆卡片。</p>
      </>
    )
  if (panel === 'help')
    return (
      <>
        <p>选择题目后可以向 Agent 要提示。提交后可分析错因。模型提议的操作只有点击确认才会执行。</p>
        <p>在「设置 → Agent」配置兼容服务。关闭「附带学习数据」可只发送对话内容。</p>
      </>
    )
  switch (tab) {
    case 'sidebar':
      return <Categories />
    case 'agent':
      return <AgentConfig />
    case 'database':
      return <p>本地 SQLite · 答题记录、会话和布局</p>
    case 'keys':
      return (
        <>
          <p>Esc　关闭浮窗或聊天</p>
          <p>Enter　发送消息</p>
          <p>Shift + Enter　换行</p>
        </>
      )
    case 'data':
      return (
        <>
          {['导入题库', '导出题库', '备份', '恢复'].map((t) => (
            <div className="row" key={t}>
              <span>{t}</span>
              <small>尚未接入</small>
            </div>
          ))}
        </>
      )
  }
}
export function Preferences() {
  const { tab, panel } = useApp()
  const ref = useRef<HTMLElement>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  function close() {
    void commands.invoke('window.dismiss')
  }
  function clamp(x: number, y: number) {
    const w = ref.current!
    Object.assign(w.style, {
      transform: 'none',
      left: Math.max(4, Math.min(x, innerWidth - w.offsetWidth - 4)) + 'px',
      top: Math.max(4, Math.min(y, innerHeight - w.offsetHeight - 4)) + 'px',
    })
  }
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    const resize = () => {
      const w = ref.current!
      if (w.style.left) clamp(w.offsetLeft, w.offsetTop)
    }
    window.addEventListener('keydown', esc)
    window.addEventListener('resize', resize)
    return () => {
      window.removeEventListener('keydown', esc)
      window.removeEventListener('resize', resize)
    }
  }, [])
  function down(e: PointerEvent<HTMLDivElement>) {
    if ((e.target as Element).closest('button') || e.button !== 0) return
    const dialog = ref.current!
    const box = dialog.getBoundingClientRect()
    // 上浮过程中开始拖动时，从鼠标按下的实际位置接管。
    const rise = dialog
      .getAnimations()
      .find((a) => a instanceof CSSAnimation && a.animationName === 'window-rise')
    if (rise) {
      rise.cancel()
      clamp(box.left, box.top)
    }
    start.current = { x: e.clientX - box.left, y: e.clientY - box.top }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  if (!panel) return null
  return (
    <div
      className="veil"
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section ref={ref} className="window" role="dialog" aria-modal="true" data-kind={panel}>
        <div
          className="handle"
          onPointerDown={down}
          onPointerMove={(e) => {
            if (start.current) clamp(e.clientX - start.current.x, e.clientY - start.current.y)
          }}
          onLostPointerCapture={() => (start.current = null)}
          onDoubleClick={() => ref.current?.removeAttribute('style')}
        >
          <h2>{panels[panel]}</h2>
          <button autoFocus aria-label="关闭浮窗" onClick={close}>
            <X />
          </button>
        </div>
        <div className="inside">
          {panel === 'settings' && (
            <nav className="prefs">
              {(Object.keys(tabs) as SettingsPage[]).map((id) => {
                const Icon = tabs[id]
                return (
                  <button
                    key={id}
                    aria-pressed={tab === id}
                    onClick={() => commands.invoke('window.settings', id)}
                  >
                    <Icon />
                    {settings[id]}
                  </button>
                )
              })}
            </nav>
          )}
          <section key={tab} className="content">
            {panel === 'settings' && <h3>{settings[tab]}</h3>}
            <Contents />
          </section>
        </div>
      </section>
    </div>
  )
}
