import { create } from 'zustand'
import { editsSettled, isSavingEdits, latestDirtyRevision } from '../stores/edits.ts'
import { state } from '../stores/workspace.ts'

type Reason = 'pending' | 'editing' | 'unsaved'
type Choice = 'cancel' | 'retry' | 'continue'
type Destination = 'close' | 'refresh'
export const useLeave = create<{
  prompt: null | {
    destination: Destination
    reason: Reason
    choose: (choice: Choice) => void
  }
}>(() => ({ prompt: null }))

function confirmLeave(destination: Destination, reason: Reason) {
  return new Promise<Choice>((resolve) => {
    useLeave.setState({
      prompt: {
        destination,
        reason,
        choose(choice) {
          useLeave.setState({ prompt: null })
          resolve(choice)
        },
      },
    })
  })
}

let leaving = false
export async function requestLeave(
  destination: Destination,
  flush: () => Promise<boolean>,
  finish: () => void | Promise<void>,
) {
  if (leaving) return
  leaving = true
  try {
    if (
      Object.keys(state().pending).length &&
      (await confirmLeave(destination, 'pending')) !== 'continue'
    )
      return
    let discardedThrough = 0
    let dropWorkspace = false
    // 等待期间仍可继续编辑或再次保存，离开前要重新检查。
    for (;;) {
      if (isSavingEdits()) {
        await editsSettled()
        continue
      }
      const revision = latestDirtyRevision()
      if (revision > discardedThrough) {
        if ((await confirmLeave(destination, 'editing')) !== 'continue') return
        // 用户只能确认放弃弹窗出现前已有的修改。
        discardedThrough = revision
        continue
      }
      if (!dropWorkspace && !(await flush())) {
        const choice = await confirmLeave(destination, 'unsaved')
        if (choice === 'cancel') return
        dropWorkspace = choice === 'continue'
        continue
      }
      if (!isSavingEdits() && latestDirtyRevision() <= discardedThrough) break
    }
    await finish()
  } finally {
    leaving = false
  }
}
