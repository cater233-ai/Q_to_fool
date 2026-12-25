import test from 'node:test'
import assert from 'node:assert/strict'
import { searchSettings } from '../src/dialogs/settingsIndex.ts'

test('设置搜索可按别名、分类和多个关键词定位，优先匹配完整名称', () => {
  assert.equal(searchSettings('昵称')[0].page, 'account')
  assert.equal(searchSettings('账户 头像')[0].id, 'avatar')
  assert.equal(searchSettings('深色')[0].id, 'theme')
  assert.equal(searchSettings(' AGENT  ａｐｉ Key ')[0].id, 'key')
  assert.equal(searchSettings('api地址')[0].id, 'base')
  assert.equal(searchSettings('Ctrl F')[0].id, 'find')
  assert.equal(searchSettings('数据库 密码')[0].id, 'password')
  assert.equal(searchSettings('端口')[0].fallback, 'dbType')
  assert.equal(searchSettings('服务端地址')[0].fallback, 'service')
})
test('设置搜索不会把空白、未匹配的词或正则特殊字符当成全部结果', () => {
  for (const query of ['  ', '尚未实现', '.*', '[']) assert.deepEqual(searchSettings(query), [])
})
