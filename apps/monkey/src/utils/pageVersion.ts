/**
 * 新版 115 页面路径前缀
 * @description 新版页面为 Next.js 应用，路径以 /storage、/players 开头
 */
const NEW_PAGE_PATH_PREFIXES = ['/storage', '/players'] as const

/**
 * 是否是新版 115 页面
 * @description 旧版页面为 `115.com/?cid=...&mode=wangpan`（文件列表在 iframe 内），
 * 新版页面为 `115.com/storage/*`、`115.com/players/*`
 */
export function isNewPage(url = window.location.href): boolean {
  try {
    const { pathname } = new URL(url)
    return NEW_PAGE_PATH_PREFIXES.some(prefix => pathname.startsWith(prefix))
  }
  catch {
    return false
  }
}

/**
 * 从新版页面 URL 中解析目录 id
 * @param url 页面地址，默认当前地址
 * @returns 目录 id，缺省返回 '0'（根目录）
 */
export function getStorageCid(url = window.location.href): string {
  try {
    const { pathname, searchParams } = new URL(url)
    // 仅网盘文件列表页解析 cid，其它 storage 页面（云下载等）返回根目录
    if (!pathname.endsWith('/allfiles')) {
      return '0'
    }
    return searchParams.get('cid') ?? '0'
  }
  catch {
    return '0'
  }
}

/**
 * 解析新版原生播放页的 pick_code
 * @description URL 形如 /players/video/<pick_code>?name=xxx&fid=xxx
 * @returns pick_code，解析失败返回 null
 */
export function getPlayersVideoPickCode(url = window.location.href): string | null {
  try {
    const { pathname } = new URL(url)
    const match = pathname.match(/^\/players\/video\/([^/]+)/)
    return match?.[1] ?? null
  }
  catch {
    return null
  }
}

/**
 * 解析新版原生播放页的文件名
 * @returns 文件名（query 中的 name 字段），缺省返回 null
 */
export function getPlayersVideoName(url = window.location.href): string | null {
  try {
    const { searchParams } = new URL(url)
    return searchParams.get('name')
  }
  catch {
    return null
  }
}
