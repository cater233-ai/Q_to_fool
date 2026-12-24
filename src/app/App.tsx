import type { CSSProperties } from 'react'
import { AgentChat } from '../features/agent/AgentChat'
import { Preferences } from '../dialogs/Preferences'
import { Header } from '../layouts/Header'
import { Navigation } from '../layouts/Navigation'
import { pages } from '../features/study/study'
import { commands } from '../services/commands'
import { useApp } from '../stores/workspace'

export function App() {
  const {
    dark,
    chat,
    panel,
    compact,
    width,
    warning,
    study: { page },
  } = useApp()
  return (
    <div
      className={'app ' + (compact ? 'compact' : '')}
      data-theme={dark ? 'dark' : 'light'}
      style={{ '--navw': width + 'px' } as CSSProperties}
    >
      <div className="workspace" inert={!!panel}>
        <Header />
        <div className="panel">
          <Navigation />
          <button
            className="splitter"
            role="separator"
            aria-orientation="vertical"
            aria-valuemin={152}
            aria-valuemax={360}
            aria-valuenow={width}
            aria-label="调整左栏宽度"
            onDoubleClick={() => commands.invoke('sidebar.width', 210)}
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId))
                void commands.invoke('sidebar.width', e.clientX)
            }}
            onKeyDown={(e) => {
              if (e.key.startsWith('Arrow'))
                void commands.invoke('sidebar.width', width + (e.key === 'ArrowRight' ? 8 : -8))
            }}
          />
          <main className="page">
            <h2 key={page}>{pages[page]}</h2>
          </main>
        </div>
      </div>
      {warning && (
        <div className="warning" role="alert">
          {warning}
        </div>
      )}
      {chat && <AgentChat />}
      {panel && <Preferences />}
    </div>
  )
}
