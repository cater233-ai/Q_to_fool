import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as settled } from 'node:timers/promises'
import { createAutosave } from '../src/app/autosave.ts'
import { requestLeave, useLeave } from '../src/app/leave.ts'
import { state, update, useApp } from '../src/stores/workspace.ts'

beforeEach(() => update(useApp.getInitialState(), true))
async function setup(
  t,
  writeWorkspace,
  readWorkspace = async () => ({ data: JSON.stringify(state()), revision: 7 }),
) {
  const save = createAutosave({ writeWorkspace, readWorkspace })
  t.after(() => save.dispose())
  await save.load()
  return save
}
test('加载后无修改时关闭、切换浮窗、配置警告都不会写回旧数据', async (t) => {
  let calls = 0
  const save = await setup(t, async () => ++calls)
  update({ panel: 'settings', profileWarning: '读取失败' })
  assert.ok(await save.flush())
  assert.equal(calls, 0)
})
test('旧工作区使用默认首页布局，保存后重新载入自定义布局', async (t) => {
  let data = JSON.stringify({ ...state(), homeLayout: undefined, enabledUiPlugins: undefined })
  const read = async () => ({ data, revision: 1 })
  const save = await setup(
    t,
    async (next) => {
      data = next
      return 2
    },
    read,
  )
  const original = useApp.getInitialState().homeLayout
  assert.deepEqual(state().homeLayout, original)
  const edited = { ...original, align: 'left', hidden: ['database'] }
  assert.deepEqual(state().enabledUiPlugins, [])
  update({ homeLayout: edited, enabledUiPlugins: ['compact-home'] })
  assert.ok(await save.flush())
  save.dispose()
  update({ homeLayout: original, enabledUiPlugins: [] })
  await setup(t, async () => 3, read)
  assert.deepEqual(state().homeLayout, edited)
  assert.deepEqual(state().enabledUiPlugins, ['compact-home'])
})
test('保存中出现新修改会串行写入，沿用成功返回的版本号', async (t) => {
  const writes = []
  const save = await setup(t, async (data, revision) => {
    writes.push([JSON.parse(data).width, revision])
    await settled()
    return revision + 1
  })
  update({ width: 246 })
  const first = save.flush()
  update({ width: 248 })
  assert.equal(save.flush(), first)
  assert.ok(await first)
  assert.deepEqual(writes, [
    [246, 7],
    [248, 8],
  ])
})
test('过期快照停止重试，不能绕过冲突覆盖后续版本', async (t) => {
  let attempts = 0
  const save = await setup(t, async () => {
    attempts++
    return null
  })
  update({ width: 241 })
  assert.equal(await save.flush(), false)
  update({ width: 250 })
  assert.equal(await save.flush(), false)
  assert.equal(attempts, 1)
  assert.match(state().saveWarning, /其他窗口/)
})
test('连续读取失败时保留自动保存警告，关闭前需要明确放弃', async (t) => {
  const save = await setup(
    t,
    async () => assert.fail('不应写入'),
    async () => {
      throw Error()
    },
  )
  update({ profileWarning: '配置错误', width: 260 })
  assert.match(state().saveWarning, /停用/)
  assert.equal(state().profileWarning, '配置错误')
  let closed = 0
  const exit = () => requestLeave('close', save.flush, () => closed++)
  const first = exit()
  await settled()
  assert.equal(useLeave.getState().prompt.reason, 'unsaved')
  useLeave.getState().prompt.choose('cancel')
  await first
  assert.equal(closed, 0)
  const second = exit()
  await settled()
  useLeave.getState().prompt.choose('continue')
  await second
  assert.equal(closed, 1)
})
test('退出最后一次保存失败保留窗口，重试成功后再退出', async (t) => {
  let attempts = 0,
    closed = false
  const save = await setup(t, async () => {
    if (!attempts++) throw Error('locked')
    return 8
  })
  update({ dark: true, profileWarning: 'profile' })
  const exit = requestLeave('close', save.flush, () => {
    closed = true
  })
  await settled()
  assert.equal(closed, false)
  assert.ok(state().saveWarning)
  useLeave.getState().prompt.choose('retry')
  await exit
  assert.equal(closed, true)
  assert.equal(state().saveWarning, '')
  assert.equal(state().profileWarning, 'profile')
})
test('保存失败按 1 秒、2 秒退避，警告变化不触发写入，恢复后清除保存警告', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let attempts = 0
  await setup(t, async () => {
    if (++attempts < 3) throw Error()
    return 8
  })
  const tick = async (ms) => {
    t.mock.timers.tick(ms)
    await settled()
  }
  update({ dark: true })
  await tick(220)
  update({ profileWarning: '服务配置' })
  await tick(999)
  assert.equal(attempts, 1)
  await tick(1)
  assert.equal(attempts, 2)
  await tick(1999)
  assert.equal(attempts, 2)
  await tick(1)
  assert.equal(attempts, 3)
  assert.equal(state().saveWarning, '')
  await tick(30000)
  assert.equal(attempts, 3)
})
test('Agent 等待回复中取消刷新，阻止重复退出', async () => {
  update({ pending: { first: 'request' } })
  let actions = 0
  const leave = () =>
    requestLeave(
      'refresh',
      async () => true,
      () => actions++,
    )
  const pending = leave()
  const dialog = useLeave.getState().prompt
  assert.equal(dialog.reason, 'pending')
  await leave()
  assert.equal(useLeave.getState().prompt, dialog)
  dialog.choose('cancel')
  await pending
  assert.equal(actions, 0)
})
