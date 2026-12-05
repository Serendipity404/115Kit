import type { DownloadResult } from '@/utils/drive115/core'

/** 可选的视频播放器 */
export type VideoPlayer = 'potplayer' | 'official' | 'master'

/** 视频播放器选项 */
export const VIDEO_PLAYER_OPTIONS = [
  { value: 'potplayer', label: 'PotPlayer' },
  { value: 'official', label: '115 原生' },
  { value: 'master', label: '115Master' },
] as const satisfies ReadonlyArray<Readonly<{
  value: VideoPlayer
  label: string
}>>

/** 默认视频播放器 */
export const DEFAULT_VIDEO_PLAYER: VideoPlayer = 'master'

/** 115Master 的 PotPlayer 自定义协议 */
export const POTPLAYER_PROTOCOL = 'master115-potplayer:'

/** PotPlayer 协议 payload 版本 */
export const POTPLAYER_PAYLOAD_VERSION = 2

/** PotPlayer 协议最大长度，需同时满足浏览器与 Windows 命令行限制 */
export const POTPLAYER_PROTOCOL_MAX_LENGTH = 16_384

const POTPLAYER_VIDEO_URL_MAX_LENGTH = 8_192
const POTPLAYER_USER_AGENT_MAX_LENGTH = 1_024
const POTPLAYER_COOKIE_NAME_MAX_LENGTH = 128
const POTPLAYER_COOKIE_VALUE_MAX_LENGTH = 2_048
const HTTP_HEADER_TOKEN_PATTERN = /^[!#$%&'*+\-.^`|~\w]+$/u
const HTTP_HEADER_VALUE_PATTERN = /^[\u0020-\u007E]+$/u

/** 传给 Windows PotPlayer handler 的鉴权元数据 */
export type PotPlayerProtocolMetadata = Readonly<{
  version: typeof POTPLAYER_PAYLOAD_VERSION
  userAgent: string
  authCookie?: Readonly<{
    name: string
    value: string
  }>
}>

/** 播放参数 */
export type PlayVideoOptions = Readonly<{
  /** 文件提取码 */
  pickCode: string
  /** 目标播放器 */
  player: VideoPlayer
  /** 当前页面对应的 115 原生播放器地址 */
  officialUrl: string
}>

/** 播放依赖 */
export type VideoPlayerDependencies = Readonly<{
  getDownloadUrl: (pickCode: string) => Promise<DownloadResult>
  getUserAgent: () => string
  openMaster: (pickCode: string) => void
  openOfficial: (url: string) => void
  openProtocol: (url: string) => void
}>

/** 判断播放器设置值是否合法 */
export function isVideoPlayer(value: string | undefined): value is VideoPlayer {
  return VIDEO_PLAYER_OPTIONS.some(option => option.value === value)
}

/** 规范化播放器设置，旧设置或异常值回退到 115Master */
export function normalizeVideoPlayer(value: string | undefined): VideoPlayer {
  return isVideoPlayer(value) ? value : DEFAULT_VIDEO_PLAYER
}

/** 在当前平台不支持 PotPlayer 时回退到默认播放器，但不修改持久化偏好 */
export function resolveEffectiveVideoPlayer(
  player: VideoPlayer,
  potPlayerSupported: boolean,
): VideoPlayer {
  return player === 'potplayer' && !potPlayerSupported
    ? DEFAULT_VIDEO_PLAYER
    : player
}

/** 将 UTF-8 文本编码为不带 padding 的 Base64URL */
export function encodeBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value)
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary)
    .replace(/\+/gu, '-')
    .replace(/\//gu, '_')
    .replace(/=+$/u, '')
}

/** 校验 HTTP header 值，避免 CRLF 注入和异常超长 payload */
function assertHeaderValue(value: string, maxLength: number, label: string): void {
  if (
    value.length === 0
    || value.length > maxLength
    || !HTTP_HEADER_VALUE_PATTERN.test(value)
  ) {
    throw new Error(`无法打开 PotPlayer：${label} 无效`)
  }
}

/**
 * 构造 PotPlayer 协议地址
 * @throws 非 HTTP(S) 地址和不安全的 header 元数据会被拒绝
 */
export function buildPotPlayerProtocolUrl(
  download: DownloadResult,
  userAgent: string,
): string {
  let parsed: URL
  try {
    parsed = new URL(download.url.url)
  }
  catch {
    throw new Error('无法打开 PotPlayer：视频地址无效')
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('无法打开 PotPlayer：仅支持 HTTP/HTTPS 视频地址')
  }
  if (parsed.href.length > POTPLAYER_VIDEO_URL_MAX_LENGTH) {
    throw new Error('无法打开 PotPlayer：视频地址过长')
  }

  assertHeaderValue(userAgent, POTPLAYER_USER_AGENT_MAX_LENGTH, 'User-Agent')

  const authCookie = download.url.auth_cookie
  if (authCookie) {
    if (parsed.protocol !== 'https:') {
      throw new Error('无法打开 PotPlayer：认证播放仅支持 HTTPS')
    }
    if (
      authCookie.name.length === 0
      || authCookie.name.length > POTPLAYER_COOKIE_NAME_MAX_LENGTH
      || !HTTP_HEADER_TOKEN_PATTERN.test(authCookie.name)
    ) {
      throw new Error('无法打开 PotPlayer：认证 Cookie 无效')
    }
    assertHeaderValue(
      authCookie.value,
      POTPLAYER_COOKIE_VALUE_MAX_LENGTH,
      '认证 Cookie',
    )
    if (authCookie.value.includes(';')) {
      throw new Error('无法打开 PotPlayer：认证 Cookie 无效')
    }
  }

  const metadata: PotPlayerProtocolMetadata = {
    version: POTPLAYER_PAYLOAD_VERSION,
    userAgent,
    ...(authCookie
      ? { authCookie: { name: authCookie.name, value: authCookie.value } }
      : {}),
  }
  const protocolUrl = `${POTPLAYER_PROTOCOL}//play?url=${encodeBase64Url(parsed.href)}&meta=${encodeBase64Url(JSON.stringify(metadata))}`
  if (protocolUrl.length > POTPLAYER_PROTOCOL_MAX_LENGTH) {
    throw new Error('无法打开 PotPlayer：播放参数过长')
  }
  return protocolUrl
}

/** 使用注入的依赖分发视频播放器 */
export async function dispatchVideo(
  options: PlayVideoOptions,
  dependencies: VideoPlayerDependencies,
): Promise<void> {
  if (!options.pickCode) {
    throw new Error('无法播放：缺少文件提取码')
  }

  switch (options.player) {
    case 'master':
      dependencies.openMaster(options.pickCode)
      return
    case 'official':
      dependencies.openOfficial(options.officialUrl)
      return
    case 'potplayer': {
      const download = await dependencies.getDownloadUrl(options.pickCode)
      dependencies.openProtocol(
        buildPotPlayerProtocolUrl(download, dependencies.getUserAgent()),
      )
    }
  }
}
