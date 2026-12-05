import type { PlayVideoOptions, VideoPlayerDependencies } from '@/utils/videoPlayer.core'
import { GM_openInTab } from '$'
import { drive115 } from '@/utils/drive115'
import { goToPlayer } from '@/utils/route'
import { showToast } from '@/utils/toast'
import { dispatchVideo } from '@/utils/videoPlayer.core'

export type {
  PlayVideoOptions,
  PotPlayerProtocolMetadata,
  VideoPlayer,
  VideoPlayerDependencies,
} from '@/utils/videoPlayer.core'
export {
  buildPotPlayerProtocolUrl,
  DEFAULT_VIDEO_PLAYER,
  encodeBase64Url,
  isVideoPlayer,
  normalizeVideoPlayer,
  POTPLAYER_PAYLOAD_VERSION,
  POTPLAYER_PROTOCOL,
  POTPLAYER_PROTOCOL_MAX_LENGTH,
  resolveEffectiveVideoPlayer,
  VIDEO_PLAYER_OPTIONS,
} from '@/utils/videoPlayer.core'

/** 播放提示替换标识 */
export const VIDEO_PLAYER_TOAST_KEY = 'video-player'

/**
 * 在用户点击同步阶段创建协议启动提示
 * @description 下载直链需要异步请求，完成时 Chromium 的瞬时用户激活可能已失效；
 * 获取成功后保留一个显式按钮，让用户可通过新的手势启动外部协议。
 */
function createPotPlayerLauncher(): HTMLElement {
  const launcher = document.createElement('div')
  launcher.role = 'dialog'
  launcher.ariaLabel = '打开 PotPlayer'
  launcher.style.cssText
    = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.35);'

  const panel = document.createElement('div')
  panel.style.cssText
    = 'min-width:320px;max-width:90vw;padding:24px;border-radius:12px;background:#fff;color:#111;box-shadow:0 20px 40px rgba(0,0,0,.25);font:14px/1.5 system-ui,sans-serif;text-align:center;'
  panel.textContent = '正在获取原始视频地址，请稍候…'
  launcher.append(panel)
  document.body.append(launcher)
  return launcher
}

/** 默认播放依赖 */
function getDefaultDependencies(launcher: HTMLElement | null): VideoPlayerDependencies {
  return {
    getDownloadUrl: pickCode => drive115.getFileDownloadUrl(pickCode),
    getUserAgent: () => navigator.userAgent,
    openMaster: pickCode => goToPlayer({ pickCode }, true),
    openOfficial: url => GM_openInTab(url, { active: true }),
    openProtocol: (url) => {
      if (launcher?.isConnected) {
        const panel = document.createElement('div')
        panel.style.cssText
          = 'min-width:320px;max-width:90vw;padding:24px;border-radius:12px;background:#fff;color:#111;box-shadow:0 20px 40px rgba(0,0,0,.25);font:14px/1.5 system-ui,sans-serif;text-align:center;'

        const hint = document.createElement('p')
        hint.textContent = '若 PotPlayer 未自动启动，请点击下方按钮。'

        const openButton = document.createElement('button')
        openButton.type = 'button'
        openButton.textContent = '打开 PotPlayer'
        openButton.style.cssText
          = 'margin-top:12px;padding:10px 18px;border:0;border-radius:8px;background:#2563eb;color:#fff;cursor:pointer;font-size:14px;'
        openButton.addEventListener('click', () => {
          window.location.assign(url)
          setTimeout(() => launcher.remove(), 1500)
        })

        const cancelButton = document.createElement('button')
        cancelButton.type = 'button'
        cancelButton.textContent = '取消'
        cancelButton.style.cssText
          = 'margin:12px 0 0 8px;padding:10px 18px;border:1px solid #d1d5db;border-radius:8px;background:#fff;color:#374151;cursor:pointer;font-size:14px;'
        cancelButton.addEventListener('click', () => launcher.remove())

        panel.append(hint, openButton, cancelButton)
        launcher.replaceChildren(panel)
        window.location.assign(url)
        return
      }
      window.location.assign(url)
    },
  }
}

/** 使用指定播放器播放视频 */
export async function playVideo(options: PlayVideoOptions): Promise<void> {
  const launcher = options.player === 'potplayer'
    ? createPotPlayerLauncher()
    : null
  try {
    await dispatchVideo(options, getDefaultDependencies(launcher))
  }
  catch (error) {
    launcher?.remove()
    throw error
  }
}

/** 播放视频并显示不包含敏感直链的反馈 */
export async function playVideoWithFeedback(
  options: PlayVideoOptions,
): Promise<void> {
  try {
    await playVideo(options)
    if (options.player === 'potplayer') {
      showToast(
        '已请求打开 PotPlayer；无法播放时请重新运行最新版 PotPlayer 处理器安装器',
        'info',
        { duration: 6000, replaceKey: VIDEO_PLAYER_TOAST_KEY },
      )
    }
  }
  catch {
    showToast('获取原始视频地址失败，请稍后重试', 'warning', {
      duration: 4000,
      replaceKey: VIDEO_PLAYER_TOAST_KEY,
    })
  }
}
