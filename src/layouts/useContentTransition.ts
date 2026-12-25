import { useLayoutEffect, useRef } from 'react'

// 初次打开由外层浮窗负责。仅在内容切换时过渡，输入和消息更新不重播。
export function useContentTransition(view: string, from: 'below' | 'left' | 'right') {
  const ref = useRef<HTMLElement>(null)
  const previous = useRef(view)
  useLayoutEffect(() => {
    if (previous.current === view) return
    previous.current = view
    if (!ref.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const offset = { below: '0 5px', left: '-8px 0', right: '8px 0' }
    const animation = ref.current.animate(
      [
        { opacity: 0.3, translate: offset[from] },
        { opacity: 1, translate: '0 0' },
      ],
      { duration: 185, easing: 'cubic-bezier(0.2, 0.75, 0.25, 1)' },
    )
    return () => animation.cancel()
  }, [view, from])
  return ref
}
