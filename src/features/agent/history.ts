import type { ChatMessage, ChatSession } from '../../contracts/desktop.ts'

// 首次请求失败或退出中断时允许修正地址。已有成功回复的会话始终绑定原服务。
export function recoverSession(session: ChatSession): ChatSession {
  const last = session.messages.at(-1)
  const interrupted = last?.role === 'user'
  const bound = session.messages.some((m) => m.role === 'assistant' && !m.failed)
  if (!interrupted && (!session.endpoint || bound)) return session
  return {
    ...session,
    endpoint: bound ? session.endpoint : undefined,
    draft: session.draft || (interrupted ? last.text : ''),
    messages: interrupted
      ? [
          ...session.messages,
          { role: 'assistant', failed: true, text: '上次请求已中断，请重新发送。' },
        ]
      : session.messages,
  }
}

function truncate(text: string) {
  const limit = 10000
  if (text.length <= limit) return text
  const last = text.charCodeAt(limit - 1)
  return text.slice(0, last >= 0xd800 && last <= 0xdbff ? limit - 1 : limit)
}

export function buildHistory(messages: readonly ChatMessage[], share: boolean) {
  const history = messages
    .filter(
      (m, i) =>
        !m.failed &&
        (m.role !== 'user' ||
          i === messages.length - 1 ||
          (messages[i + 1]?.role === 'assistant' && !messages[i + 1]?.failed)),
    )
    .slice(-24)
    .map((m, index, list) => {
      const receipts = m.actions
        ?.map((a) => a.receipt)
        .filter(Boolean)
        .join('、')
      const oldContext =
        share && index !== list.length - 1 && m.context && m.context !== '{}'
          ? '上轮数据 ' + m.context + '\n'
          : ''
      return {
        role: m.role,
        content: oldContext + truncate(m.text) + (receipts ? '\n操作结果：' + receipts : ''),
      }
    })
  if (history[0]?.role === 'assistant') history.shift()
  return history
}
