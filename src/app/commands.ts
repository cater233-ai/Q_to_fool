import { cancel, createThread, deleteThread, editThread, sendMessage } from '../features/agent/chat'
import { commands } from '../services/commands'
import { desktop } from '../services/desktop'
import { state, update } from '../stores/workspace'
import { flush } from './persistence'
import { registerWorkspaceCommands } from './workspaceCommands'

function requireSession(id: string) {
  if (!state().sessions.some((t) => t.id === id)) throw Error('会话不存在')
}

export function registerAppCommands() {
  registerWorkspaceCommands(commands)
  commands.register('view.refresh', async () => {
    if (Object.keys(state().pending).length) return
    await flush()
    if (!state().warning) location.reload()
  })
  if (desktop) {
    const win = desktop
    commands.register('window.minimize', () => win.minimize())
    commands.register('window.toggleMaximize', () => win.toggleMaximize())
    commands.register('window.close', () => win.close())
  }
  commands.register('chat.create', createThread)
  commands.register('chat.select', (id) => {
    requireSession(id)
    update({ active: id })
  })
  commands.register('chat.rename', ({ id, title }) => {
    requireSession(id)
    if (!title.trim() || title.trim().length > 40) throw Error('会话名称无效')
    editThread(id, { title: title.trim(), renamed: true })
  })
  commands.register('chat.delete', (id) => {
    requireSession(id)
    deleteThread(id)
  })
  commands.register('chat.stop', cancel)
  commands.register('chat.send', ({ id, text }) => {
    if (id !== state().active || text.length > 8000) throw Error('会话已切换或消息过长')
    return sendMessage(text)
  })
}
