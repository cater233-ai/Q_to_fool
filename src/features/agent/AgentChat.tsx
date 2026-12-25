import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUp, History, Plus, X, Square, MessageSquare } from 'lucide-react'
import { activeThread, editThread } from './chat'
import { Sessions } from './Sessions'
import { useContentTransition } from '../../layouts/useContentTransition'
import { commands } from '../../services/commands'
import { decide, resolveProposal } from './actions'
import { update, useApp } from '../../stores/workspace'

export function AgentChat() {
  const { study, profile, pending, share, profileWarning } = useApp()
  const t = activeThread(),
    busy = !!pending[t.id],
    different = profile.base && t.endpoint && t.endpoint !== profile.base
  const [history, setHistory] = useState(false)
  const [createdId, setCreatedId] = useState<string | null>(null)
  const created = createdId === t.id && !history
  const view = history ? 'sessions' : t.id
  const content = useContentTransition(view, history ? 'right' : 'left')
  const area = useRef<HTMLDivElement>(null),
    pane = useRef<HTMLElement>(null)
  const close = () => commands.invoke('window.dismiss')

  // 首帧绘制前就对齐顶栏按钮，避免聊天框从左侧跳到目标位置。
  useLayoutEffect(() => {
    const chat = pane.current!
    const app = chat.offsetParent
    const anchor = app?.querySelector('[data-agent]')
    if (!app || !anchor) return
    const locate = () => {
      const bounds = app.getBoundingClientRect()
      const button = anchor.getBoundingClientRect()
      const rightLimit = bounds.width - chat.offsetWidth - 16
      const left = Math.max(8, Math.min(button.left - bounds.left, rightLimit))
      chat.style.left = Math.round(left) + 'px'
      chat.style.top = Math.round(button.bottom - bounds.top + 5) + 'px'
    }
    locate()
    window.addEventListener('resize', locate)
    return () => window.removeEventListener('resize', locate)
  }, [])

  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.chat,[data-agent]')) close()
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing && e.keyCode !== 229) {
        if (history) setHistory(false)
        else close()
      }
    }
    document.addEventListener('pointerdown', outside)
    window.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', outside)
      window.removeEventListener('keydown', esc)
    }
  }, [history])
  useLayoutEffect(() => {
    if (area.current) area.current.scrollTop = area.current.scrollHeight
  }, [history, t.id, t.messages, busy])
  useEffect(() => {
    if (!createdId) return
    const timer = window.setTimeout(() => setCreatedId(null), 1400)
    return () => window.clearTimeout(timer)
  }, [createdId])

  async function create() {
    await commands.invoke('chat.create')
    setCreatedId(activeThread().id)
    setHistory(false)
  }
  return (
    <section ref={pane} className="chat" role="dialog" aria-label="Agent 聊天">
      <div className="chat-heading">
        <h2>{history ? '会话管理' : t.title}</h2>
        <button
          aria-pressed={history}
          className="history-btn"
          onClick={() => {
            setCreatedId(null)
            setHistory(!history)
          }}
        >
          <History />
          {history ? '返回' : '会话'}
        </button>
        <button
          className="new-session"
          aria-label="新建会话"
          data-created={created}
          onClick={create}
        >
          <span>
            <Plus />
            新建
          </span>
          <span role="status">{created ? '已创建' : ''}</span>
        </button>
        <button aria-label="关闭聊天" onClick={close}>
          <X className="close-symbol" />
        </button>
      </div>
      <section ref={content} className="thread" key={view}>
        {history ? (
          <Sessions back={() => setHistory(false)} />
        ) : (
          <>
            <div className="messages" ref={area} role="log">
              {!t.messages.length && (
                <div className="empty-chat">
                  <MessageSquare />
                  <span>可以问我这道题，也可以让我安排复习。</span>
                </div>
              )}
              {t.messages.map((m, i) => (
                <div
                  key={i}
                  className={m.role === 'user' ? 'bubble' : m.failed ? 'answer error' : 'answer'}
                >
                  {m.text}
                  {m.actions?.map((a, j) => {
                    const plan = resolveProposal(study, a)
                    return (
                      <div className="proposal" key={j}>
                        {a.receipt ?? plan?.label ?? '操作不可用，请检查题目和插件状态。'}
                        {!a.receipt && (
                          <div>
                            <button onClick={() => decide(i, j, false)}>取消</button>
                            {plan &&
                              profile.base &&
                              t.endpoint === profile.base &&
                              profile.tools && (
                                <button className="approve" onClick={() => decide(i, j, true)}>
                                  确认执行
                                </button>
                              )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              ))}
              {busy && <div className="answer">正在等待模型回复…</div>}
            </div>
            {different ? (
              <div className="chat-note">
                服务地址已更改，旧会话已设为只读。<button onClick={create}>新建会话</button>
              </div>
            ) : (
              <>
                {!profile.base && (
                  <div className="chat-note">
                    {profileWarning || '尚未配置模型'}
                    <button onClick={() => commands.invoke('window.settings', 'agent')}>
                      打开设置 → Agent
                    </button>
                  </div>
                )}
                <div className="composer">
                  <textarea
                    autoFocus
                    rows={2}
                    placeholder="输入消息…"
                    maxLength={8000}
                    value={t.draft}
                    onChange={(e) => editThread(t.id, { draft: e.target.value })}
                    onKeyDown={(e) => {
                      if (
                        e.key === 'Enter' &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing &&
                        e.keyCode !== 229
                      ) {
                        e.preventDefault()
                        void commands.invoke('chat.send', { id: t.id, text: t.draft })
                      }
                    }}
                  />
                  <footer>
                    <label title="勾选后，发送消息时会把当前页面、记忆卡片启用状态、题号与主题、错题、收藏和待复习题号、答题统计一起发给模型。取消后仍会发送聊天文本和操作回执。">
                      <input
                        type="checkbox"
                        checked={share}
                        onChange={(e) => update({ share: e.target.checked })}
                      />
                      附带学习数据
                    </label>
                    <span title={profile.base}>{profile.model}</span>
                    {busy ? (
                      <button
                        className="send"
                        aria-label="停止"
                        onClick={() => commands.invoke('chat.stop', t.id)}
                      >
                        <Square />
                      </button>
                    ) : (
                      <button
                        className="send"
                        aria-label="发送"
                        disabled={!profile.base || !t.draft.trim()}
                        onClick={() =>
                          void commands.invoke('chat.send', { id: t.id, text: t.draft })
                        }
                      >
                        <ArrowUp />
                      </button>
                    )}
                  </footer>
                </div>
              </>
            )}
          </>
        )}
      </section>
    </section>
  )
}
