import type { DatabaseType } from './desktop'
export interface Identity {
  name: string
  avatar: string | null
  avatarSeed?: number | null
}

export interface Connection {
  kind: DatabaseType
  host: string
  port: number
  database: string
  username: string
}

export interface Setup {
  person: Identity
  connection: Connection
  remember: boolean
}
