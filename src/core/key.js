/**
 * 语言包 key 解析与合法性校验共享逻辑
 */

import * as path from 'node:path'

/**
 * 根据 json 文件路径推导命名空间前缀
 * @param {string} filePath json 文件完整路径
 * @param {string} langDir 当前语言目录完整路径
 * @returns {string} 命名空间前缀，如 views.system.lang
 */
export function getNamespace(filePath, langDir) {
  const rel = path.relative(langDir, filePath)
  const withoutExt = rel.slice(0, -path.extname(rel).length)
  return withoutExt.split(path.sep).join('.')
}

/**
 * 扁平化 JSON 对象，生成点分 key 集合
 * @param {Record<string, unknown>} obj JSON 对象
 * @param {string} [prefix] 前缀
 * @returns {Set<string>} 扁平化后的 key 集合
 */
export function flattenKeys(obj, prefix = '') {
  const keys = new Set()
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key
    if (value != null && typeof value === 'object' && !Array.isArray(value)) {
      for (const childKey of flattenKeys(value, fullKey)) {
        keys.add(childKey)
      }
      continue
    }
    keys.add(fullKey)
  }
  return keys
}

/**
 * 校验扁平化 key 的合法性
 * 先剥离由 json 文件路径拼接出的命名空间前缀（文件名可能含中划线等字符，不属于 key 本身），
 * 仅对 JSON 内部的 key 段按点分段逐段校验
 * @param {string} key 扁平化 key
 * @param {(segment: string) => boolean} validateKey 单段校验函数
 * @param {Set<string>} namespaces 命名空间前缀集合
 * @returns {boolean} 是否合法
 */
export function isValidKey(key, validateKey, namespaces) {
  const segments = key.split('.')
  let startIndex = 0
  // 从长到短匹配命名空间前缀，命中即跳过这些段
  for (let i = segments.length - 1; i > 0; i--) {
    if (namespaces.has(segments.slice(0, i).join('.'))) {
      startIndex = i
      break
    }
  }
  return segments.slice(startIndex).every(validateKey)
}
