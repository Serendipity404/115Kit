import type { StorageItemFeature, StorageItemInfo } from '@/types/storage'
import { goToPlayer } from '@/utils/route'

/**
 * Master 播放按钮
 * @description 在新版文件列表的悬停操作栏中追加「Master播放」按钮，
 * 点击后打开 115Master 播放器（不劫持原生单击/双击行为）
 */
export class MasterPlayFeature implements StorageItemFeature {
  /** 已绑定按钮的项 */
  private boundItems = new Set<HTMLElement>()

  apply(info: StorageItemInfo): void {
    if (!info.isVideo || !info.file || this.boundItems.has(info.itemNode)) {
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
    wrapper.dataset.menuAction = 'master_play'
    wrapper.dataset.menuLabel = 'Master播放'

    const button = document.createElement('button')
    button.type = 'button'
    button.className
      = 'group/operation-button flex items-center [&>*+*]:ml-[3px] px-3 py-px text-xs hover:bg-[#F7F9FA] text-theme transition-colors cursor-pointer'
    button.title = '使用 115Master 播放器播放'
    button.style.borderRadius = '4px 0 0 4px'
    button.innerHTML
      = '<span style="font-size:12px;font-weight:500;">Master播放</span>'
    button.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
      const pickCode = info.file?.pc
      if (pickCode) {
        goToPlayer({ pickCode }, true)
      }
    })

    const divider = document.createElement('div')
    divider.className = 'absolute right-0 top-1/2 transform -translate-y-1/2 bg-theme'
    divider.style.width = '1px'
    divider.style.height = '14px'

    wrapper.append(button, divider)
    bar.append(wrapper)
  }

  destroy(info: StorageItemInfo): void {
    this.boundItems.delete(info.itemNode)
    info.itemNode
      .querySelectorAll('[data-menu-action="master_play"]')
      .forEach(el => el.remove())
  }

  /**
   * 获取悬停操作栏容器
   */
  private getActionBar(itemNode: HTMLElement): HTMLElement | null {
    const action = itemNode.querySelector<HTMLElement>('[data-menu-action]')
    return action?.parentElement ?? null
  }
}
