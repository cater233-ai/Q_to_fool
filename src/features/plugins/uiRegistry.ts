import { create } from 'zustand'
import type { ComponentType, ReactNode } from 'react'
import type { DesktopCommands, PageId } from '../../contracts/desktop.ts'
import { state, update } from '../../stores/workspace.ts'

export type UiRegion =
  | 'toolbar'
  | 'workspace'
  | 'sidebar'
  | 'page'
  | 'home'
  | 'home.profile'
  | 'home.stats'
  | 'home.activity'
export interface RegionProps {
  children: ReactNode
  page: PageId
  invoke: DesktopCommands['invoke']
}

// 只注册随应用编译的受信任组件。插件可保留 children 进行组合，也可完全替换所在区域。
export interface UiPlugin {
  id: string
  name: string
  description: string
  regions: Partial<Record<UiRegion, ComponentType<RegionProps>>>
}

export const useUiPlugins = create<readonly UiPlugin[]>(() => [])

export function readEnabledPlugins(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((id): id is string => typeof id === 'string'))]
}

export function registerUiPlugin(plugin: UiPlugin) {
  const installed = useUiPlugins.getState()
  if (!plugin.id.trim() || plugin.id === 'memory' || installed.some((p) => p.id === plugin.id))
    throw Error('插件标识为空或已被占用')
  useUiPlugins.setState([...installed, plugin], true)
  return () => {
    useUiPlugins.setState((current) => current.filter((p) => p !== plugin), true)
  }
}

export function setUiPlugin(id: string, enabled: boolean) {
  if (!useUiPlugins.getState().some((plugin) => plugin.id === id)) throw Error('未安装该插件')
  const current = state().enabledUiPlugins
  if (enabled === current.includes(id)) return
  update({ enabledUiPlugins: enabled ? [...current, id] : current.filter((item) => item !== id) })
}
