import type { App, ComponentPublicInstance } from 'vue'
import type { StorageItemFeature, StorageItemInfo } from '@/types/storage'
import { createApp } from 'vue'
import { userSettings } from '@/utils/userSettings'
import StorageVideoCover from '../components/StorageVideoCover.vue'

/** 视频预览组件暴露的方法 */
type VideoCoverComponentInstance = ComponentPublicInstance & {
  /** 是否处于可重试的失败或空白状态 */
  shouldRetry: () => boolean
}

/** 已挂载的内联封面 */
interface MountedCover {
  /** Vue 应用 */
  app: App
  /** 组件实例 */
  instance: VideoCoverComponentInstance
  /** 内联容器节点 */
  container: HTMLElement
  /** 对应文件项上下文 */
  info: StorageItemInfo
}

/**
 * 视频封面
 * @description 视频文件行下方内联显示多张视频缩略图（与旧版一致），
 * 复用 useSmartVideoCover 抽帧管线（懒加载 + 缓存 + 调度器）
 */
export class VideoCoverFeature implements StorageItemFeature {
  /** 已挂载的内联封面 */
  private mounted = new Map<HTMLElement, MountedCover>()

  constructor(
    /** 获取列表滚动容器 */
    private getScrollContainer: () => HTMLElement | null,
  ) {}

  apply(info: StorageItemInfo): void {
    // 直接读取当前设置（避免缓存旧值导致开关切换后不生效）
    if (!userSettings.value.enableFilelistPreview || !info.isVideo || !info.file) {
      return
    }
    if (this.mounted.has(info.itemNode)) {
      return
    }

    // 兜底去重：清理节点内已存在的封面容器（历史泄漏订阅/115 克隆节点携带的残留），
    // 保证每个视频项最多一个封面行（自愈）
    info.itemNode
      .querySelectorAll('.storage-video-cover-inline')
      .forEach(el => el.remove())

    const scrollContainer = this.getScrollContainer()
    if (!scrollContainer) {
      return
    }

    const container = document.createElement('div')
    container.className = 'storage-video-cover-inline'
    info.itemNode.append(container)

    const app = createApp(StorageVideoCover, {
      pickCode: info.file.pc,
      sha1: info.file.sha,
      duration: info.file.play_long,
      scrollTarget: scrollContainer,
    })
    const instance = app.mount(container) as VideoCoverComponentInstance

    this.mounted.set(info.itemNode, {
      app,
      instance,
      container,
      info,
    })
  }

  destroy(info: StorageItemInfo): void {
    const mounted = this.mounted.get(info.itemNode)
    if (!mounted) {
      return
    }
    mounted.app?.unmount()
    mounted.container.remove()
    this.mounted.delete(info.itemNode)
  }

  /**
   * 重试失败或空白的视频预览
   * @returns 实际重新挂载的预览数量
   */
  retryFailed(): number {
    const retryable = Array.from(this.mounted.values())
      .filter(({ container, info, instance }) => {
        return container.isConnected
          && info.itemNode.isConnected
          && instance.shouldRetry()
      })

    for (const { info } of retryable) {
      this.destroy(info)
      this.apply(info)
    }

    return retryable.length
  }

  /**
   * 销毁全部
   */
  destroyAll(): void {
    for (const [itemNode] of this.mounted) {
      this.destroy({ itemNode } as StorageItemInfo)
    }
  }
}
