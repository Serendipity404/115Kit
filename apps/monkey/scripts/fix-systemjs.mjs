/**
 * 115Kit SystemJS 加固脚本
 * @description vite-plugin-monkey 的 SystemJS 输出引用全局 `System`，在 115 新页（Next.js）
 * 上运行时 SystemJS 的 baseURL 可能被页面运行时污染（指向 _next/static/chunks/app/），
 * 导致相对模块名解析失败（SystemJS Error#3）。
 *
 * 本脚本在构建后处理 dist/115kit.user.js：
 * 在 bundle 之前插入一段代码，用裸标识符 `System`（与 bundle 一致的作用域解析方式）
 * 固定 SystemJS baseURL，保证注册与导入使用同一基准，避免相对模块解析漂移。
 *
 * 注意：不能对 bundle 做闭包遮蔽/删除全局 —— Violentmonkey 的注入上下文中
 * `System` 可能不在 globalThis 上，遮蔽会导致脚本整体失效。
 */
import { Buffer } from 'node:buffer'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

/** dist 目录 */
const DIST_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../dist')
/** userscript 输出文件 */
const FILE = resolve(DIST_DIR, '115kit.user.js')
const LICENSE_FILES = ['../../../LICENSE', '../../../LICENSES/MIT.txt']
const THIRD_PARTY_DIR = new URL('../../../LICENSES/third-party/', import.meta.url)

/** 加固标记（用于幂等判断） */
export const FIX_MARKER = '115Kit SystemJS 加固'

/** 前置加固代码 */
export const FIX_PRELUDE = `;(function () {
  // ${FIX_MARKER}：固定 SystemJS baseURL，避免被页面运行时污染导致相对模块解析失败
  if (typeof System !== 'undefined') System = new System.constructor();
  var __sys = typeof System !== 'undefined' ? System : void 0;
  try {
    if (__sys && typeof __sys.config === 'function') {
      __sys.config({ baseURL: (location.origin || location.protocol + '//' + location.host) + '/' });
    }
  } catch (e) {}
})();
`

/**
 * 对 userscript 源码进行 SystemJS 加固
 * @param code userscript 源码（头部注释 + bundle）
 * @returns 加固后的源码
 */
export function wrapSystemJS(code) {
  // 若已处理过则原样返回（幂等）
  if (code.includes(FIX_MARKER)) {
    return code
  }

  const lines = code.split('\n')

  /** 找到第一个非注释、非空行（bundle 代码起点） */
  let insertIdx = -1
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim()
    if (trimmed === '' || trimmed.startsWith('//')) {
      continue
    }
    insertIdx = i
    break
  }

  if (insertIdx === -1) {
    throw new Error('未找到 bundle 代码起点')
  }

  lines.splice(insertIdx, 0, ...FIX_PRELUDE.split('\n'))
  return lines.join('\n')
}

/**
 * 主函数（仅直接执行时运行）
 */
function main() {
  const code = readFileSync(FILE, 'utf-8')
  const wrapped = wrapSystemJS(code)
  const thirdPartyFiles = readdirSync(THIRD_PARTY_DIR).filter(name => name.endsWith('.txt') && name !== 'NOTICE.txt').sort()
  const licenseFiles = [
    ...LICENSE_FILES.map(path => new URL(path, import.meta.url)),
    new URL('NOTICE.txt', THIRD_PARTY_DIR),
    ...thirdPartyFiles.map(name => new URL(name, THIRD_PARTY_DIR)),
  ]
  const licenses = licenseFiles.map((path) => {
    const text = readFileSync(path, 'utf-8').trimEnd()
    return text.split(/\r?\n/).map(line => line ? `// ${line}` : '//').join('\n')
  }).join('\n//\n')
  const licenseBlock = `\n${licenses}\n`
  const withLicenses = wrapped.includes(licenseBlock) ? wrapped : wrapped + licenseBlock
  if (Buffer.byteLength(withLicenses) > 2000000) {
    throw new Error('115kit.user.js 超出 Greasy Fork 的 2 MB 上限')
  }
  if (withLicenses !== code) {
    writeFileSync(FILE, withLicenses)
    console.log(`[fix-systemjs] 已处理 ${FILE}`)
  }
}

/** 直接执行时才运行 main（被测试 import 时不运行） */
const isMain = process.argv[1]
  && fileURLToPath(import.meta.url) === resolve(process.argv[1])
if (isMain) {
  main()
}
