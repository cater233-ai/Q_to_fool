import { createStore } from 'zustand/vanilla'

// 不经过工作区自动保存的编辑在这里登记，关闭和刷新前统一检查。
export type EditStatus = 'dirty' | 'saving' | null
// 每次输入都产生新版本，即使同一份草稿一直处于 dirty 状态。
const edits = createStore<Record<string, number | 'saving'>>(() => ({}))
let revision = 0

export function trackEdit(key: string, status: EditStatus) {
  if (status === null) {
    const { [key]: removed, ...rest } = edits.getState()
    if (removed !== undefined) edits.setState(rest, true)
    return
  }
  edits.setState({ [key]: status === 'dirty' ? ++revision : 'saving' })
}

export function latestDirtyRevision() {
  let latest = 0
  for (const entry of Object.values(edits.getState())) {
    if (typeof entry === 'number') latest = Math.max(latest, entry)
  }
  return latest
}
export const isSavingEdits = () => Object.values(edits.getState()).includes('saving')

export function editsSettled() {
  return new Promise<void>((resolve) => {
    if (!isSavingEdits()) return resolve()
    const unsubscribe = edits.subscribe(() => {
      if (isSavingEdits()) return
      unsubscribe()
      resolve()
    })
  })
}
