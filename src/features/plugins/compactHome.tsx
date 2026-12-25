import type { UiPlugin } from './uiRegistry'
import './compactHome.css'

export const compactHome: UiPlugin = {
  id: 'compact-home',
  name: '紧凑首页',
  description: '横排显示头像、名字和数据库，缩小首页留白。',
  regions: {
    home: ({ children }) => <div className="plugin-compact-home">{children}</div>,
  },
}
