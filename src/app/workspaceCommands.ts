import { useBanks } from '../features/banks/catalog.ts'
import type { DesktopCommands } from '../contracts/desktop.ts'
import { setMemoryCards } from '../features/plugins/memoryCards.ts'
import { setUiPlugin } from '../features/plugins/uiRegistry.ts'
import { cardsId, pages, resolveAction, type Page } from '../features/study/study.ts'
import { defaultGroups, openSettings, state, study, update } from '../stores/workspace.ts'

function checkedName(name: string, id?: string) {
  const value = name.trim()
  if (!value || value.length > 18 || state().groups.some((g) => g.id !== id && g.name === value))
    throw Error('分类名为空、过长或重复')
  return value
}

export function registerWorkspaceCommands(commands: DesktopCommands) {
  for (const panel of ['view', 'plugins', 'help'] as const)
    commands.register(`window.${panel}`, () => update({ panel, chat: false }))
  commands.register('window.settings', (tab) => openSettings(tab || state().tab))
  commands.register('window.agent', () => update({ chat: !state().chat, panel: null }))
  commands.register('window.dismiss', () => update({ chat: false, panel: null }))
  commands.register('view.theme', (theme) => update({ dark: theme === 'dark' }))

  for (const page of Object.keys(pages) as Page[]) {
    commands.register(`nav.${page}`, () => {
      if (page === cardsId && !state().study.cards) throw Error('记忆卡片未启用')
      if (page === 'bank') useBanks.setState({ selected: null })
      study({ page })
    })
  }
  commands.register('study.action', (action) => {
    const plan = resolveAction(state().study, action)
    if (!plan) throw Error('学习操作已不可用')
    if (plan.patch.page === 'bank') useBanks.setState({ selected: null })
    study(plan.patch)
  })
  commands.register('plugin.enable', ({ pluginId, enabled }) => {
    if (pluginId === 'memory') setMemoryCards(enabled)
    else setUiPlugin(pluginId, enabled)
  })

  commands.register('sidebar.compact', (compact) => update({ compact }))
  commands.register('sidebar.width', (width) => {
    if (!Number.isFinite(width)) throw Error('左栏宽度无效')
    update({ width: Math.max(152, Math.min(360, width)) })
  })
  commands.register('sidebar.reset', () => {
    const groups = defaultGroups()
    if (state().study.cards) groups.push({ id: 'extras', name: '扩展', items: [cardsId] })
    update({ groups, width: 210 })
  })
  commands.register('sidebar.group.add', (name) => {
    const group = { id: crypto.randomUUID(), name: checkedName(name), items: [] }
    update({ groups: [...state().groups, group] })
  })
  commands.register('sidebar.group.rename', ({ id, name }) => {
    const value = checkedName(name, id)
    if (!state().groups.some((g) => g.id === id)) throw Error('分类不存在')
    update({ groups: state().groups.map((g) => (g.id === id ? { ...g, name: value } : g)) })
  })
  commands.register('sidebar.group.remove', (id) => {
    const { groups } = state()
    const group = groups.find((g) => g.id === id)
    if (!group || groups.length === 1) throw Error('无法移除此分类')
    const next = groups.filter((g) => g.id !== id)
    next[0] = { ...next[0], items: [...next[0].items, ...group.items] }
    update({ groups: next })
  })
  commands.register('sidebar.group.move', ({ id, index }) => {
    const groups = [...state().groups]
    const from = groups.findIndex((g) => g.id === id)
    if (from < 0 || !Number.isInteger(index) || index < 0 || index >= groups.length)
      throw Error('分类位置无效')
    groups.splice(index, 0, ...groups.splice(from, 1))
    update({ groups })
  })
  commands.register('sidebar.move', ({ id, groupId, after }) => {
    if (after === id) return
    const groups = state().groups.map((g) => ({ ...g, items: [...g.items] }))
    const source = groups.find((g) => g.items.some((item) => item === id))
    const target = groups.find((g) => g.id === groupId)
    if (!source || !target) throw Error('按钮或分类不存在')
    const [item] = source.items.splice(
      source.items.findIndex((item) => item === id),
      1,
    )
    const index = after === undefined ? 0 : target.items.findIndex((item) => item === after) + 1
    if (after !== undefined && index === 0) throw Error('目标按钮不存在')
    target.items.splice(index, 0, item)
    update({ groups })
  })
}
