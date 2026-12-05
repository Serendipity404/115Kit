import type { StorageItemFeature, StorageItemInfo } from '@/types/storage'
import { isWindows } from '@/utils/platform'
import { playVideoWithFeedback } from '@/utils/videoPlayer'
import { buildNativePlayerUrl } from './clickPlay.util'

/**
 * PotPlayer 播放按钮
 * @description 在新版视频文件的悬停操作栏中追加 PotPlayer 原始视频播放入口
 */
export class PotPlayerFeature implements StorageItemFeature {
  /** 已绑定按钮的项 */
  private boundItems = new Set<HTMLElement>()

  apply(info: StorageItemInfo): void {
    if (
      !isWindows
      || !info.isVideo
      || !info.file?.pc
      || this.boundItems.has(info.itemNode)
    ) {
      return
    }
    this.boundItems.add(info.itemNode)

    const bar = this.getActionBar(info.itemNode)
    if (!bar) {
      this.boundItems.delete(info.itemNode)
      return
    }

    const wrapper = document.createElement('div')
    wrapper.className = 'relative flex items-center'
    wrapper.dataset.menuAction = 'potplayer_play'
    wrapper.dataset.menuLabel = 'PotPlayer播放'

    const button = document.createElement('button')
    button.type = 'button'
    button.className
      = 'group/operation-button flex items-center [&>*+*]:ml-[3px] px-3 py-px text-xs hover:bg-[#F7F9FA] text-theme transition-colors cursor-pointer'
    button.title = '使用 PotPlayer 播放原始视频'
    button.innerHTML
      = '<span style="font-size:12px;font-weight:500;">PotPlayer</span>'
    button.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
      const pickCode = info.file?.pc
      if (pickCode) {
        void playVideoWithFeedback({
          pickCode,
          player: 'potplayer',
          officialUrl: buildNativePlayerUrl(pickCode),
        })
      }
    })

    const divider = document.createElement('div')
    divider.className
      = 'absolute right-0 top-1/2 transform -translate-y-1/2 bg-theme'
    divider.style.width = '1px'
    divider.style.height = '14px'

    wrapper.append(button, divider)
    bar.append(wrapper)
  }

  destroy(info: StorageItemInfo): void {
    this.boundItems.delete(info.itemNode)
    info.itemNode
      .querySelectorAll('[data-menu-action="potplayer_play"]')
      .forEach(element => element.remove())
  }

  /** 获取悬停操作栏容器 */
  private getActionBar(itemNode: HTMLElement): HTMLElement | null {
    const action = itemNode.querySelector<HTMLElement>('[data-menu-action]')
    return action?.parentElement ?? null
  }
}
