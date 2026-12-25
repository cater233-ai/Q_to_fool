import { create } from 'zustand'
import type { Connection, Setup } from '../../contracts/identity'
import { randomAvatarSeed } from './avatar'
export const local: Connection = { kind: 'sqlite', host: '', port: 0, database: '', username: '' }
export const emptySetup: Setup = {
  person: { name: '', avatar: null, avatarSeed: randomAvatarSeed() },
  connection: local,
  remember: false,
}
export const labels = { sqlite: '本地 SQLite', postgres: 'PostgreSQL', mysql: 'MySQL' }
interface SetupState {
  setup: Setup
  opening: boolean
  ready: boolean
  busy: boolean
  error: string
}
export const useSetup = create<SetupState>(() => ({
  setup: emptySetup,
  opening: true,
  ready: false,
  busy: false,
  error: '',
}))
export function connectionTitle(cfg: Connection) {
  if (cfg.kind === 'sqlite') return labels.sqlite
  return labels[cfg.kind] + ' · ' + cfg.database
}
