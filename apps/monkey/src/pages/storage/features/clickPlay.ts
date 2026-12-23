import type { StorageItemFeature, StorageItemInfo } from '@/types/storage'
import { GM_openInTab } from '$'
import { getDefaultVideoPlayer } from '@/utils/userSettings'
import { playVideoWithFeedback } from '@/utils/videoPlayer'
import { buildNativePlayerUrl, isDoubleClick } from './clickPlay.util'

/** 已绑定的处理器 */
interface BoundHandlers {
  /** 单击目标 */
  clickTargets: HTMLElement[]
  /** 单击处理 */
  handleClick: (event: Event) => void
  /** 双击处理 */
  handleDblClick: (event: Event) => void
  /** 中键处理 */
  handleAuxClick: (event: MouseEvent) => void
}

/**
 * 点击播放
 * @description 视频文件单击文件名/图标使用用户设置的默认播放器；
 * 双击沿用首次单击的播放结果（此处仅阻止原生双击打开）；
 * 中键打开新版原生播放页
 */
export class ClickPlayFeature implements StorageItemFeature {
  /** 已绑定的项 */
  private boundItems = new Set<HTMLElement>()
  /** 各项目的处理器 */
  private handlers = new Map<HTMLElement, BoundHandlers>()

  apply(info: StorageItemInfo): void {
    if (!info.isVideo || !info.file || this.boundItems.has(info.itemNode)) {
      return
    }
    const pickCode = info.file.pc
    if (!pickCode) {
      return
    }
    this.boundItems.add(info.itemNode)

    const clickTargets = [
      info.itemNode.querySelector<HTMLElement>('.file-name-responsive'),
      info.itemNode.querySelector<HTMLElement>('img[src*="/icons/types/"]'),
    ].filter((node): node is HTMLElement => node !== null)

    let lastClickTime = 0
    const handleClick = (event: Event) => {
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
      /** 双击的第二次 click 忽略 */
      const now = Date.now()
      if (isDoubleClick(lastClickTime, now)) {
        return
      }
      lastClickTime = now
      void playVideoWithFeedback({
        pickCode,
        player: getDefaultVideoPlayer(),
        officialUrl: buildNativePlayerUrl(pickCode),
      })
    }

    /** 双击：阻止原生双击打开（首次 click 已触发 115Kit 播放） */
    const handleDblClick = (event: Event) => {
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
    }

    /** 中键：打开新版原生播放页（与旧版「中键 115 播放」对齐） */
    const handleAuxClick = (event: MouseEvent) => {
      if (event.button !== 1) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
      GM_openInTab(buildNativePlayerUrl(pickCode), { active: true })
    }

    for (const target of clickTargets) {
      target.addEventListener('click', handleClick, true)
    }
    info.itemNode.addEventListener('dblclick', handleDblClick, true)
    info.itemNode.addEventListener('auxclick', handleAuxClick)

    this.handlers.set(info.itemNode, {
      clickTargets,
      handleClick,
      handleDblClick,
      handleAuxClick,
    })
  }

  destroy(info: StorageItemInfo): void {
    const bound = this.handlers.get(info.itemNode)
    if (bound) {
      for (const target of bound.clickTargets) {
        target.removeEventListener('click', bound.handleClick, true)
      }
      info.itemNode.removeEventListener('dblclick', bound.handleDblClick, true)
      info.itemNode.removeEventListener('auxclick', bound.handleAuxClick)
      this.handlers.delete(info.itemNode)
    }
    this.boundItems.delete(info.itemNode)
  }
}
