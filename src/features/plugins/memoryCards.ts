import { state, update } from '../../stores/workspace.ts'
import { cardsId } from '../study/study.ts'

export function setMemoryCards(enabled: boolean) {
  const { groups, study } = state()
  if (study.cards === enabled) return
  const next: typeof groups = groups.map((g) => ({
    ...g,
    items: g.items.filter((x) => x !== cardsId),
  }))
  if (enabled) {
    let ext = next.find((g) => g.id === 'extras')
    if (!ext) {
      ext = { id: 'extras', name: '扩展', items: [] }
      next.push(ext)
    }
    ext.items.push(cardsId)
  }
  update({
    groups: next.filter((g) => g.id !== 'extras' || g.items.length),
    study: { ...study, cards: enabled, page: study.page === cardsId ? 'home' : study.page },
  })
}
