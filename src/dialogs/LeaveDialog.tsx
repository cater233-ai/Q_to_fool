import { useLayoutEffect, useRef } from 'react'
import { useLeave } from '../app/leave'
import { useApp } from '../stores/workspace'

export function LeaveDialog() {
  const prompt = useLeave((s) => s.prompt)
  const warning = useApp((s) => s.saveWarning)
  const blocked = useApp((s) => s.saveBlocked)
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [prompt])
  if (!prompt) return null
  const action = prompt.destination === 'refresh' ? '刷新' : '关闭'
  const pending = prompt.reason === 'pending'
  const message = {
    pending: action + '会中断回复。重新打开会话后可以再次发送。',
    editing: '题库或标签的修改还没有保存，' + action + '后会丢失。可以取消后回到编辑处保存。',
    unsaved: warning || '保存已恢复，请重试。',
  }[prompt.reason]
  return (
    <dialog
      ref={ref}
      className="leave"
      aria-labelledby="leave-title"
      onCancel={(e) => {
        e.preventDefault()
        prompt.choose('cancel')
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <h2 id="leave-title">{pending ? 'Agent 正在回复' : '本地修改尚未保存'}</h2>
      <p>{message}</p>
      <footer>
        <button autoFocus onClick={() => prompt.choose('cancel')}>
          取消
        </button>
        {prompt.reason === 'unsaved' && !blocked && (
          <button onClick={() => prompt.choose('retry')}>重试保存</button>
        )}
        <button onClick={() => prompt.choose('continue')}>
          {pending ? '仍然' : '放弃未保存的修改并'}
          {action}
        </button>
      </footer>
    </dialog>
  )
}
