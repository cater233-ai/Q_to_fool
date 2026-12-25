import { create } from 'zustand'

// 不经过工作区自动保存的编辑在这里登记，关闭和刷新前统一检查。
export type EditStatus = 'dirty' | 'saving' | null
const useEdits = create<Record<string, EditStatus>>(() => ({}))

export function trackEdit(key: string, status: EditStatus) {
  useEdits.setState({ [key]: status })
}
const has = (status: EditStatus) => Object.values(useEdits.getState()).includes(status)
export const hasUnsavedEdits = () => has('dirty')
export const isSavingEdits = () => has('saving')

export function editsSettled() {
  return new Promise<void>((resolve) => {
    if (!isSavingEdits()) return resolve()
    const unsubscribe = useEdits.subscribe(() => {
      if (isSavingEdits()) return
      unsubscribe()
      resolve()
    })
  })
}
