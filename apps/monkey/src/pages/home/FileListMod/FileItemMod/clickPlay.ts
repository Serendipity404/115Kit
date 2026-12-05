import { GM_openInTab } from '$'
import { VOD_URL_115 } from '@/constants/115'
import { IvType } from '@/pages/home/types'
import { getDefaultVideoPlayer } from '@/utils/userSettings'
import { playVideoWithFeedback } from '@/utils/videoPlayer'
import { FileItemModBase } from './base'

/**
 * FileItemMod 点击播放
 */
export class FileItemModClickPlay extends FileItemModBase {
  /** 上次单击时间，用于避免双击重复打开 */
  private lastClickTime = 0

  /** 文件名节点 */
  get fileNameNode() {
    return (
      this.itemNode.querySelector('.file-thumb')
      ?? this.itemNode.querySelector('.file-name .name')
    )
  }

  /** 当前视频的 115 原生播放地址 */
  get officialUrl() {
    return new URL(
      `/?pickcode=${this.itemInfo.attributes.pick_code}&share_id=0`,
      VOD_URL_115,
    ).href
  }

  /** 加载 */
  onLoad() {
    // 如果文件不是视频，则不进行操作
    if (this.itemInfo.attributes.iv !== IvType.Yes) {
      return
    }

    // 点击文件名使用默认播放器
    this.fileNameNode?.addEventListener(
      'click',
      this.handleClickPlayer,
      true,
    )

    // 双击只阻止原生行为，首次 click 已使用默认播放器
    this.itemNode.addEventListener('dblclick', this.handleDoubleClick)

    // 中键文件115播放
    this.itemNode.addEventListener('auxclick', this.handleAuxclick)
  }

  /** 销毁 */
  onDestroy() {
    this.fileNameNode?.removeEventListener(
      'click',
      this.handleClickPlayer,
      true,
    )
    this.itemNode.removeEventListener('dblclick', this.handleDoubleClick)
    this.itemNode.removeEventListener('auxclick', this.handleAuxclick)
  }

  /** 中键文件115播放 */
  private readonly handleAuxclick = (event: MouseEvent) => {
    if (event.button === 1) {
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
      GM_openInTab(this.officialUrl, { active: true })
    }
  }

  /** 双击仅阻止 115 原生行为 */
  private readonly handleDoubleClick = (event: Event) => {
    event.preventDefault()
    event.stopPropagation()
    event.stopImmediatePropagation()
  }

  /** 点击文件名使用默认播放器 */
  private readonly handleClickPlayer = (event: Event) => {
    event.preventDefault()
    event.stopPropagation()
    event.stopImmediatePropagation()
    const now = Date.now()
    if (now - this.lastClickTime < 400) {
      return
    }
    this.lastClickTime = now
    void playVideoWithFeedback({
      pickCode: this.itemInfo.attributes.pick_code,
      player: getDefaultVideoPlayer(),
      officialUrl: this.officialUrl,
    })
  }
}
