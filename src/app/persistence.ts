import { desktop, readWorkspace, writeWorkspace, getProfile } from '../services/desktop'
import { state, update, useApp, type Local } from '../stores/workspace'

let saving: Promise<void> = Promise.resolve()
let timer: number | undefined
let last = ''
let loaded = false
export function flush() {
  window.clearTimeout(timer)
  if (!loaded || !desktop) return saving
  const { study, sessions, active, groups, dark, compact, width, share } = state()
  const data = JSON.stringify({ study, sessions, active, groups, dark, compact, width, share })
  if (data === last) return saving
  last = data
  saving = saving
    .then(() => writeWorkspace(data))
    .catch(() => {
      last = ''
      update({ warning: '无法保存本地数据，请检查磁盘空间。' })
    })
  return saving
}
export async function initialize() {
  if (!desktop) return
  try {
    const json = await readWorkspace()
    if (json) {
      const { study, sessions, active, groups, dark, compact, width, share } = JSON.parse(
        json,
      ) as Local
      if (!sessions?.some((t) => t.id === active) || !groups?.length || !study?.queue.length)
        throw Error('数据异常')
      update({ study, sessions, active, groups, dark, compact, width, share })
    }
    loaded = true
    useApp.subscribe(() => {
      window.clearTimeout(timer)
      timer = window.setTimeout(flush, 220)
    })
  } catch {
    update({ warning: '无法读取本地记录，已停用自动保存以保护原数据。' })
  }
  try {
    const saved = await getProfile()
    if (saved) update({ profile: saved[0], hasKey: saved[1] })
  } catch {
    update({ warning: '无法读取服务配置，请在设置中重新检查。' })
  }
}
