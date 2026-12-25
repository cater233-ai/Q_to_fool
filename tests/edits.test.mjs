import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as settled } from 'node:timers/promises'
import { requestLeave, useLeave } from '../src/app/leave.ts'
import { registerBankCommands } from '../src/features/banks/catalog.ts'
import {
  discardTags,
  editTags,
  leaveTags,
  saveTags,
  setTagErrorVisible,
  useTagEdits,
} from '../src/features/banks/tagEdits.ts'
import { question } from '../src/features/study/questions.ts'
import { commands } from '../src/services/commands.ts'
import { latestDirtyRevision, trackEdit } from '../src/stores/edits.ts'

let write
registerBankCommands(commands, undefined, () => {
  write = Promise.withResolvers()
  return write.promise
})
beforeEach(() => {
  trackEdit('bank', null)
  discardTags(1)
  discardTags(2)
})

function leave(flush = async () => true) {
  const result = { left: false }
  result.done = requestLeave('close', flush, () => {
    result.left = true
  })
  return result
}
const prompt = () => useLeave.getState().prompt
const edit = () => useTagEdits.getState()[1]

test('题库有未保存的修改时离开需要确认，取消后留在原处，放弃后离开', async () => {
  trackEdit('bank', 'dirty')
  const first = leave()
  assert.equal(prompt().reason, 'editing')
  prompt().choose('cancel')
  await first.done
  assert.equal(first.left, false)
  const second = leave()
  prompt().choose('continue')
  await second.done
  assert.equal(second.left, true)
})

test('题库保存中先等待，成功后直接离开，失败后再确认', async () => {
  trackEdit('bank', 'saving')
  const first = leave()
  await settled()
  assert.equal(first.left, false)
  assert.equal(prompt(), null)
  trackEdit('bank', null)
  await first.done
  assert.equal(first.left, true)

  trackEdit('bank', 'saving')
  const second = leave()
  trackEdit('bank', 'dirty')
  await settled()
  assert.equal(prompt().reason, 'editing')
  prompt().choose('cancel')
  await second.done
  assert.equal(second.left, false)
})

test('工作区写入期间新出现的编辑仍会检查，已放弃的修改不重复询问', async () => {
  let flushes = 0
  const exit = leave(async () => {
    if (!flushes++) trackEdit('bank', 'dirty')
    return false
  })
  await settled()
  assert.equal(prompt().reason, 'unsaved')
  prompt().choose('continue')
  await settled()
  assert.equal(prompt().reason, 'editing')
  prompt().choose('continue')
  await exit.done
  assert.equal(exit.left, true)
  assert.equal(flushes, 1)
})

test('确认放弃后，工作区写入期间同一草稿的新输入仍需确认', async () => {
  editTags(1, '第一次输入')
  const flushing = Promise.withResolvers()
  const exit = leave(() => flushing.promise)
  prompt().choose('continue')
  await settled()
  editTags(1, '确认之后的新输入')
  flushing.resolve(true)
  await settled()
  assert.equal(prompt()?.reason, 'editing')
  prompt().choose('cancel')
  await exit.done
  assert.equal(exit.left, false)
  assert.equal(edit().text, '确认之后的新输入')
})

test('刷新时只确认仍存在的新修改，已放弃的旧草稿不重复询问', async () => {
  editTags(1, '旧草稿')
  const flushing = Promise.withResolvers()
  let finished = false
  const exit = requestLeave(
    'refresh',
    () => flushing.promise,
    () => {
      finished = true
    },
  )
  prompt().choose('continue')
  await settled()
  editTags(2, '临时修改')
  discardTags(2)
  flushing.resolve(true)
  await settled()
  assert.equal(prompt(), null)
  await exit
  assert.equal(finished, true)
})

test('确认放弃后，新提交的标签在工作区写入期间保存失败仍需确认', async () => {
  trackEdit('bank', 'dirty')
  const flushing = Promise.withResolvers()
  const exit = leave(() => flushing.promise)
  prompt().choose('continue')
  await settled()
  editTags(1, '待重试')
  const saving = saveTags(1)
  write.reject(Error('写入失败'))
  await saving
  flushing.resolve(true)
  await settled()
  assert.equal(prompt()?.reason, 'editing')
  prompt().choose('cancel')
  await exit.done
  assert.equal(exit.left, false)
})

test('标签未改动时可直接离开，切换页面丢弃未提交的草稿', async () => {
  editTags(1)
  const unchanged = leave()
  await unchanged.done
  assert.equal(unchanged.left, true)
  editTags(1, '草稿')
  const changed = leave()
  assert.equal(prompt().reason, 'editing')
  prompt().choose('cancel')
  await changed.done
  leaveTags(1)
  assert.equal(edit(), undefined)
  const later = leave()
  await later.done
  assert.equal(later.left, true)
})

test('标签保存期间切页，失败后保留草稿并提示，重试成功后清除', async () => {
  const original = question(1).tags
  editTags(1, '复习，基础')
  const saving = saveTags(1)
  leaveTags(1)
  assert.equal(edit().saving, true)
  const exit = leave()
  await settled()
  assert.equal(exit.left, false)
  write.reject('保存超时')
  await saving
  await settled()
  assert.deepEqual(edit(), { text: '复习，基础', saving: false, error: '保存超时', unseen: true })
  assert.equal(prompt().reason, 'editing')
  prompt().choose('cancel')
  await exit.done
  leaveTags(1)
  assert.equal(edit().unseen, true)

  const retry = saveTags(1)
  assert.equal(edit().unseen, false)
  write.resolve()
  await retry
  assert.equal(edit(), undefined)
  assert.deepEqual(question(1).tags, ['复习', '基础'])
  editTags(1, original.join('，'))
  const restore = saveTags(1)
  write.resolve()
  await restore
})

test('标签保存失败后按错误的可见性切换提示，不改变草稿版本', async () => {
  editTags(1, '失败')
  const saving = saveTags(1)
  write.reject(Error('写入失败'))
  await saving
  const version = latestDirtyRevision()
  setTagErrorVisible(1, true)
  assert.equal(edit().error, '写入失败')
  assert.equal(edit().unseen, false)
  setTagErrorVisible(1, false)
  assert.equal(edit().unseen, true)
  assert.equal(latestDirtyRevision(), version)
  discardTags(1)
  setTagErrorVisible(1, false)
  assert.equal(edit(), undefined)
})

test('切页后返回重试再次失败，离开时保留最新草稿，直到用户放弃', async () => {
  editTags(1, '原稿')
  const first = saveTags(1)
  leaveTags(1)
  write.reject('连接中断')
  await first
  setTagErrorVisible(1, true)
  editTags(1, '修订稿')
  const retry = saveTags(1)
  write.reject('仍未连接')
  await retry
  setTagErrorVisible(1, true)
  assert.equal(edit().unseen, false)
  leaveTags(1)
  assert.deepEqual(edit(), { text: '修订稿', saving: false, error: '仍未连接', unseen: true })
  discardTags(1)
  assert.equal(latestDirtyRevision(), 0)
})
