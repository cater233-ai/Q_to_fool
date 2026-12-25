import type { Proposal, SettingsPage } from '../../contracts/desktop.ts'
import { commands } from '../../services/commands.ts'
import { state, update } from '../../stores/workspace.ts'
import { resolveAction, type Study } from '../study/study.ts'
import { panels, settings } from '../../dialogs/labels.ts'

// 只生成预览。即使内部命令已注册，也不能用模型返回的字符串直接调用它。
export function resolveProposal(study: Study, action: Proposal) {
  const { operation, target } = action
  if (action.receipt || typeof target !== 'string' || !target || target.length > 100) return null
  switch (operation) {
    // 内容页目前仅展示标题，保留内部学习接口，暂不向模型承诺已显示结果。
    case 'search':
    case 'practice':
    case 'flashcards':
      return null
    case 'panel': {
      if (!Object.hasOwn(panels, target)) return null
      const panel = target as keyof typeof panels
      return { label: '打开' + panels[panel], run: () => commands.invoke(`window.${panel}`) }
    }
    case 'settings': {
      if (!Object.hasOwn(settings, target)) return null
      const tab = target as SettingsPage
      return {
        label: '打开设置 · ' + settings[tab],
        run: () => commands.invoke('window.settings', tab),
      }
    }
    case 'theme':
      if (target !== 'dark' && target !== 'light') return null
      return {
        label: target === 'dark' ? '切换深色主题' : '切换浅色主题',
        run: () => commands.invoke('view.theme', target),
      }
    case 'sidebar':
      if (target === 'expand' || target === 'collapse')
        return {
          label: target === 'expand' ? '展开左栏' : '收起左栏',
          run: () => commands.invoke('sidebar.compact', target === 'collapse'),
        }
      if (!/^\d{3}$/.test(target) || +target < 152 || +target > 360) return null
      return {
        label: '将左栏宽度设为 ' + target + ' px',
        run: () => commands.invoke('sidebar.width', Number(target)),
      }
    case 'memory':
      if (target !== 'enable' && target !== 'disable') return null
      return {
        label: (target === 'enable' ? '启用' : '停用') + '内置记忆卡片插件',
        run: () =>
          commands.invoke('plugin.enable', { pluginId: 'memory', enabled: target === 'enable' }),
      }
    default: {
      const plan = resolveAction(study, action)
      return (
        plan && {
          label:
            operation === 'favorite' || operation === 'review'
              ? plan.label + '（仅保存记录）'
              : plan.label,
          run: () => commands.invoke('study.action', { operation, target }),
        }
      )
    }
  }
}

const executing = new WeakSet<Proposal>()

export async function decide(messageIndex: number, actionIndex: number, accept: boolean) {
  const { sessions, active, profile, study } = state()
  const thread = sessions.find((t) => t.id === active)
  const message = thread?.messages[messageIndex]
  const action = message?.actions?.[actionIndex]
  if (
    !thread ||
    message?.role !== 'assistant' ||
    !action ||
    action.receipt ||
    executing.has(action)
  )
    return
  let receipt = '已取消'
  if (accept) {
    const plan = resolveProposal(study, action)
    if (!plan || !profile.tools || !profile.base || thread.endpoint !== profile.base) return
    executing.add(action)
    try {
      await plan.run()
      receipt = '已执行：' + plan.label
    } catch {
      receipt = '执行失败：' + plan.label
    } finally {
      executing.delete(action)
    }
  }
  // 执行期间可能已切换会话或收到新消息，只更新原操作的回执。
  update((s) => ({
    sessions: s.sessions.map((t) =>
      t.id !== thread.id
        ? t
        : {
            ...t,
            messages: t.messages.map((m, i) =>
              i !== messageIndex
                ? m
                : {
                    ...m,
                    actions: m.actions?.map((a) => (a === action ? { ...a, receipt } : a)),
                  },
            ),
          },
    ),
  }))
}
