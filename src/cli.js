#!/usr/bin/env node
/**
 * vue-zh-i18n-check CLI 入口
 * 用法：vue-zh-i18n-check [扫描目标...] [--only zh|lang|dup|key[,item...]] [--config 配置文件] [--root 项目根目录]
 * 默认执行 lang-key-check + zh-check（--only 可单独或逗号组合指定），检测未通过时以退出码 1 结束。
 * 配置文件支持 i18n-check.config.mjs / i18n-check.config.js / i18n-check.config.cjs（相对项目根）。
 */

import * as fs from 'node:fs'
import * as path from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

/** 支持的配置文件名（按优先级查找） */
const CONFIG_FILE_NAMES = ['i18n-check.config.mjs', 'i18n-check.config.js', 'i18n-check.config.cjs']

/** --only 支持的检测项 */
const ONLY_VALUES = ['zh', 'lang', 'dup', 'key']

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    only: { type: 'string' },
    config: { type: 'string' },
    root: { type: 'string' }
  }
})

const root = path.resolve(values.root ?? process.cwd())

/**
 * 加载配置文件
 * @returns {Promise<object>} 配置对象，不存在时返回空对象
 */
async function loadConfigFile() {
  const candidates = values.config
    ? [values.config]
    : CONFIG_FILE_NAMES
  for (const name of candidates) {
    const filePath = path.resolve(root, name)
    if (!fs.existsSync(filePath)) continue
    const module = await import(pathToFileURL(filePath).href)
    return module.default ?? {}
  }
  if (values.config) {
    console.error(`配置文件不存在: ${path.resolve(root, values.config)}`)
    process.exit(1)
  }
  return {}
}

const configFile = await loadConfigFile()
const options = { ...configFile, root }
const scanTargets = positionals.length > 0 ? positionals : ['src']

const onlyList = values.only ? values.only.split(',').map(item => item.trim()).filter(Boolean) : []
const invalidOnly = onlyList.filter(item => !ONLY_VALUES.includes(item))
if (invalidOnly.length > 0) {
  console.error(`--only 仅支持 ${ONLY_VALUES.join(' | ')}（可用逗号组合），收到: ${invalidOnly.join(', ')}`)
  process.exit(1)
}
const runOnly = new Set(onlyList)

let success = true
try {
  if (runOnly.size === 0 || runOnly.has('lang')) {
    const { langKeyCheck } = await import('./checker/lang-key-check.js')
    success = langKeyCheck(scanTargets, options).success && success
  }
  if (runOnly.size === 0 || runOnly.has('zh')) {
    const { zhCheck } = await import('./checker/zh-check.js')
    success = zhCheck(scanTargets, options).success && success
  }
  if (runOnly.has('dup')) {
    const { dupKeyCheck } = await import('./checker/dup-key-check.js')
    success = dupKeyCheck(options).success && success
  }
  if (runOnly.has('key')) {
    const { invalidKeyCheck } = await import('./checker/invalid-key-check.js')
    success = invalidKeyCheck(positionals, options).success && success
  }
}
catch (error) {
  console.error(error)
  success = false
}

if (!success) {
  process.exit(1)
}
