import type { StorageItemFeature, StorageItemInfo } from '@/types/storage'
import { GM_openInTab } from '$'
import { NORMAL_URL_115 } from '@/constants/115'

/**
 * 文件夹鼠标中键新标签页打开
 * @description 与旧版 FileItemModFolderLink 行为对齐：
 * 文件夹项上鼠标中键（辅助键）在新标签页打开该目录
 */
export class FolderLinkFeature implements StorageItemFeature {
  /** 已绑定项及其处理器 */
  private handlers = new Map<HTMLElement, (event: MouseEvent) => void>()

  apply(info: StorageItemInfo): void {
    if (!info.isFolder || !info.file || this.handlers.has(info.itemNode)) {
      return
    }

    const handleAuxClick = (event: MouseEvent) => {
      if (event.button !== 1) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()

      const fid = info.file?.fid
      if (fid) {
        GM_openInTab(
          new URL(
            `/storage/allfiles?cid=${fid}&mode=wangpan`,
            NORMAL_URL_115,
          ).href,
          { active: true },
        )
      }
    }

    info.itemNode.addEventListener('auxclick', handleAuxClick)
    this.handlers.set(info.itemNode, handleAuxClick)
  }

  destroy(info: StorageItemInfo): void {
    const handler = this.handlers.get(info.itemNode)
    if (handler) {
      info.itemNode.removeEventListener('auxclick', handler)
      this.handlers.delete(info.itemNode)
    }
  }
}
