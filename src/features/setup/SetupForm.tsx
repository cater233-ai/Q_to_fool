import { useState, type FormEvent } from 'react'
import { HardDrive, Server } from 'lucide-react'
import type { Connection } from '../../contracts/identity'
import { settingTarget } from '../../dialogs/settingsIndex'
import { changeSource, savePerson } from '../../app/persistence'
import { desktop, testConnection } from '../../services/desktop'
import { local, useSetup } from './state'
import { ServiceLogin } from './ServiceLogin'
import { IdentityFields } from './IdentityFields'

type Mode = 'first' | 'person' | 'database'

export function SetupForm({ mode }: { mode: Mode }) {
  const { setup, busy, error: initialError } = useSetup()
  const first = mode === 'first'
  const editingDatabase = mode === 'database'
  const [person, setPerson] = useState(setup.person)
  const [service, setService] = useState(false)
  const [cfg, setCfg] = useState(setup.connection)
  const direct = cfg.kind !== 'sqlite'
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(setup.remember)
  const [reading, setReading] = useState(false)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState(first ? initialError : '')
  const [message, setMessage] = useState('')
  const source = direct
    ? {
        ...cfg,
        host: cfg.host.trim(),
        database: cfg.database.trim(),
        username: cfg.username.trim(),
      }
    : local
  const disabled = reading || working || busy
  function clear() {
    setMessage('')
    setError('')
  }
  function patch(changes: Partial<Connection>) {
    setCfg({ ...cfg, ...changes })
    clear()
  }
  async function run(action: () => Promise<void>, success: string) {
    clear()
    setWorking(true)
    try {
      await action()
      setMessage(success)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setWorking(false)
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (service || disabled || !person.name.trim()) return
    const identity = { ...person, name: person.name.trim() }
    if (mode === 'person') void run(() => savePerson(identity), '资料已保存')
    else
      void run(
        () =>
          changeSource(
            { person: identity, connection: source, remember: direct && remember },
            direct ? password : '',
          ),
        '',
      )
  }
  return (
    <form className="setup-form" onSubmit={submit} onChange={clear}>
      <fieldset disabled={disabled}>
        {first && <h1>初始设置</h1>}
        {mode !== 'person' && (
          <div className="source-options" role="group" aria-label="使用方式">
            <button
              {...settingTarget('local')}
              type="button"
              aria-pressed={!service}
              onClick={() => {
                clear()
                setService(false)
              }}
            >
              <HardDrive />
              本地
            </button>
            <button
              {...settingTarget('service')}
              type="button"
              aria-pressed={service}
              onClick={() => {
                clear()
                setPassword('')
                setService(true)
              }}
            >
              <Server />
              连接远程服务端
            </button>
          </div>
        )}
        {service ? (
          <ServiceLogin />
        ) : (
          <div className="local-setup">
            {!editingDatabase && (
              <IdentityFields
                person={person}
                change={(next) => {
                  clear()
                  setPerson(next)
                }}
                onReading={setReading}
              />
            )}
            {mode !== 'person' && (
              <div className="database-fields">
                <div className={direct ? 'connection-line' : ''}>
                  <label {...settingTarget('dbType')}>
                    数据库类型
                    <select
                      value={cfg.kind}
                      onChange={(e) => {
                        const kind = e.target.value as Connection['kind']
                        patch({
                          kind,
                          port: kind === 'mysql' ? 3306 : kind === 'postgres' ? 5432 : 0,
                        })
                        setPassword('')
                      }}
                    >
                      <option value="sqlite">SQLite</option>
                      <option value="mysql" disabled={!desktop}>
                        MySQL
                      </option>
                      <option value="postgres" disabled={!desktop}>
                        PostgreSQL
                      </option>
                    </select>
                  </label>
                  {direct && (
                    <label {...settingTarget('port')}>
                      端口
                      <input
                        type="number"
                        required
                        min={1}
                        max={65535}
                        value={cfg.port || ''}
                        onChange={(e) => patch({ port: Number(e.target.value) })}
                      />
                    </label>
                  )}
                </div>
                {direct ? (
                  <div className="direct-fields">
                    <div className="connection-line">
                      <label {...settingTarget('host')}>
                        主机
                        <input
                          placeholder="主机名或 IP"
                          required
                          value={cfg.host}
                          onChange={(e) => patch({ host: e.target.value })}
                        />
                      </label>
                      <label {...settingTarget('dbName')}>
                        数据库名
                        <input
                          required
                          value={cfg.database}
                          onChange={(e) => patch({ database: e.target.value })}
                        />
                      </label>
                    </div>
                    <div className="connection-line">
                      <label {...settingTarget('username')}>
                        数据库账号
                        <input
                          required
                          autoComplete="off"
                          value={cfg.username}
                          onChange={(e) => patch({ username: e.target.value })}
                        />
                      </label>
                      <label {...settingTarget('password')}>
                        密码
                        <input
                          required
                          autoComplete="off"
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                        />
                      </label>
                    </div>
                    <label className="remember" {...settingTarget('remember')}>
                      <input
                        type="checkbox"
                        checked={remember}
                        onChange={(e) => setRemember(e.target.checked)}
                      />
                      在 Windows 凭据管理器中记住密码
                    </label>
                    <p>首次使用会在指定的数据库中建表。同一库共用题库和学习记录。</p>
                  </div>
                ) : (
                  <p>
                    {desktop
                      ? '题库和学习记录保存在这台电脑上，无需账号。'
                      : 'Web 预览仅保留个人资料，题库修改在刷新后失效。'}
                  </p>
                )}
              </div>
            )}
            {error && <p role="alert">{error}</p>}
            {message && <p role="status">{message}</p>}
            <div className="setup-actions">
              {editingDatabase && setup.connection.kind !== 'sqlite' && (
                <button type="button" onClick={() => void run(() => changeSource(null), '')}>
                  断开并忘记密码
                </button>
              )}
              {direct && mode !== 'person' && (
                <button
                  {...settingTarget('testConnection')}
                  type="button"
                  disabled={
                    !desktop ||
                    !password ||
                    !cfg.username.trim() ||
                    !cfg.database.trim() ||
                    !cfg.host.trim() ||
                    !cfg.port
                  }
                  onClick={() => void run(() => testConnection(source, password), '连接成功')}
                >
                  测试连接
                </button>
              )}
              <button
                className="primary"
                type="submit"
                disabled={!person.name.trim() || (mode !== 'person' && direct && !desktop)}
              >
                {working
                  ? '处理中…'
                  : mode === 'person'
                    ? '保存资料'
                    : first
                      ? '进入首页'
                      : '保存并切换'}
              </button>
            </div>
          </div>
        )}
      </fieldset>
    </form>
  )
}
