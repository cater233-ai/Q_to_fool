import { useRef, useState } from 'react'
import { settingTarget } from '../../dialogs/settingsIndex'

export interface ServiceAccess {
  login: (address: string, account: string, password: string) => Promise<void>
}

// 服务端账号与个人数据库凭据完全独立，角色由后续的 Web 服务判定。
export function ServiceLogin({ access }: { access?: ServiceAccess }) {
  const [address, setAddress] = useState('')
  const server = address.trim()
  const account = useRef<HTMLInputElement>(null)
  const password = useRef<HTMLInputElement>(null)
  return (
    <div className="service-login">
      <label {...settingTarget('serviceAddress')}>
        服务端地址
        <input
          type="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="https://example.com"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
      </label>
      <label {...settingTarget('serviceAccount')}>
        账号
        <input ref={account} autoComplete="username" disabled={!access} />
      </label>
      <label {...settingTarget('servicePassword')}>
        密码
        <input ref={password} type="password" autoComplete="current-password" disabled={!access} />
      </label>
      <div className="setup-actions">
        <button
          type="button"
          className="primary"
          disabled={!access || !server}
          onClick={() =>
            void access?.login(server, account.current!.value.trim(), password.current!.value)
          }
        >
          登录
        </button>
      </div>
    </div>
  )
}
