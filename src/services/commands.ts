import type { ActionInputs, DesktopCommands } from '../contracts/desktop.ts'

type Handlers = {
  [K in keyof ActionInputs]?: (input: ActionInputs[K]) => void | Promise<void>
}

export function createCommands(): DesktopCommands {
  const handlers: Handlers = Object.create(null)
  return {
    has: (id) => Object.hasOwn(handlers, id),
    register(id, handler) {
      if (Object.hasOwn(handlers, id)) throw Error('操作已注册 ' + id)
      // 插件重启可能复用同一个函数，旧的注销回调只能移除原来那次注册。
      let registered = true
      handlers[id] = handler as Handlers[typeof id]
      return () => {
        if (!registered) return
        registered = false
        delete handlers[id]
      }
    },
    async invoke(id, ...args) {
      const handler = handlers[id]
      if (!handler) throw Error('操作尚未接入 ' + id)
      return handler(args[0] as ActionInputs[typeof id])
    },
  }
}

export const commands = createCommands()
