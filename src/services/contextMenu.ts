import { LogicalPosition } from '@tauri-apps/api/dpi'
import { Menu } from '@tauri-apps/api/menu'
import { useEffect, useRef, type MouseEvent } from 'react'
import { desktop } from './desktop'

const windowsApp = !!desktop && navigator.userAgent.includes('Windows NT')
const textInputs = new Set(['text', 'search', 'password', 'email', 'url', 'tel', 'number'])

// 仅接管桌面应用的页面菜单。输入法、文本编辑和选区复制由 WebView 处理。
function usesTextMenu(target: EventTarget | null) {
  if (!(target instanceof Element)) return false
  if (target instanceof HTMLInputElement) return textInputs.has(target.type)
  if (target instanceof HTMLTextAreaElement) return true
  if (target instanceof HTMLElement && target.isContentEditable) return true
  const selection = window.getSelection()
  return selection && !selection.isCollapsed && selection.containsNode(target, true)
}

export function installDesktopMenuPolicy() {
  if (!windowsApp) return
  window.addEventListener('contextmenu', (event) => {
    if (!event.defaultPrevented && !usesTextMenu(event.target)) event.preventDefault()
  })
}

interface MenuAction {
  text: string
  run: () => void | Promise<void>
}

function release(menu: Promise<Menu> | null) {
  void menu?.then((value) => value.close()).catch(console.error)
}

export function useDesktopMenu() {
  const current = useRef<Promise<Menu> | null>(null)
  useEffect(() => {
    return () => {
      release(current.current)
      current.current = null
    }
  }, [])

  return (event: MouseEvent, actions: MenuAction[]) => {
    if (!windowsApp || event.defaultPrevented || usesTextMenu(event.target)) return
    event.preventDefault()
    const position = new LogicalPosition(event.clientX, event.clientY)
    // popup 返回时用户可能还没选择，保留菜单到下一次右击或页面卸载。
    release(current.current)
    const menu = Menu.new({
      items: actions.map(({ text, run }) => ({
        text,
        action: () => {
          if (current.current === menu) run()?.catch(console.error)
        },
      })),
    })
    current.current = menu
    void menu
      .then((value) => {
        if (current.current === menu) return value.popup(position)
      })
      .catch(console.error)
  }
}
