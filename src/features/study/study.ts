import type { PageId, Proposal } from '../../contracts/desktop.ts'
import { allQuestions, question, questionLabel, questionId } from './questions.ts'

export const cardsId = 'plugin:memory:cards' as const
export const pages = {
  home: '首页',
  bank: '题库',
  practice: '练习',
  mistakes: '错题本',
  favorites: '收藏夹',
  history: '学习记录',
  stats: '统计分析',
  [cardsId]: '记忆卡片',
}
export type Page = keyof typeof pages & PageId
export type Attempt = { id: number; choice: number; time: number }
export interface Study {
  page: Page
  queue: number[]
  index: number
  pick: number | null
  submitted: boolean
  attempts: Attempt[]
  favorites: number[]
  review: number[]
  cards: boolean
  query: string
}
export const initialStudy: Study = {
  page: 'home',
  queue: allQuestions().map((q) => q.id),
  index: 0,
  pick: null,
  submitted: false,
  attempts: [],
  favorites: [],
  review: [],
  cards: false,
  query: '',
}
// 旧工作区用 Q1 等字符串关联题目。载入时转换，保留顺序和每条作答记录。
export function normalizeStudy(s: Study): Study {
  function parse(value: unknown) {
    const id = questionId(value)
    if (id === undefined) throw Error('题目编号无效')
    return id
  }
  return {
    ...s,
    queue: s.queue.map(parse),
    favorites: [...new Set(s.favorites.map(parse))],
    review: [...new Set(s.review.map(parse))],
    attempts: s.attempts.map((a) => ({ ...a, id: parse(a.id) })),
  }
}
export function current(s: Study) {
  return question(s.queue[s.index]) ?? allQuestions()[0]
}
export function mistakes(s: Study) {
  const latest = new Map(s.attempts.map((a) => [a.id, a.choice]))
  return allQuestions()
    .filter((q) => latest.has(q.id) && latest.get(q.id) !== q.answer)
    .map((q) => q.id)
}
export function start(queue: number[]): Partial<Study> {
  return { page: 'practice', queue, index: 0, pick: null, submitted: false }
}
export function contextFor(s: Study, share: boolean, questionVisible = false) {
  if (!share) return {}
  const q = current(s)
  const active = questionVisible && (s.page === 'practice' || s.page === cardsId)
  return {
    page: pages[s.page],
    flashcardsEnabled: s.cards,
    question: active
      ? {
          id: questionLabel(q.id),
          text: q.text,
          options: q.options,
          selected: s.pick === null ? null : q.options[s.pick],
          ...(s.submitted ? { correct: q.options[q.answer], explanation: q.why } : {}),
        }
      : undefined,
    catalog: allQuestions().map(({ id, topic }) => ({ id: questionLabel(id), topic })),
    mistakes: mistakes(s).map(questionLabel),
    favorites: s.favorites.map(questionLabel),
    review: s.review.map(questionLabel),
    attempts: s.attempts.length,
    correct: s.attempts.filter((a) => question(a.id)?.answer === a.choice).length,
  }
}

// 限制模型可提议的操作。确认时基于最新状态重新解析，绝不将模型字符串直传 IPC。
export function resolveAction(
  s: Study,
  a: Proposal,
): { label: string; patch: Partial<Study> } | null {
  const t = a.target
  if (a.receipt || typeof t !== 'string' || !t.trim() || t.length > 100) return null
  if (a.operation === 'navigate' && Object.hasOwn(pages, t) && t !== cardsId) {
    const page = t as Page
    return { label: '打开' + pages[page], patch: { page, query: '' } }
  }
  if (a.operation === 'search')
    return { label: '搜索题库「' + t + '」', patch: { page: 'bank', query: t } }
  const id = questionId(t)
  const q = id === undefined ? undefined : question(id)
  if (a.operation === 'practice') {
    const sources: Record<string, [string, number[]]> = {
      all: ['全部题目', allQuestions().map((q) => q.id)],
      mistakes: ['错题', mistakes(s)],
      favorites: ['收藏题', s.favorites],
      review: ['待复习题', s.review],
    }
    if (q) return { label: '练习 ' + questionLabel(q.id), patch: start([q.id]) }
    if (!Object.hasOwn(sources, t)) return null
    const [name, queue] = sources[t]
    if (queue.length)
      return { label: '开始练习' + name + '（' + queue.length + ' 题）', patch: start([...queue]) }
  }
  if (!q) return null
  const label = questionLabel(q.id)
  if (a.operation === 'flashcards' && s.cards)
    return { label: '打开 ' + label + ' 记忆卡片', patch: { ...start([q.id]), page: cardsId } }
  if (a.operation === 'favorite')
    return { label: '收藏 ' + label, patch: { favorites: [...new Set([...s.favorites, q.id])] } }
  if (a.operation === 'review')
    return {
      label: '把 ' + label + ' 加入复习',
      patch: { review: [...new Set([...s.review, q.id])] },
    }
  return null
}
