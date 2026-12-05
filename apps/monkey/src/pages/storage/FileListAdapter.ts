import type { StorageScrollHistory } from './scrollHistory'
import type {
  StorageFileItem,
  StorageItemFeature,
  StorageItemInfo,
  StoragePathItem,
} from '@/types/storage'
import { isEqual } from 'lodash'
import { FileListAutoPagination } from '@/utils/fileListAutoPagination'
import { appLogger } from '@/utils/logger'
import { userSettings } from '@/utils/userSettings'
import { buildFileMap, fetchStorageFileList, isStorageVideo } from './data'
import { waitForSelector } from './dom'
import { ClickPlayFeature } from './features/clickPlay'
import { DownloadFeature } from './features/download'
import { FolderLinkFeature } from './features/folderLink'
import { MasterPlayFeature } from './features/masterPlay'
import { PotPlayerFeature } from './features/potPlayer'
import { VideoCoverFeature } from './features/videoCover'

/** 日志 */
const logger = appLogger.sub('StorageAdapter')

/** 适配器选项 */
export interface FileListAdapterOptions {
  /** 目录 id */
  cid: string
  /** 获取列表滚动容器 */
  getScrollContainer: () => HTMLElement | null
  /** 路径变化回调 */
  onPath: (path: StoragePathItem[]) => void
  /** 滚动历史 */
  scrollHistory: StorageScrollHistory
}

/**
 * 新版文件列表适配器
 * @description 定位新版页面文件列表容器，通过 API 数据（fid 关联）驱动各项功能
 */
export class FileListAdapter {
  /** 列表滚动容器 */
  container: HTMLElement | null = null
  /** 项变化观察器 */
  private observer: MutationObserver | null = null
  /** 设置监听取消函数（销毁时取消，避免 SPA 导航后旧实例订阅泄漏导致重复挂载） */
  private unwatchSettings: (() => void) | null = null
  /** 缩略图模式自动翻页 */
  private autoPagination: FileListAutoPagination | null = null
  /** fid → 文件项映射 */
  private fileMap = new Map<string, StorageFileItem>()
  /** 已应用功能的项 */
  private appliedInfos = new Map<HTMLElement, StorageItemInfo>()
  /** 视频预览功能 */
  private videoCoverFeature: VideoCoverFeature
  /** 项功能列表 */
  private features: StorageItemFeature[]

  constructor(private options: FileListAdapterOptions) {
    this.videoCoverFeature = new VideoCoverFeature(options.getScrollContainer)
    this.features = [
      new FolderLinkFeature(),
      new ClickPlayFeature(),
      new PotPlayerFeature(),
      new MasterPlayFeature(),
      new DownloadFeature(),
      this.videoCoverFeature,
    ]
  }

  /**
   * 初始化
   */
  async init() {
    this.container = await waitForSelector<HTMLElement>('.file-list-wrap')
    if (!this.container) {
      logger.error('未找到文件列表容器 .file-list-wrap')
      return
    }
    this.options.scrollHistory.setContainer(this.container, this.options.cid)
    await this.refreshData()
    this.applyToCurrentItems()
    this.setupAutoPagination()
    this.watchItems()
    this.watchSettings()
  }

  /**
   * 销毁
   */
  destroy() {
    this.unwatchSettings?.()
    this.unwatchSettings = null
    this.observer?.disconnect()
    this.observer = null
    this.autoPagination?.destroy()
    this.autoPagination = null
    for (const [, info] of this.appliedInfos) {
      for (const feature of this.features) {
        feature.destroy(info)
      }
    }
    this.appliedInfos.clear()
    this.options.scrollHistory.destroy()
  }

  /**
   * 重新拉取数据并应用
   */
  async refresh() {
    await this.refreshData()
    this.prune()
    this.applyToCurrentItems()
    this.autoPagination?.refreshControls()
  }

  /**
   * 重试失败或空白的视频预览
   * @returns 实际重新挂载的预览数量
   */
  retryFailedVideoCovers(): number {
    return this.videoCoverFeature.retryFailed()
  }

  /**
   * 重新拉取数据并强制重建所有已应用功能（封面等）
   * @description 官方刷新列表后调用：先更新 fileMap（新文件行才能关联到
   * pickCode/sha1），再销毁全部已应用功能并用新数据重新 apply，
   * 解决刷新后新视频缩略图不加载的问题。
   */
  async refreshAll() {
    await this.refreshData()
    // 销毁全部已应用功能（复用 watchSettings 的重建逻辑）
    for (const [, info] of this.appliedInfos) {
      for (const feature of this.features) {
        feature.destroy(info)
      }
    }
    this.appliedInfos.clear()
    this.applyToCurrentItems()
    this.autoPagination?.refreshControls()
  }

  /**
   * 拉取文件列表数据
   */
  private async refreshData() {
    const data = await fetchStorageFileList(this.options.cid)
    if (!data) {
      return
    }
    this.fileMap = buildFileMap(data.items)
    this.options.onPath(data.path)
  }

  /**
   * 构建项上下文
   */
  private buildInfo(itemNode: HTMLElement): StorageItemInfo {
    const fid = itemNode.getAttribute('data-file-id')
    const file = fid ? this.fileMap.get(fid) ?? null : null
    return {
      itemNode,
      file,
      isFolder: !!itemNode.querySelector('img[src*="folder"]'),
      isVideo: isStorageVideo(file),
    }
  }

