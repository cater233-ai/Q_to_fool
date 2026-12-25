import test from 'node:test'
import assert from 'node:assert/strict'
import { buildHistory, recoverSession } from '../src/features/agent/history.ts'
import { resolveProposal } from '../src/features/agent/actions.ts'
import { initialStudy } from '../src/features/study/study.ts'
const user = { role: 'user', text: '未完成的问题' }
const assistant = { role: 'assistant', text: '回答' }
const session = {
  id: '1',
  title: 'test',
  endpoint: 'https://example.invalid',
  draft: '',
  messages: [user],
}
test('重启恢复中断问题，保留已有草稿，失败轮次不再发往模型', () => {
  const recovered = recoverSession(session)
  assert.equal(recovered.draft, user.text)
  assert.ok(recovered.messages.at(-1).failed)
  assert.equal(recovered.endpoint, undefined)
  assert.equal(recoverSession(recovered), recovered)
  assert.deepEqual(buildHistory([...recovered.messages, user], true), [
    { role: 'user', content: user.text },
  ])
  const prior = recoverSession({ ...session, draft: '新的草稿', messages: [user, assistant, user] })
  assert.equal(prior.draft, '新的草稿')
  assert.equal(prior.endpoint, session.endpoint)
  assert.equal(
    recoverSession({ ...session, messages: [user, { ...assistant, failed: true }] }).endpoint,
    undefined,
  )
})
test('历史消息截断保留完整 Unicode 字符，跳过早期未回复的连续提问', () => {
  const prefix = 'a'.repeat(9999)
  const history = buildHistory([user, user, { ...assistant, text: prefix + '😀' }, user], false)
  assert.deepEqual(
    history.map((m) => m.role),
    ['user', 'assistant', 'user'],
  )
  assert.equal(history[1].content, prefix)
})
test('内容页尚未开放时不执行无法呈现的操作', () => {
  for (const operation of ['practice', 'search', 'flashcards'])
    assert.equal(
      resolveProposal({ ...initialStudy, cards: true }, { operation, target: 'Q1' }),
      null,
    )
})
