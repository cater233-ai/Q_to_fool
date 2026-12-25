import { useState } from 'react'
import { settingTarget } from '../../dialogs/settingsIndex'
import type { AgentProfile } from '../../contracts/desktop'
import { ask } from '../../services/desktop'
import { useApp } from '../../stores/workspace'
import { configure } from './chat'

export function AgentConfig() {
  const { profile, hasKey, pending } = useApp()
  const [form, set] = useState(profile),
    [key, secret] = useState(''),
    [clear, remove] = useState(false)
  const [status, report] = useState(''),
    [busy, wait] = useState(false)
  async function save(test: boolean) {
    wait(true)
    report('')
    try {
      const saved = await configure(form, key, clear)
      secret('')
      remove(false)
      set(saved)
      if (test) {
        report('已保存，正在发送测试消息…')
        const reply = await ask({
          id: crypto.randomUUID(),
          base: saved.base,
          turn: {
            context: {},
            messages: [{ role: 'user', content: '这是连接测试，请只回复“连接成功”。' }],
          },
        })
        report('已收到模型回复：' + reply.text.slice(0, 90))
      } else report('已保存。点击顶栏 Agent 开始对话。')
    } catch (e) {
      report(String(e))
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <label className="field" {...settingTarget('api')}>
        接口类型
        <select
          value={form.api}
          onChange={(e) => set({ ...form, api: e.target.value as AgentProfile['api'] })}
        >
          <option value="chat/completions">Chat Completions（兼容）</option>
          <option value="responses">OpenAI Responses</option>
        </select>
      </label>
      <label className="field" {...settingTarget('base')}>
        API 地址
        <input
          placeholder="https://example.com/v1"
          value={form.base}
          onChange={(e) => {
            set({ ...form, base: e.target.value })
            secret('')
            remove(false)
          }}
        />
      </label>
      <label className="field" {...settingTarget('model')}>
        模型
        <input
          placeholder="服务商提供的模型名称"
          value={form.model}
          onChange={(e) => set({ ...form, model: e.target.value })}
        />
      </label>
      <label className="field" {...settingTarget('key')}>
        API Key
        <input
          autoComplete="new-password"
          type="password"
          disabled={clear}
          placeholder={
            hasKey === null && profile.base === form.base
              ? '无法读取凭据，请检查凭据管理器'
              : hasKey && profile.base === form.base
                ? '已保存，留空沿用'
                : '可选，仅存入 Windows 凭据管理器'
          }
          value={key}
          onChange={(e) => secret(e.target.value)}
        />
      </label>
      {hasKey && profile.base === form.base && (
        <label className="check">
          <input type="checkbox" checked={clear} onChange={(e) => remove(e.target.checked)} />
          移除此地址的密钥
        </label>
      )}
      <label className="check" {...settingTarget('tools')}>
        <input
          type="checkbox"
          checked={form.tools}
          onChange={(e) => set({ ...form, tools: e.target.checked })}
        />
        允许模型提议操作，执行前逐项确认
      </label>
      <p className="muted">
        使用自定义服务时，消息与勾选的学习数据将发往该地址。不支持工具的服务可关闭操作提议。
      </p>
      <div className="buttons">
        <button
          {...settingTarget('testAgent')}
          disabled={busy || !!Object.keys(pending).length}
          onClick={() => save(true)}
        >
          保存并测试
        </button>
        <button
          className="primary"
          disabled={busy || !!Object.keys(pending).length}
          onClick={() => save(false)}
        >
          保存配置
        </button>
      </div>
      <div role="status" className="status">
        {status}
      </div>
    </>
  )
}
