import { create } from 'zustand'
import type { Question } from '../../contracts/catalog.ts'
import seed from './catalog.json' with { type: 'json' }

// Web 预览使用内置数据，桌面启动时由 SQLite 返回的题目替换。
function indexQuestions(items: readonly Question[]) {
  const byId = new Map(items.map((q) => [q.id, q]))
  if (!byId.size || byId.size !== items.length) throw Error('题目目录为空或有重复编号')
  return { items, byId }
}

export const useQuestions = create(() => indexQuestions(seed.questions))
export const installQuestions = (items: readonly Question[]) =>
  useQuestions.setState(indexQuestions(items))
export const allQuestions = () => useQuestions.getState().items
export const question = (id: number) => useQuestions.getState().byId.get(id)
export const questionLabel = (id: number) => '#' + id

// 兼容旧版工作区和历史操作中的 Q1，显示格式统一为 #1。
export function questionId(value: unknown): number | undefined {
  if (typeof value === 'string' && !/^(?:#|Q)?[1-9]\d*$/.test(value)) return
  if (typeof value !== 'string' && typeof value !== 'number') return
  const id = typeof value === 'number' ? value : Number(value.replace(/^[#Q]/, ''))
  return Number.isSafeInteger(id) && id > 0 ? id : undefined
}
