import type { StorageItemFeature, StorageItemInfo } from '@/types/storage'
import { drive115 } from '@/utils/drive115'
import { is115Browser } from '@/utils/platform'

/** 下载按钮绑定 */
type DownloadBinding = Readonly<{
  button: HTMLElement
  handler: (event: Event) => void
}>

/**
 * 文件下载
 * @description 非 115 浏览器下，拦截新版页面悬停栏的「下载」动作，
 * 通过 drive115 API 获取直链下载（与旧版 FileItemModDownload 行为一致）
 */
export class DownloadFeature implements StorageItemFeature {
  /** 已绑定下载按钮的项 */
  private bindings = new Map<HTMLElement, DownloadBinding>()

  apply(info: StorageItemInfo): void {
    if (is115Browser || this.bindings.has(info.itemNode)) {
      return
    }

    const button = info.itemNode.querySelector<HTMLElement>(
      '[data-menu-action="download"] button',
    )
    if (!button) {
      return
    }

    const handler = (event: Event) => {
      event.preventDefault()
      event.stopImmediatePropagation()
      void this.download(info)
    }
    button.addEventListener('click', handler, true)
    this.bindings.set(info.itemNode, { button, handler })
  }

  destroy(info: StorageItemInfo): void {
    const binding = this.bindings.get(info.itemNode)
    if (binding) {
      binding.button.removeEventListener('click', binding.handler, true)
      this.bindings.delete(info.itemNode)
    }
  }

  /** 执行单文件下载 */
  private async download(info: StorageItemInfo): Promise<void> {
    if (info.isFolder) {
      alert('当前未支持文件夹下载')
      return
    }
    if (!info.file?.pc) {
      return
    }

    try {
      const res = await drive115.getFileDownloadUrl(info.file.pc)
      if (res.url.url) {
        window.open(res.url.url, '_blank')
        return
      }
      throw new Error('下载失败')
    }
    catch (error: unknown) {
      if (error instanceof Error) {
        alert(error.message)
      }
      else {
        alert('下载失败')
      }
    }
  }
}
