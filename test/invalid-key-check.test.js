/**
 * invalid-key-check 检测测试
 */

import { describe, it } from 'node:test'
import assert from 'node:assert'
import * as path from 'node:path'
import { fixturePath } from './helpers.js'
import { invalidKeyCheck } from '../src/index.js'

describe('invalid-key-check: 全量校验语言包', () => {
  it('报出各语言包中的非法 key，不误报命名空间与合法 key', () => {
    const root = fixturePath('key-validate')
    const result = invalidKeyCheck(undefined, { root })

    assert.strictEqual(result.success, false)
    const keys = result.invalidKeys.map(item => `${item.lang}:${item.key}`).sort()
    assert.deepStrictEqual(keys, ['en-US:app.操作成功！', 'zh-CN:app.操作成功！'])
    assert.ok(result.invalidKeys.every(item => item.file.endsWith('/app.json')), '非法 key 应定位到具体文件')
  })

  it('无非法 key 时通过', () => {
    const result = invalidKeyCheck(undefined, { root: fixturePath('i18n-t-key') })
    assert.strictEqual(result.success, true)
    assert.strictEqual(result.invalidKeys.length, 0)
  })
})

describe('invalid-key-check: 限定校验文件', () => {
  it('仅校验传入的暂存文件（支持绝对路径）', () => {
    const root = fixturePath('key-validate')
    const target = path.join(root, 'src/locale/lang/zh-CN/app.json')
    const result = invalidKeyCheck([target], { root })

    assert.strictEqual(result.success, false)
    assert.strictEqual(result.invalidKeys.length, 1)
    assert.strictEqual(result.invalidKeys[0].lang, 'zh-CN')
  })

  it('传入非语言包 json 被跳过，不报错', () => {
    const root = fixturePath('key-validate')
    const target = path.join(root, 'package.json')
    const result = invalidKeyCheck([target], { root })

    assert.strictEqual(result.success, true)
    assert.strictEqual(result.invalidKeys.length, 0)
  })
})

describe('invalid-key-check: 配置与异常', () => {
  it('自定义 validateKey 放开后通过', () => {
    const result = invalidKeyCheck(undefined, { root: fixturePath('key-validate'), lang: { validateKey: () => true } })
    assert.strictEqual(result.success, true)
  })

  it('validateKey 传 null 关闭校验', () => {
    const result = invalidKeyCheck(undefined, { root: fixturePath('key-validate'), lang: { validateKey: null } })
    assert.strictEqual(result.success, true)
  })

  it('语言包目录不存在时失败', () => {
    const result = invalidKeyCheck(undefined, { root: fixturePath('clean') })
    assert.strictEqual(result.success, false)
  })

  it('语言包 JSON 解析失败时失败', () => {
    const result = invalidKeyCheck(undefined, { root: fixturePath('invalid-key-broken') })
    assert.strictEqual(result.success, false)
  })
})
