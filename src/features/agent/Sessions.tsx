import { useState } from 'react'
import { useApp } from '../../stores/workspace'
import { commands } from '../../services/commands'

export function Sessions({ back }: { back: () => void }) {
  const { sessions, active } = useApp()
  const [editing, set] = useState(''),
    [name, rename] = useState(''),
    [removing, confirm] = useState('')
  return (
    <div className="sessions">
      {sessions.map((t) => {
        const save = () => {
          if (name.trim()) {
            void commands.invoke('chat.rename', { id: t.id, title: name })
            set('')
          }
        }
        return (
          <div key={t.id} className={'session-row ' + (active === t.id ? 'active' : '')}>
            {editing === t.id ? (
              <>
                <input
                  autoFocus
                  aria-label="会话名称"
                  value={name}
                  maxLength={40}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) save()
                  }}
                  onChange={(e) => rename(e.target.value)}
                />
                <button onClick={save}>保存</button>
                <button onClick={() => set('')}>取消</button>
              </>
            ) : removing === t.id ? (
              <>
                <span className="confirm">删除「{t.title}」及全部消息？</span>
                <button onClick={() => confirm('')}>取消</button>
                <button
                  className="danger"
                  onClick={() => {
                    void commands.invoke('chat.delete', t.id)
                    confirm('')
                  }}
                >
                  确认删除
                </button>
              </>
            ) : (
              <>
                <button
                  className="session-name"
                  onClick={() => {
                    void commands.invoke('chat.select', t.id)
                    back()
                  }}
                >
                  <span className="session-text">
                    <span>{t.title}</span>
                    <small>{t.draft ? '草稿 · ' + t.draft : t.messages.length + ' 条消息'}</small>
                  </span>
                </button>
                <button
                  onClick={() => {
                    set(t.id)
                    rename(t.title)
                    confirm('')
                  }}
                >
                  重命名
                </button>
                <button
                  onClick={() => {
                    confirm(t.id)
                    set('')
                  }}
                >
                  删除
                </button>
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}
