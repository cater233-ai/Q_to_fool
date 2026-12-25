import { create } from 'zustand'
import { commands } from '../../services/commands.ts'
import { trackEdit } from '../../stores/edits.ts'
import { question } from '../study/questions.ts'

interface TagEdit {
  text: string
  saving: boolean
  error: string
  /** 只控制全局提示。失败的草稿保留到保存成功或主动放弃。 */
  unseen: boolean
}
// 保存可能比页面存在得更久，状态按题号放在组件之外。
export const useTagEdits = create<Record<number, TagEdit | undefined>>(() => ({}))

export const tagText = (id: number) => question(id)?.tags.join('，') ?? ''

function set(id: number, edit: TagEdit) {
  useTagEdits.setState({ [id]: edit })
  const dirty = edit.text !== tagText(id)
  trackEdit('tags:' + id, edit.saving ? 'saving' : dirty ? 'dirty' : null)
}

export function editTags(id: number, text = tagText(id)) {
  const edit = useTagEdits.getState()[id]
  set(id, { saving: false, error: '', unseen: false, ...edit, text })
}

export function discardTags(id: number) {
  const { [id]: edit, ...rest } = useTagEdits.getState()
  if (!edit) return
  useTagEdits.setState(rest, true)
  trackEdit('tags:' + id, null)
}

export function setTagErrorVisible(id: number, visible: boolean) {
  const edit = useTagEdits.getState()[id]
  if (!edit?.error || edit.unseen === !visible) return
  // 滚动或切页只改变提示位置，不产生新的编辑版本。
  useTagEdits.setState({ [id]: { ...edit, unseen: !visible } })
}

export function leaveTags(id: number) {
  const edit = useTagEdits.getState()[id]
  if (!edit || edit.saving) return
  if (edit.error) setTagErrorVisible(id, false)
  else discardTags(id)
}

export async function saveTags(id: number) {
  const edit = useTagEdits.getState()[id]
  if (!edit || edit.saving) return
  const { text } = edit
  set(id, { text, saving: true, error: '', unseen: false })
  try {
    await commands.invoke('question.tags', { id, tags: text.split(/[,，、]/) })
    discardTags(id)
  } catch (reason) {
    const error = reason instanceof Error ? reason.message : String(reason)
    set(id, { text, saving: false, error: error || '保存失败', unseen: true })
  }
}
