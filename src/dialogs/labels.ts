import type { PanelId, SettingsPage } from '../contracts/desktop.ts'

export const panels: Record<PanelId, string> = {
  view: '视图',
  plugins: '插件',
  settings: '设置',
  help: '帮助',
}
export const settings: Record<SettingsPage, string> = {
  account: '账户',
  general: '通用',
  sidebar: '左栏分类',
  database: '数据库',
  data: '数据管理',
  keys: '快捷键',
  agent: 'Agent',
}
