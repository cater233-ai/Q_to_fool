import React, { useLayoutEffect, useRef, useState } from 'react'
import {
  Book,
  House,
  PenSquare,
  FileX,
  Bookmark,
  History,
  ChartColumn,
  Layers,
  PanelLeftClose,
} from 'lucide-react'
import { cardsId, pages, type Page } from '../features/study/study'
import { commands } from '../services/commands'
import { useApp } from '../stores/workspace'

const icons = {
  home: House,
  bank: Book,
  practice: PenSquare,
  mistakes: FileX,
  favorites: Bookmark,
  history: History,
  stats: ChartColumn,
  [cardsId]: Layers,
}

export function Navigation() {
  const { groups, compact, study: s } = useApp()
  const moving = useRef<Page | null>(null)
  const entries = useRef<HTMLDivElement>(null)
  const previous = useRef<HTMLButtonElement | null>(null)
  const [mark, highlight] = useState('')

  // 高亮跟随按钮本身，排序、跨组移动及收展时不依赖固定行高。
  useLayoutEffect(() => {
    const active = entries.current?.querySelector<HTMLButtonElement>('[aria-current="page"]')
    const from = previous.current
    previous.current = active ?? null
    if (
      !active ||
      !from?.isConnected ||
      from === active ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return
    const offset = from.getBoundingClientRect().top - active.getBoundingClientRect().top
    const animation = active.animate(
      [{ transform: 'translateY(' + offset + 'px)' }, { transform: 'translateY(0)' }],
      { pseudoElement: '::before', duration: 170, easing: 'cubic-bezier(.2,.75,.25,1)' },
    )
    return () => animation.cancel()
  }, [s.page, groups])
  function drop(groupId: string, after?: Page) {
    const item = moving.current
    if (!item) return
    moving.current = null
    highlight('')
    void commands.invoke('sidebar.move', { id: item, groupId, after })
  }
  return (
    <nav className="rail" aria-label="左侧导航">
      <div className="entries" id="navigation-items" ref={entries}>
        {groups.map((g) => (
          <React.Fragment key={g.id}>
            <div
              className={'section ' + (mark === g.id ? 'target' : '')}
              onDragOver={(e) => {
                e.preventDefault()
                highlight(g.id)
              }}
              onDrop={(e) => {
                e.preventDefault()
                drop(g.id)
              }}
            >
              {g.name}
            </div>
            {g.items.map((id) => {
              const Icon = icons[id]
              return (
                <button
                  key={id}
                  className={mark === id ? 'target' : ''}
                  draggable
                  title={pages[id]}
                  aria-label={pages[id]}
                  aria-current={s.page === id ? 'page' : undefined}
                  onDragStart={(e) => {
                    moving.current = id
                    e.dataTransfer.setData('text/plain', id)
                    e.dataTransfer.effectAllowed = 'move'
                  }}
                  onDragOver={(e) => {
                    e.preventDefault()
                    highlight(id)
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    drop(g.id, id)
                  }}
                  onDragEnd={() => {
                    highlight('')
                    moving.current = null
                  }}
                  onClick={() => commands.invoke(`nav.${id}`)}
                >
                  <Icon />
                  <span className="item-text">{pages[id]}</span>
                </button>
              )
            })}
            {!g.items.length && (
              <div
                className="blank"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  drop(g.id)
                }}
              >
                拖到这里
              </div>
            )}
          </React.Fragment>
        ))}
      </div>
      <div className="tools">
        <button
          className="fold"
          aria-label="切换左栏"
          aria-expanded={!compact}
          aria-controls="navigation-items"
          onClick={() => commands.invoke('sidebar.compact', !compact)}
        >
          <PanelLeftClose />
        </button>
      </div>
    </nav>
  )
}
