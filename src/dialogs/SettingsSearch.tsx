import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Search, X } from 'lucide-react'
import { settings } from './labels'
import { searchSettings, type SettingMatch } from './settingsIndex'
import '../styles/settings-search.css'

interface Props {
  onSelect: (item: SettingMatch) => void
  disabled: boolean
}

export function SettingsSearch({ onSelect, disabled }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const list = useId()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [focused, setFocused] = useState(false)
  const results = useMemo(() => searchSettings(query), [query])
  const open = focused && !!query.trim() && !disabled
  useEffect(() => {
    function find(event: globalThis.KeyboardEvent) {
      if (event.ctrlKey && event.key.toLowerCase() === 'f' && !event.isComposing) {
        event.preventDefault()
        input.current?.select()
      }
    }
    window.addEventListener('keydown', find)
    return () => window.removeEventListener('keydown', find)
  }, [])
  useEffect(() => {
    if (open) document.getElementById(list + '-' + active)?.scrollIntoView({ block: 'nearest' })
  }, [active, open, list, query])
  function change(value: string) {
    setQuery(value)
    setActive(0)
  }
  function choose(item: SettingMatch) {
    change('')
    onSelect(item)
  }
  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Escape' && query) {
      event.preventDefault()
      event.stopPropagation()
      change('')
    }
    if (!open || !results.length) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const offset = event.key === 'ArrowDown' ? 1 : -1
      setActive((active + offset + results.length) % results.length)
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      choose(results[active])
    }
  }
  return (
    <div
      className="settings-search"
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}
    >
      <Search aria-hidden />
      <input
        ref={input}
        role="combobox"
        aria-label="搜索设置"
        placeholder="搜索设置"
        aria-autocomplete="list"
        autoComplete="off"
        disabled={disabled}
        value={query}
        aria-controls={open ? list : undefined}
        aria-expanded={open}
        aria-activedescendant={open && results.length ? list + '-' + active : undefined}
        onFocus={() => setFocused(true)}
        onChange={(e) => change(e.target.value)}
        onKeyDown={navigate}
      />
      {query ? (
        <button
          aria-label="清空搜索"
          disabled={disabled}
          onClick={() => {
            change('')
            input.current?.focus()
          }}
        >
          <X />
        </button>
      ) : (
        <kbd>Ctrl + F</kbd>
      )}
      {open && (
        <div className="settings-results" id={list} role="listbox" aria-label="匹配的设置">
          {results.map((item, i) => (
            <div
              role="option"
              key={item.id}
              id={list + '-' + i}
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(item)}
            >
              <span>{item.title}</span>
              <small>{settings[item.page]}</small>
            </div>
          ))}
          {!results.length && <p role="status">没有找到相关设置</p>}
        </div>
      )}
    </div>
  )
}
