import type {
  PotPlayerProtocolMetadata,
  VideoPlayerDependencies,
} from '@/utils/videoPlayer.core'
import { describe, expect, it, vi } from 'vitest'
import {
  buildPotPlayerProtocolUrl,
  DEFAULT_VIDEO_PLAYER,
  dispatchVideo,
  normalizeVideoPlayer,
  POTPLAYER_PAYLOAD_VERSION,
  POTPLAYER_PROTOCOL,
  POTPLAYER_PROTOCOL_MAX_LENGTH,
  resolveEffectiveVideoPlayer,
} from '@/utils/videoPlayer.core'

function decodeBase64Url(encoded: string): string {
  const base64 = encoded.replace(/-/gu, '+').replace(/_/gu, '/')
    + '='.repeat((4 - (encoded.length % 4)) % 4)
  const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

function decodeProtocolUrl(protocolUrl: string): {
  metadata: PotPlayerProtocolMetadata
  videoUrl: string
} {
  const parsed = new URL(protocolUrl)
  const encodedUrl = parsed.searchParams.get('url') ?? ''
  const encodedMetadata = parsed.searchParams.get('meta') ?? ''
  return {
    metadata: JSON.parse(
      decodeBase64Url(encodedMetadata),
    ) as PotPlayerProtocolMetadata,
    videoUrl: decodeBase64Url(encodedUrl),
  }
}

function createDependencies(): VideoPlayerDependencies {
  return {
    getDownloadUrl: vi.fn(async () => ({
      url: {
        auth_cookie: {
          expire: '1800000000',
          name: '115Auth',
          path: '/',
          value: 'cookie-secret',
        },
        url: 'https://cdn.example.com/video.mp4?token=url-secret',
      },
    })),
    getUserAgent: vi.fn(() => 'Browser-UA/130.0'),
    openMaster: vi.fn(),
    openOfficial: vi.fn(),
    openProtocol: vi.fn(),
  }
}

describe('videoPlayer', () => {
  it('规范化默认播放器并兼容旧设置', () => {
    expect(normalizeVideoPlayer('potplayer')).toBe('potplayer')
    expect(normalizeVideoPlayer('official')).toBe('official')
    expect(normalizeVideoPlayer('master')).toBe('master')
    expect(normalizeVideoPlayer('mpv')).toBe(DEFAULT_VIDEO_PLAYER)
    expect(normalizeVideoPlayer(undefined)).toBe(DEFAULT_VIDEO_PLAYER)
    expect(resolveEffectiveVideoPlayer('potplayer', false)).toBe('master')
    expect(resolveEffectiveVideoPlayer('potplayer', true)).toBe('potplayer')
    expect(resolveEffectiveVideoPlayer('official', false)).toBe('official')
  })

  it('potPlayer 协议安全往返 URL、User-Agent 和认证 Cookie', () => {
    const source
      = 'https://cdn.example.com/中文 视频.mp4?token=url-secret&name=A%26B#片段'
    const protocolUrl = buildPotPlayerProtocolUrl({
      url: {
        auth_cookie: {
          expire: '1800000000',
          name: '115Auth',
          path: '/',
          value: 'cookie-secret',
        },
        url: source,
      },
    }, 'Browser-UA/130.0 diagnostic-secret')

    expect(protocolUrl.startsWith(`${POTPLAYER_PROTOCOL}//play?url=`)).toBe(true)
    expect(new URL(protocolUrl).protocol).toBe(POTPLAYER_PROTOCOL)
    expect(protocolUrl.length).toBeLessThanOrEqual(POTPLAYER_PROTOCOL_MAX_LENGTH)
    expect(protocolUrl).not.toContain('url-secret')
    expect(protocolUrl).not.toContain('cookie-secret')
    expect(protocolUrl).not.toContain('diagnostic-secret')
    expect(decodeProtocolUrl(protocolUrl)).toEqual({
      metadata: {
        version: POTPLAYER_PAYLOAD_VERSION,
        userAgent: 'Browser-UA/130.0 diagnostic-secret',
        authCookie: {
          name: '115Auth',
          value: 'cookie-secret',
        },
      },
      videoUrl: new URL(source).href,
    })
  })

  it('未返回认证 Cookie 时仍携带浏览器 User-Agent', () => {
    const protocolUrl = buildPotPlayerProtocolUrl({
      url: { url: 'https://cdn.example.com/video.mp4' },
    }, 'Browser-UA/130.0')

    expect(decodeProtocolUrl(protocolUrl)).toEqual({
      metadata: {
        version: POTPLAYER_PAYLOAD_VERSION,
        userAgent: 'Browser-UA/130.0',
      },
      videoUrl: 'https://cdn.example.com/video.mp4',
    })
  })

  it('拒绝非法地址及不安全的 header 元数据', () => {
    expect(() => buildPotPlayerProtocolUrl({
      url: { url: 'not-a-url' },
    }, 'Browser-UA')).toThrow('视频地址无效')
    expect(() => buildPotPlayerProtocolUrl({
      url: { url: 'file:///C:/private.mp4' },
    }, 'Browser-UA')).toThrow('仅支持 HTTP/HTTPS')
    expect(() => buildPotPlayerProtocolUrl({
      url: { url: 'https://cdn.example.com/video.mp4' },
    }, 'Browser-UA\r\nInjected: value')).toThrow('User-Agent 无效')
    expect(() => buildPotPlayerProtocolUrl({
      url: {
        auth_cookie: {
          expire: '',
          name: 'Auth',
          path: '/',
          value: 'secret',
        },
        url: 'http://cdn.example.com/video.mp4',
      },
    }, 'Browser-UA')).toThrow('认证播放仅支持 HTTPS')
    expect(() => buildPotPlayerProtocolUrl({
      url: {
        auth_cookie: {
          expire: '',
          name: 'bad cookie name',
          path: '/',
          value: 'secret',
        },
        url: 'https://cdn.example.com/video.mp4',
      },
    }, 'Browser-UA')).toThrow('认证 Cookie 无效')
    expect(() => buildPotPlayerProtocolUrl({
      url: {
        auth_cookie: {
          expire: '',
          name: 'Auth',
          path: '/',
          value: 'secret;Injected=value',
        },
        url: 'https://cdn.example.com/video.mp4',
      },
    }, 'Browser-UA')).toThrow('认证 Cookie 无效')
  })

  it('分发到 115Master 播放器', async () => {
    const dependencies = createDependencies()
    await dispatchVideo({
      pickCode: 'master-pick-code',
      player: 'master',
      officialUrl: 'https://115.com/players/video/master-pick-code',
    }, dependencies)

    expect(dependencies.openMaster).toHaveBeenCalledWith('master-pick-code')
    expect(dependencies.getDownloadUrl).not.toHaveBeenCalled()
    expect(dependencies.getUserAgent).not.toHaveBeenCalled()
  })

  it('分发到 115 原生播放器', async () => {
    const dependencies = createDependencies()
    const officialUrl = 'https://115.com/players/video/official-pick-code'
    await dispatchVideo({
      pickCode: 'official-pick-code',
      player: 'official',
      officialUrl,
    }, dependencies)

    expect(dependencies.openOfficial).toHaveBeenCalledWith(officialUrl)
    expect(dependencies.getDownloadUrl).not.toHaveBeenCalled()
    expect(dependencies.getUserAgent).not.toHaveBeenCalled()
  })

  it('获取原始直链后把鉴权元数据分发到 PotPlayer 协议', async () => {
    const dependencies = createDependencies()
    await dispatchVideo({
      pickCode: 'potplayer-pick-code',
      player: 'potplayer',
      officialUrl: 'https://115.com/players/video/potplayer-pick-code',
    }, dependencies)

    expect(dependencies.getDownloadUrl).toHaveBeenCalledWith(
      'potplayer-pick-code',
    )
    expect(dependencies.getUserAgent).toHaveBeenCalledOnce()
    const protocolUrl = vi.mocked(dependencies.openProtocol).mock.calls[0]?.[0]
    expect(protocolUrl).toBeTruthy()
    expect(decodeProtocolUrl(protocolUrl ?? '')).toEqual({
      metadata: {
        version: POTPLAYER_PAYLOAD_VERSION,
        userAgent: 'Browser-UA/130.0',
        authCookie: {
          name: '115Auth',
          value: 'cookie-secret',
        },
      },
      videoUrl: 'https://cdn.example.com/video.mp4?token=url-secret',
    })
  })

  it('缺少 pickCode 时不调用任何播放器', async () => {
    const dependencies = createDependencies()
    await expect(dispatchVideo({
      pickCode: '',
      player: 'potplayer',
      officialUrl: '',
    }, dependencies)).rejects.toThrow('缺少文件提取码')

    expect(dependencies.getDownloadUrl).not.toHaveBeenCalled()
    expect(dependencies.getUserAgent).not.toHaveBeenCalled()
    expect(dependencies.openProtocol).not.toHaveBeenCalled()
  })
})
