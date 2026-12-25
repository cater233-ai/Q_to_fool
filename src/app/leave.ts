import { create } from 'zustand'
import { state } from '../stores/workspace.ts'

type Reason = 'pending' | 'unsaved'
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
    while (!(await flush())) {
      const choice = await confirmLeave(destination, 'unsaved')
      if (choice === 'cancel') return
      if (choice === 'continue') break
    }
    await finish()
  } finally {
    leaving = false
  }
}