  /**
   * 对单个项应用功能
   */
  private applyItem(itemNode: HTMLElement) {
    // 仅处理带 data-file-id 的列表项（外层项），避免处理内部行节点
    if (!itemNode.hasAttribute('data-file-id')) {
      return
    }
    const info = this.buildInfo(itemNode)
    const previous = this.appliedInfos.get(itemNode)
    if (previous) {
      // 新文件可能在元数据拉取完成前已被观察器登记，刷新后必须补齐绑定。
      if (
        previous.isFolder === info.isFolder
        && previous.isVideo === info.isVideo
        && isEqual(previous.file, info.file)
      ) {
        return
      }
      for (const feature of this.features) {
        feature.destroy(previous)
      }
    }
    this.appliedInfos.set(itemNode, info)
    for (const feature of this.features) {
      feature.apply(info)
    }
  }

  /**
   * 重新构建已连接列表项的元数据及功能绑定
   */
  private reapplyItem(itemNode: HTMLElement) {
    const previous = this.appliedInfos.get(itemNode)
    if (previous) {
      for (const feature of this.features) {
        feature.destroy(previous)
      }
      this.appliedInfos.delete(itemNode)
    }
    this.applyItem(itemNode)
  }

  /**
   * 对当前所有项应用功能
   */
  private applyToCurrentItems() {
    this.container
      ?.querySelectorAll<HTMLElement>('.file-list-item')
      .forEach(item => this.applyItem(item))
  }

  /** 判断 Mutation 是否仅由 115Master 自己的增强节点产生 */
  private isEnhancementMutation(mutation: MutationRecord): boolean {
    const target = mutation.target instanceof Element ? mutation.target : null
    if (target?.closest('.storage-video-cover-inline')) {
      return true
    }
    const nodes = [...mutation.addedNodes, ...mutation.removedNodes]
    return nodes.length > 0 && nodes.every((node) => {
      if (!(node instanceof Element)) {
        return false
      }
      return node.matches(
        '[data-menu-action="potplayer_play"], '
        + '[data-menu-action="master_play"], '
        + '.storage-video-cover-inline',
      )
    })
  }

  /** 获取 Mutation 所属的文件列表项 */
  private getMutationItem(mutation: MutationRecord): HTMLElement | null {
    if (!(mutation.target instanceof Element)) {
      return null
    }
    return mutation.target.closest<HTMLElement>('.file-list-item[data-file-id]')
  }

  /**
   * 监听项变化（虚拟滚动会反复挂载/卸载项）
   * @description 同时处理连接节点的 fid 复用、文件名/图标替换和操作栏延迟渲染。
   */
  private watchItems() {
    this.observer = new MutationObserver((mutations) => {
      const itemsToReapply = new Set<HTMLElement>()
      for (const mutation of mutations) {
        if (
          mutation.type === 'attributes'
          && mutation.attributeName === 'data-file-id'
        ) {
          const item = this.getMutationItem(mutation)
          if (item) {
            itemsToReapply.add(item)
          }
          continue
        }

        for (const node of mutation.addedNodes) {
          if (!(node instanceof HTMLElement)) {
            continue
          }
          if (node.classList.contains('file-list-item')) {
            this.applyItem(node)
          }
          else {
            node
              .querySelectorAll<HTMLElement>('.file-list-item')
              .forEach(item => this.applyItem(item))
          }
        }

        if (!this.isEnhancementMutation(mutation)) {
          const item = this.getMutationItem(mutation)
          if (item && this.appliedInfos.has(item)) {
            itemsToReapply.add(item)
          }
        }
      }

      for (const item of itemsToReapply) {
        if (item.isConnected) {
          this.reapplyItem(item)
        }
      }
      this.prune()
      this.autoPagination?.refreshControls()
    })
    this.observer.observe(this.container!, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-file-id'],
    })
  }

  /**
   * 清理已卸载的项
   */
  private prune() {
    for (const [itemNode, info] of this.appliedInfos) {
      if (!itemNode.isConnected) {
        for (const feature of this.features) {
          feature.destroy(info)
        }
        this.appliedInfos.delete(itemNode)
      }
    }
  }

  /** 初始化缩略图模式自动翻页 */
  private setupAutoPagination(): void {
    this.autoPagination = new FileListAutoPagination({
      getPreviousButton: () => this.findButtonByText('上一页'),
      getNextButton: () => this.findButtonByText('下一页'),
      getLoadButton: () => this.findButtonByText('加载更多'),
      getContentKey: () => {
        return this.container
          ?.querySelector<HTMLElement>('.file-list-item[data-file-id]')
          ?.getAttribute('data-file-id') ?? ''
      },
      onPageChanged: () => this.autoPagination?.refreshControls(),
    })
    this.autoPagination.setContainer(this.container)
    this.autoPagination.setEnabled(
      userSettings.value.enableFilelistPreview,
    )
  }

  /** 按精确文本查找新版官方按钮 */
  private findButtonByText(label: string): HTMLElement | null {
    return Array.from(document.querySelectorAll<HTMLElement>('button'))
      .find(button => button.textContent?.trim() === label) ?? null
  }

  /**
   * 监听用户设置变化（预览开关）
   * @description 保存返回的取消订阅函数，destroy 时调用，避免泄漏订阅在多次开关时重复挂载封面
   */
  private watchSettings() {
    this.unwatchSettings = userSettings.watch('enableFilelistPreview', (_, enabled) => {
      this.autoPagination?.setEnabled(enabled)
      /** 重新应用封面功能 */
      const infos = Array.from(this.appliedInfos.values())
      for (const info of infos) {
        for (const feature of this.features) {
          feature.destroy(info)
        }
      }
      this.appliedInfos.clear()
      this.applyToCurrentItems()
    })
  }
}
