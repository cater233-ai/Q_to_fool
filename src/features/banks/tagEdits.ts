import { create } from 'zustand'
import { commands } from '../../services/commands.ts'
import { trackEdit } from '../../stores/edits.ts'
import { question } from '../study/questions.ts'

interface TagEdit {
  text: string
  saving: boolean
  error: string
  /** 失败时编辑框不在眼前，需要全局提示。草稿保留到重新保存或放弃。 */
  unseen: boolean
}
// 保存可能比页面存在得更久，状态按题号放在组件之外。
export const useTagEdits = create<Record<number, TagEdit | undefined>>(() => ({}))

export const tagText = (id: number) => question(id)?.tags.join('，') ?? ''

function set(id: number, edit: TagEdit | undefined) {
  useTagEdits.setState({ [id]: edit })
  const dirty = edit && edit.text !== tagText(id)
  trackEdit('tags:' + id, edit?.saving ? 'saving' : dirty ? 'dirty' : null)
}

export function editTags(id: number, text = tagText(id)) {
  const edit = useTagEdits.getState()[id]
  set(id, { saving: false, error: '', unseen: false, ...edit, text })
}

export const discardTags = (id: number) => set(id, undefined)

export function leaveTags(id: number) {
  const edit = useTagEdits.getState()[id]
  if (edit && !edit.saving && !edit.unseen) discardTags(id)
}

export async function saveTags(id: number, visible: () => boolean) {
  const edit = useTagEdits.getState()[id]
  if (!edit || edit.saving) return
  const { text } = edit
  set(id, { text, saving: true, error: '', unseen: false })
  try {
    await commands.invoke('question.tags', { id, tags: text.split(/[,，、]/) })
    discardTags(id)
  } catch (reason) {
    const error = reason instanceof Error ? reason.message : String(reason)
    set(id, { text, saving: false, error, unseen: !visible() })
  }
}
