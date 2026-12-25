import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { commands, createCommands } from '../src/services/commands.ts'
import { registerWorkspaceCommands } from '../src/app/workspaceCommands.ts'
import { decide, resolveProposal } from '../src/features/agent/actions.ts'
import { cardsId } from '../src/features/study/study.ts'
import { state, update, useApp } from '../src/stores/workspace.ts'
import { registerUiPlugin, useUiPlugins } from '../src/features/plugins/uiRegistry.ts'

registerWorkspaceCommands(commands)
const base = 'https://example.invalid/v1'
beforeEach(() => update(useApp.getInitialState(), true))
function propose(...actions) {
  const session = state().sessions[0]
  update({
    chat: true,
    profile: { ...state().profile, base },
    sessions: [
      {
        ...session,
        endpoint: base,
        messages: [{ role: 'assistant', text: '', actions }],
      },
    ],
  })
}
function receipt(index = 0) {
  return state().sessions[0].messages[0].actions[index].receipt
}

test('操作可注销，重复注册和未接入操作不会覆盖已有处理器', async () => {
  const api = createCommands()
  const id = 'nav.plugin:example:page'
  const handler = () => {}
  const remove = api.register(id, handler)
  assert.throws(() => api.register(id, handler))
  remove()
  api.register(id, handler)
  remove()
  assert.ok(api.has(id))
  assert.equal(commands.has('data.restore'), false)
  await assert.rejects(commands.invoke('data.restore'))
  await assert.rejects(commands.invoke('constructor'))
})
test('界面插件可启停、注销，不改用户首页布局，也不允许占用已有 ID', async () => {
  const original = state().homeLayout
  const plugin = { id: 'sample', name: '测试', description: '', regions: { page: () => null } }
  const unregister = registerUiPlugin(plugin)
  assert.throws(() => registerUiPlugin(plugin))
  assert.throws(() => registerUiPlugin({ ...plugin, id: 'memory' }))
  const enable = (enabled) => commands.invoke('plugin.enable', { pluginId: 'sample', enabled })
  await enable(true)
  await enable(true)
  assert.deepEqual(state().enabledUiPlugins, ['sample'])
  await enable(false)
  assert.deepEqual(state().enabledUiPlugins, [])
  assert.equal(state().homeLayout, original)
  unregister()
  assert.equal(useUiPlugins.getState().length, 0)
  await assert.rejects(enable(true))
})
test('左栏操作支持同组排序、跨组移动、移除分类并恢复默认布局', async () => {
  await commands.invoke('sidebar.move', { id: 'home', groupId: 'main', after: 'bank' })
  assert.deepEqual(state().groups[0].items, ['bank', 'home', 'practice'])
  await commands.invoke('sidebar.group.add', '自定义')
  const id = state().groups.at(-1).id
  await commands.invoke('sidebar.move', { id: 'bank', groupId: id })
  await commands.invoke('sidebar.group.move', { id, index: 1 })
  await commands.invoke('sidebar.group.rename', { id, name: '题目' })
  assert.deepEqual(state().groups[1], { id, name: '题目', items: ['bank'] })
  await assert.rejects(commands.invoke('sidebar.group.add', '题目'))
  await assert.rejects(commands.invoke('sidebar.move', { id: 'bank', groupId: 'invalid' }))
  assert.deepEqual(state().groups[1].items, ['bank'])
  await commands.invoke('sidebar.group.remove', id)
  assert.ok(state().groups[0].items.includes('bank'))
  await commands.invoke('sidebar.reset')
  assert.deepEqual(state().groups, useApp.getInitialState().groups)
})
test('模型只能提议开放的操作，拒绝未声明命令和无效参数', () => {
  for (const [operation, target] of [
    ['window.close', '1'],
    ['chat.delete', 'any'],
    ['agent.configure', 'url'],
    ['settings', 'constructor'],
    ['panel', '__proto__'],
    ['panel', 'close'],
    ['sidebar', '151'],
    ['sidebar', '361'],
    ['sidebar', '2e2'],
    ['theme', 'toggle'],
    ['memory', 'install'],
    ['data.restore', 'file'],
    ['review', 'Q0'],
  ])
    assert.equal(resolveProposal(state().study, { operation, target }), null)
})
test('预览和取消没有副作用，确认时检查工具开关与原服务地址', async () => {
  const action = { operation: 'theme', target: 'dark' }
  propose(action)
  assert.ok(resolveProposal(state().study, action))
  assert.equal(state().dark, false)
  const { profile } = state()
  update({ profile: { ...profile, tools: false } })
  await decide(0, 0, true)
  update({ profile: { ...profile, base: base + '/other' } })
  await decide(0, 0, true)
  assert.equal(receipt(), undefined)
  update({ profile })
  await decide(0, 0, false)
  await decide(0, 0, true)
  assert.equal(receipt(), '已取消')
  assert.equal(state().dark, false)
})
test('界面和 Agent 共享命令，重复确认只执行一次，回执归属原会话', async () => {
  propose(
    { operation: 'sidebar', target: '270' },
    { operation: 'settings', target: 'database' },
    { operation: 'theme', target: 'dark' },
  )
  let changes = 0
  const unsubscribe = useApp.subscribe((s) => {
    if (s.width === 270) changes++
  })
  await Promise.all([decide(0, 0, true), decide(0, 0, true)])
  unsubscribe()
  assert.equal(changes, 2) // 一次宽度更新和一次回执
  assert.equal(state().width, 270)
  await decide(0, 1, true)
  assert.equal(state().panel, 'settings')
  assert.equal(state().tab, 'database')
  assert.equal(state().chat, false)
  const result = decide(0, 2, true)
  update({ active: 'other', sessions: [...state().sessions, { id: 'other', messages: [] }] })
  await result
  assert.ok(state().dark)
  assert.match(receipt(2), /^已执行/)
  assert.deepEqual(state().sessions[1].messages, [])
})
test('确认插件操作时重新检查状态，重复启用不会重复添加按钮', async () => {
  propose(
    { operation: 'memory', target: 'enable' },
    { operation: 'flashcards', target: 'Q1' },
    { operation: 'review', target: 'Q1' },
  )
  await decide(0, 0, true)
  await commands.invoke('plugin.enable', { pluginId: 'memory', enabled: true })
  assert.equal(
    state()
      .groups.flatMap((g) => g.items)
      .filter((id) => id === cardsId).length,
    1,
  )
  await commands.invoke('plugin.enable', { pluginId: 'memory', enabled: false })
  await decide(0, 1, true)
  assert.equal(receipt(1), undefined)
  await decide(0, 2, true)
  assert.deepEqual(state().study.review, [1])
})
