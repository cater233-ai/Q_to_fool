import { invoke, isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import type { AgentProfile, AgentReply, ChatMessage } from '../contracts/desktop'

export const desktop = isTauri() ? getCurrentWindow() : null

type ProfileState = [profile: AgentProfile, hasKey: boolean]
interface ProfileInput {
  profile: AgentProfile
  key: string | null
  clear: boolean
}
interface AgentRequest {
  id: string
  base: string
  turn: {
    context: unknown
    messages: { role: ChatMessage['role']; content: string }[]
  }
}

export const readWorkspace = () => invoke<string | null>('load_workspace')
export const writeWorkspace = (data: string) => invoke<void>('save_workspace', { data })
export const getProfile = () => invoke<ProfileState | null>('get_profile')
export const saveProfile = (input: ProfileInput) => invoke<ProfileState>('configure', { ...input })
export const ask = (request: AgentRequest) => invoke<AgentReply>('ask', { ...request })
export const stop = (id: string) => invoke<void>('stop', { id })
