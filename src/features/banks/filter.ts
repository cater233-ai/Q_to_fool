import type { Question } from '../../contracts/catalog.ts'

export type TagMatch = 'all' | 'any'

export function filterQuestions(
  items: readonly Question[],
  query: string,
  tags: readonly string[] = [],
  match: TagMatch = 'all',
) {
  const term = query.trim().toLowerCase()
  const id = /^#?\d+$/.test(term) ? Number(term.replace('#', '')) : null
  return items.filter((q) => {
    if (tags.length) {
      const has = (tag: string) => q.tags.includes(tag)
      if (!(match === 'all' ? tags.every(has) : tags.some(has))) return false
    }
    if (id !== null) return q.id === id
    return !term || [q.text, q.topic, ...q.tags].some((value) => value.toLowerCase().includes(term))
  })
}
