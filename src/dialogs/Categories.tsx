import { useState } from 'react'
import { settingTarget } from './settingsIndex'
import { useApp } from '../stores/workspace'
import { commands } from '../services/commands'

export function Categories() {
  const { groups } = useApp()
  const [name, set] = useState('')
  return (
    <>
      <p className="muted">拖动左栏按钮调整顺序或分类。移除分类时，按钮会移到第一组。</p>
      {groups.map((g, i) => (
        <div key={g.id} className="row" {...settingTarget('groups')}>
          <input
            key={g.name}
            aria-label="分类名"
            defaultValue={g.name}
            maxLength={18}
            onBlur={(e) => {
              const input = e.currentTarget
              input.value = input.value.trim()
              if (input.value === g.name) return
              void commands
                .invoke('sidebar.group.rename', { id: g.id, name: input.value })
                .catch(() => {
                  input.value = g.name
                })
            }}
          />
          <button
            className="small"
            disabled={i === 0}
            onClick={() => commands.invoke('sidebar.group.move', { id: g.id, index: i - 1 })}
          >
            ↑
          </button>
          <button
            className="small"
            disabled={i === groups.length - 1}
            onClick={() => commands.invoke('sidebar.group.move', { id: g.id, index: i + 1 })}
          >
            ↓
          </button>
          <button
            disabled={groups.length === 1}
            onClick={() => commands.invoke('sidebar.group.remove', g.id)}
          >
            移除
          </button>
        </div>
      ))}
      <div className="row" {...settingTarget('addGroup')}>
        <input
          placeholder="新分类名称"
          value={name}
          maxLength={18}
          onChange={(e) => set(e.target.value)}
        />
        <button
          disabled={!name.trim() || groups.some((g) => g.name === name.trim())}
          onClick={() => commands.invoke('sidebar.group.add', name).then(() => set(''))}
        >
          添加分类
        </button>
      </div>
      <button {...settingTarget('resetGroups')} onClick={() => commands.invoke('sidebar.reset')}>
        恢复默认布局
      </button>
    </>
  )
}
