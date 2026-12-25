import test from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/services/commands.ts'
import { registerBankCommands, useBanks } from '../src/features/banks/catalog.ts'
import { filterQuestions } from '../src/features/banks/filter.ts'
import { allQuestions, question, questionId } from '../src/features/study/questions.ts'
import {
  contextFor,
  initialStudy,
  normalizeStudy,
  resolveAction,
  mistakes,
} from '../src/features/study/study.ts'

test('旧题号兼容收藏、错题、复习和历史操作，模型只收到统一编号', () => {
  const study = normalizeStudy({
    ...initialStudy,
    queue: ['Q2', 'Q1'],
    favorites: ['Q1', 1, '#1'],
    review: ['Q1'],
    attempts: [
      { id: 'Q1', choice: 0, time: 1 },
      { id: 1, choice: 0, time: 2 },
    ],
  })
  assert.deepEqual(study.queue, [2, 1])
  assert.deepEqual(study.favorites, [1])
  assert.equal(study.attempts.length, 2)
  assert.deepEqual(mistakes(study), [1])
  assert.deepEqual(resolveAction(study, { operation: 'review', target: '#1' }).patch.review, [1])
  const context = contextFor(study, true)
  assert.deepEqual(context.mistakes, ['#1'])
  assert.equal(context.catalog.filter((q) => q.id === '#1').length, 1)
  assert.deepEqual(contextFor(study, false), {})
  for (const invalid of [0, '#0', '#-1', '#1.5', '1e2', '#1x', null])
    assert.equal(questionId(invalid), undefined)
})

test('保存题库只提交去重题号，编辑一个题库不影响其他题库', async () => {
  const api = createCommands()
  const writes = []
  registerBankCommands(api, async (input) => {
    writes.push(input)
    return { ...input, id: input.id ?? 101 }
  })
  const original = useBanks.getState().banks.find((b) => b.questionIds.includes(1))
  const shared = question(1)
  const input = { name: ' 复习 ', description: '示例', questionIds: [1, 2, 1] }
  await api.invoke('bank.save', input)
  assert.deepEqual(writes[0], {
    id: undefined,
    name: '复习',
    description: '示例',
    questionIds: [1, 2],
  })
  await api.invoke('bank.open', 101)
  assert.equal(useBanks.getState().selected, 101)
  await api.invoke('bank.save', { ...input, id: 101, questionIds: [2] })
  const banks = useBanks.getState().banks
  assert.deepEqual(banks.find((b) => b.id === 101).questionIds, [2])
  assert.ok(banks.find((b) => b.id === original.id).questionIds.includes(1))
  assert.equal(question(1), shared)
  await assert.rejects(api.invoke('bank.save', { ...input, questionIds: [999999] }))
  assert.equal(writes.length, 2)
})

test('题号精确匹配，标签可与关键词组合筛选，文本查找支持部分标签', () => {
  const rows = Array.from({ length: 200 }, (_, i) => ({
    ...question(1),
    id: i + 1,
    tags: [i % 2 ? '双端队列' : '队列', 'FIFO'],
    text: '第' + (i + 1) + '题',
  }))
  assert.equal(filterQuestions(rows, '', ['队列']).length, 100)
  assert.equal(filterQuestions(rows, 'fifo').length, 200)
  assert.equal(filterQuestions(rows, '双端').length, 100)
  assert.equal(filterQuestions(rows, '#1', ['队列']).length, 1)
  assert.equal(filterQuestions(rows, '200', ['队列']).length, 0)
  assert.equal(filterQuestions(rows, '第200题', ['双端队列'])[0].id, 200)
})

test('题目标签跨库共享，保存失败保留原标签，不随学习数据发送自定义标签', async () => {
  const api = createCommands()
  const first = question(1)
  const banks = useBanks.getState().banks
  const writes = []
  registerBankCommands(api, undefined, async (id, tags) => {
    if (tags.includes('失败')) throw Error('写入失败')
    writes.push({ id, tags })
  })
  await api.invoke('question.tags', { id: first.id, tags: [' 复习 ', '复习', '', '基础'] })
  assert.deepEqual(writes, [{ id: 1, tags: ['复习', '基础'] }])
  assert.ok(banks.filter((b) => b.questionIds.includes(first.id)).length >= 2)
  assert.equal(useBanks.getState().banks, banks)
  assert.deepEqual(
    filterQuestions(allQuestions(), '', ['复习']).map((q) => q.id),
    [1],
  )
  await assert.rejects(api.invoke('question.tags', { id: 1, tags: ['失败'] }))
  assert.deepEqual(question(1).tags, ['复习', '基础'])
  assert.equal(contextFor(initialStudy, true).catalog[0].tags, undefined)
  await api.invoke('question.tags', { id: 1, tags: first.tags })
})

test('高级查找可要求标签全部或任一匹配，关键词与题号始终限定结果', () => {
  const rows = [
    { ...question(1), id: 1, tags: ['队列', '基础'], text: '入队操作' },
    { ...question(1), id: 2, tags: ['队列'], text: '出队操作' },
    { ...question(1), id: 3, tags: ['基础'], text: '入栈操作' },
    { ...question(1), id: 4, tags: [], text: '入门' },
  ]
  const tags = ['队列', '基础']
  const ids = (...args) => filterQuestions(rows, ...args).map((q) => q.id)
  assert.deepEqual(ids('', tags, 'all'), [1])
  assert.deepEqual(ids('入', tags, 'any'), [1, 3])
  assert.deepEqual(ids('出队', tags, 'all'), [])
  assert.deepEqual(ids('#2', tags, 'any'), [2])
  assert.deepEqual(ids('#2', tags, 'all'), [])
  assert.deepEqual(ids('入', [], 'any'), [1, 3, 4])
  assert.deepEqual(ids('', []), [1, 2, 3, 4])
})
