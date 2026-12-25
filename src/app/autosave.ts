import { normalizeStudy } from '../features/study/study.ts'
import { readLayout } from '../features/home/layout.ts'
import { readEnabledPlugins } from '../features/plugins/uiRegistry.ts'
import { state, update, useApp, type Local } from '../stores/workspace.ts'
import { recoverSession } from '../features/agent/history.ts'

interface Storage {
  readWorkspace(initial: string): Promise<{ data: string | null; revision: number }>
  writeWorkspace(data: string, revision: number): Promise<number | null>
}
function snapshot({
  study,
  sessions,
  active,
  groups,
  dark,
  compact,
  width,
  share,
  homeLayout,
  enabledUiPlugins,
}: Local): Local {
  return {
    study,
    sessions,
    active,
    groups,
    dark,
    compact,
    width,
    share,
    homeLayout,
    enabledUiPlugins,
  }
}
const fields = Object.keys(snapshot(state())) as (keyof Local)[]

export function createAutosave(storage: Storage) {
  let revision = 0
  let saved = ''
  let blocked = true
  let timer: ReturnType<typeof setTimeout> | undefined
  let inFlight: Promise<boolean> | undefined
  let retryDelay = 0
  let unsubscribe: (() => void) | undefined

  function schedule() {
    if (blocked || (retryDelay && timer !== undefined)) return
    clearTimeout(timer)
    timer = setTimeout(flush, retryDelay || 220)
  }
  async function saveLatest(): Promise<boolean> {
    // 写入期间也可能有新消息或输入，退出前必须一直保存到最新快照。
    for (;;) {
      const current = state()
      const data = JSON.stringify(snapshot(current))
      if (data !== saved) {
        let next
        try {
          next = await storage.writeWorkspace(data, revision)
        } catch {
          retryDelay = Math.min(30000, retryDelay ? retryDelay * 2 : 1000)
          update({ saveWarning: '保存失败，将自动重试。请检查数据库连接、登录状态或磁盘权限。' })
          clearTimeout(timer)
          timer = undefined
          schedule()
          return false
        }
        if (next === null) {
          blocked = true
          update({
            saveBlocked: true,
            saveWarning:
              '数据已被其他窗口或设备更新。为避免覆盖，已停用自动保存。请先复制需要保留的内容。',
          })
          return false
        }
        revision = next
        saved = data
        if (fields.some((key) => current[key] !== state()[key])) continue
      }
      clearTimeout(timer)
      timer = undefined
      retryDelay = 0
      if (state().saveWarning) update({ saveWarning: '' })
      return true
    }
  }
  function flush(): Promise<boolean> {
    if (blocked) return Promise.resolve(false)
    if (inFlight) return inFlight
    clearTimeout(timer)
    timer = undefined
    inFlight = saveLatest().finally(() => {
      inFlight = undefined
    })
    return inFlight
  }
  async function load() {
    try {
      const row = await storage.readWorkspace(JSON.stringify(snapshot(state())))
      revision = row.revision
      if (row.data !== null) {
        const local = snapshot(JSON.parse(row.data))
        if (
          !local.sessions?.some((t) => t.id === local.active) ||
          !local.groups?.length ||
          !local.study?.queue.length
        )
          throw Error('工作区格式错误')
        const sessions = local.sessions.map(recoverSession)
        update({
          ...local,
          enabledUiPlugins: readEnabledPlugins(local.enabledUiPlugins),
          homeLayout: readLayout(local.homeLayout),
          study: normalizeStudy(local.study),
          sessions,
        })
      }
      saved = JSON.stringify(snapshot(state()))
      blocked = false
      unsubscribe = useApp.subscribe((current, previous) => {
        if (fields.some((key) => current[key] !== previous[key])) schedule()
      })
    } catch {
      update({ saveBlocked: true, saveWarning: '无法读取本地记录，已停用自动保存以保护原数据。' })
    }
  }
  return {
    load,
    flush,
    dispose() {
      unsubscribe?.()
      clearTimeout(timer)
    },
  }
}
