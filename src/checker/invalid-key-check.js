/**
 * 语言包 key 合法性校验
 * 校验语言包 JSON 内部的 key 段是否符合命名规范（默认仅允许中文、字母、数字，可通过 lang.validateKey 自定义）；
 * 由 json 文件路径拼接出的命名空间前缀不参与校验，仅校验 JSON 内部的 key 段；
 * 可传入指定文件或目录（如 lint-staged 暂存的 json 文件）限定校验范围，不传时校验全部语言包。
 */

import * as fs from 'node:fs'
import * as path from 'node:path'
import { resolveConfig } from '../config.js'
import { getNamespace, flattenKeys, isValidKey } from '../core/key.js'
import { getJsonFiles, getLanguages, toPosix } from '../core/scan.js'

/**
 * 收集目标路径下的 json 文件
 * @param {string[]} targets 目标路径列表（相对项目根或绝对路径）
 * @param {string} root 项目根目录
 * @returns {string[]} json 文件绝对路径列表
 */
function collectTargetFiles(targets, root) {
  const files = new Set()
  for (const target of targets) {
    const absPath = path.resolve(root, target)
    if (!fs.existsSync(absPath)) {
      console.warn(`校验目标不存在: ${absPath}`)
      continue
    }
    if (fs.statSync(absPath).isDirectory()) {
      for (const file of getJsonFiles(absPath)) {
        files.add(file)
      }
      continue
    }
    if (path.extname(absPath) === '.json') {
      files.add(absPath)
    }
  }
  return Array.from(files).sort()
}

/**
 * 校验语言包 key 合法性
 * @param {string | string[]} [scanTargets] 限定校验的文件或目录（相对项目根或绝对路径），为空时校验全部语言包
 * @param {object} [options] 配置覆盖项（见 resolveConfig）
 * @returns {{ success: boolean, invalidKeys: Array<{ lang: string, file: string, key: string }> }} 检测结果
 */
export function invalidKeyCheck(scanTargets, options = {}) {
  const config = resolveConfig(options)
  const startTime = performance.now()
  console.log('[invalid-key-check] 开始检测...')

  const langRoot = path.resolve(config.root, config.langRoot)
  if (!fs.existsSync(langRoot)) {
    console.error(`语言包目录不存在: ${langRoot}`)
    return { success: false, invalidKeys: [] }
  }

  const languages = getLanguages(langRoot)
  if (languages.length === 0) {
    console.error('未找到任何语言包目录')
    return { success: false, invalidKeys: [] }
  }

  /** @type {Map<string, { lang: string, file: string, langDir: string }>} 全部语言包文件（绝对路径 -> 文件信息） */
  const allFiles = new Map()
  /** @type {Set<string>} 命名空间前缀集合 */
  const namespaces = new Set()
  for (const lang of languages) {
    const langDir = path.join(langRoot, lang)
    for (const file of getJsonFiles(langDir)) {
      allFiles.set(path.resolve(file), { lang, file, langDir })
      namespaces.add(getNamespace(file, langDir))
    }
  }

  const resolvedFiles = scanTargets == null || (Array.isArray(scanTargets) && scanTargets.length === 0)
    ? Array.from(allFiles.keys())
    : collectTargetFiles(Array.isArray(scanTargets) ? scanTargets : [scanTargets], config.root)

  /** @type {Array<{ lang: string, file: string, langDir: string }>} 实际参与校验的语言包文件 */
  const targetFiles = []
  for (const file of resolvedFiles) {
    const info = allFiles.get(path.resolve(file))
    if (!info) {
      console.warn(`跳过非语言包文件: ${toPosix(path.relative(config.root, file))}`)
      continue
    }
    targetFiles.push(info)
  }

  const validateKey = config.lang.validateKey || (() => true)
  const invalidKeys = []
  let parseFailed = false

  for (const { lang, file, langDir } of targetFiles) {
    let content
    try {
      content = JSON.parse(fs.readFileSync(file, 'utf-8'))
    }
    catch (error) {
      console.error(`语言包解析失败: ${toPosix(path.relative(config.root, file))}（${error.message}）`)
      parseFailed = true
      continue
    }
    const ns = getNamespace(file, langDir)
    const relFile = toPosix(path.relative(config.root, file))
    for (const key of flattenKeys(content, ns)) {
      if (isValidKey(key, validateKey, namespaces)) continue
      invalidKeys.push({ lang, file: relFile, key })
    }
  }

  invalidKeys.sort((a, b) => a.lang.localeCompare(b.lang) || a.key.localeCompare(b.key))

  console.log(`语言包: ${languages.join(', ')}`)
  console.log(`校验文件: ${targetFiles.length} 个`)
  console.log(`语言包非法key: ${invalidKeys.length} 处`)
  for (const item of invalidKeys) {
    console.error(`  ${item.lang} :: ${item.key}（${item.file}）`)
  }
  console.log(`耗时: ${(performance.now() - startTime).toFixed(2)}ms`)

  return { success: !parseFailed && invalidKeys.length === 0, invalidKeys }
}
