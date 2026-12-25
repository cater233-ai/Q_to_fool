import { useEffect, useLayoutEffect, useRef, type FormEvent } from 'react'
import type { Question } from '../../contracts/catalog'
import {
  discardTags,
  editTags,
  leaveTags,
  saveTags,
  setTagErrorVisible,
  useTagEdits,
} from './tagEdits'

export function TagEditor({ question: { id } }: { question: Question }) {
  const alert = useRef<HTMLSpanElement>(null)
  const edit = useTagEdits((s) => s[id])
  useEffect(() => () => leaveTags(id), [id])
  useLayoutEffect(() => {
    const message = alert.current
    if (!message) return
    // 检查错误文字本身，表单仍在 DOM 中时也可能被折叠或滚出题库。
    const { left, top, width, height } = message.getBoundingClientRect()
    // 首帧就选好提示位置，避免可见的错误在右下角闪一下。
    setTagErrorVisible(
      id,
      document.elementFromPoint(left + width / 2, top + height / 2) === message,
    )
    const observer = new IntersectionObserver(
      (entries) => {
        if (alert.current === message)
          setTagErrorVisible(id, entries.at(-1)!.intersectionRatio >= 0.5)
      },
      { threshold: 0.5 },
    )
    observer.observe(message)
    return () => observer.disconnect()
  }, [id, edit?.error])
  if (!edit)
    return (
      <div className="tag-editor">
        <button onClick={() => editTags(id)}>编辑标签</button>
      </div>
    )
  const { text, saving, error } = edit
  function save(e: FormEvent) {
    e.preventDefault()
    void saveTags(id)
  }
  return (
    <form className="tag-editor" onSubmit={save}>
      <input
        autoFocus
        name="tags"
        aria-label="题目标签"
        disabled={saving}
        value={text}
        onChange={(e) => editTags(id, e.target.value)}
        placeholder="用逗号分隔标签"
      />
      <button type="submit" disabled={saving}>
        保存
      </button>
      <button type="button" disabled={saving} onClick={() => discardTags(id)}>
        取消
      </button>
      <small>用逗号分隔标签，修改会同步到引用这道题的所有题库。</small>
      {error && (
        <span ref={alert} role="alert">
          {error}
        </span>
      )}
    </form>
  )
}

export function TagFailures() {
  const edits = useTagEdits()
  return Object.entries(edits).map(
    ([id, edit]) =>
      edit?.unseen && (
        <div key={id}>
          题目 #{id} 的标签没有保存，可回到该题继续编辑。原因：{edit.error}
          <button onClick={() => discardTags(Number(id))}>放弃修改</button>
        </div>
      ),
  )
}
