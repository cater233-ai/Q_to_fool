import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUp, History, Plus, X, Square, MessageSquare } from 'lucide-react'
import { activeThread, editThread } from './chat'
import { Sessions } from './Sessions'
import { commands } from '../../services/commands'
import { decide, resolveProposal } from './actions'
import { update, useApp } from '../../stores/workspace'
import { contextFor } from '../study/study'

export function AgentChat() {
  const { study, profile, pending, share } = useApp()
  const t = activeThread(),
    busy = !!pending[t.id],
    different = t.endpoint && t.endpoint !== profile.base
  const [history, setHistory] = useState(false)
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
      if (e.key === 'Escape' && !e.isComposing) {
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
  const context = contextFor(study, share)
  function create() {
    void commands.invoke('chat.create')
    setHistory(false)
  }
  return (
    <section ref={pane} className="chat" role="dialog" aria-label="Agent 聊天">
      <div className="chat-heading">
        <h2>{history ? '会话管理' : t.title}</h2>
        <button aria-pressed={history} className="history-btn" onClick={() => setHistory(!history)}>
          <History />
          {history ? '返回' : '会话'}
        </button>
        <button onClick={create}>
          <Plus />
          新建
        </button>
        <button aria-label="关闭聊天" onClick={close}>
          <X />
        </button>
      </div>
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
                          {plan && !different && profile.tools && (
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
                  尚未配置模型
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
                  <label title="附带当前页面、当前题、作答状态、题号与主题、错题和收藏编号及学习统计">
                    <input
                      type="checkbox"
                      checked={share}
                      onChange={(e) => update({ share: e.target.checked })}
                    />
                    附带学习数据{context.question ? ' · ' + context.question.id : ''}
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
                      onClick={() => void commands.invoke('chat.send', { id: t.id, text: t.draft })}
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
  )
}
