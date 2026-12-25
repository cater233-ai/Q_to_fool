import { RotateCw, Moon, Sun, Minus, Square, X } from 'lucide-react'
import { commands } from '../services/commands'
import { PluginRegion } from '../features/plugins/PluginRegion'
import { panels } from '../dialogs/labels'
import { useApp } from '../stores/workspace'

export function Header({ setup = false }: { setup?: boolean }) {
  const { dark, chat } = useApp()
  return (
    <header className="frame" data-tauri-drag-region>
      <span className="qtf-name" data-tauri-drag-region>
        Q_to_fool
      </span>
      {!setup && (
        <nav className="qtf-group qtf-menu">
          <PluginRegion name="toolbar">
            {(['view', 'plugins', 'agent', 'settings', 'help'] as const).map((id) =>
              id === 'agent' ? (
                <button
                  key={id}
                  data-agent
                  aria-expanded={chat}
                  onClick={() => commands.invoke('window.agent')}
                >
                  Agent
                </button>
              ) : (
                <button key={id} onClick={() => commands.invoke(`window.${id}`)}>
                  {panels[id]}
                </button>
              ),
            )}
          </PluginRegion>
        </nav>
      )}
      <div className="qtf-group qtf-tools">
        {!setup && (
          <button aria-label="刷新" onClick={() => commands.invoke('view.refresh')}>
            <RotateCw />
          </button>
        )}
        <button
          aria-label="切换主题"
          onClick={() => commands.invoke('view.theme', dark ? 'light' : 'dark')}
        >
          {dark ? <Moon /> : <Sun />}
        </button>
      </div>
      <div className="qtf-group qtf-window">
        <button
          aria-label="最小化"
          disabled={!commands.has('window.minimize')}
          onClick={() => commands.invoke('window.minimize')}
        >
          <Minus />
        </button>
        <button
          aria-label="最大化"
          disabled={!commands.has('window.toggleMaximize')}
          onClick={() => commands.invoke('window.toggleMaximize')}
        >
          <Square />
        </button>
        <button
          className="qtf-x"
          aria-label="关闭"
          disabled={!commands.has('window.close')}
          onClick={() => commands.invoke('window.close')}
        >
          <X />
        </button>
      </div>
    </header>
  )
}
