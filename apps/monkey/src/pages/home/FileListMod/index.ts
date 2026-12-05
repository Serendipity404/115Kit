import { unsafeWindow } from '$'
import { BaseMod } from '@/pages/home/BaseMod'
import { FileListType } from '@/pages/home/types'
import { FileListAutoPagination } from '@/utils/fileListAutoPagination'
import { appLogger } from '@/utils/logger'
import { isReload } from '@/utils/route'
import { userSettings } from '@/utils/userSettings'
import { FileItemModLoader } from './FileItemLoader'
import { FileItemModActressInfo } from './FileItemMod/actressInfo'
import { FileItemModClickPlay } from './FileItemMod/clickPlay'
import { FileItemModDownload } from './FileItemMod/download'
import { FileItemModExtInfo } from './FileItemMod/extInfo'
import { FileItemModExtMenu } from './FileItemMod/extMenu'
import { FileItemModFolderLink } from './FileItemMod/folderLink'
import { FileItemModVideoCover } from './FileItemMod/videoCover'
import { shouldRefreshLegacyFileList } from './fileListMutation.utils'
import { FileListScrollHistory } from './scrollHistory'
import './index.css'

const itemMods = [
  FileItemModFolderLink,
  FileItemModExtInfo,
  FileItemModActressInfo,
  FileItemModVideoCover,
  FileItemModExtMenu,
  FileItemModClickPlay,
  FileItemModDownload,
]

/**
 * 文件列表修改器
 */
class FileListMod extends BaseMod {
  /** 日志 */
  protected logger = appLogger.sub('FileListMod')
  /** 文件列表 Item Mod Loader Map */
  private itemModLoaderMaps: Map<HTMLLIElement, FileItemModLoader> = new Map()
  /** 文件列表变化监听器 */
  private observerContent: MutationObserver | null = null
  /** 文件列表滚动位置记录 */
  private scrollHistory: FileListScrollHistory | null = null
  /** 缩略图模式自动翻页 */
  private autoPagination: FileListAutoPagination | null = null
  /** 取消监听缩略图设置 */
  private unwatchPreviewSetting: (() => void) | null = null

  constructor() {
    super()
    this.init()
  }

  /**
   * 获取文件列表容器节点
   */
  get dataListBoxNode() {
    return document.querySelector<HTMLElement>(
      unsafeWindow.Main.CONFIG.DataListBox,
    )
  }

  /** 获取文件列表dom */
  get listCellNode() {
    return document.querySelector<HTMLElement>('.list-cell') ?? null
  }

  /**
   * 获取文件列表内容节点
   */
  get listContentsNode() {
    return this.listCellNode?.querySelector<HTMLElement>('.list-contents')
  }

  /**
   * 获取文件列表内容节点
   */
  get listThumbNode() {
    return this.listCellNode?.querySelector<HTMLElement>('.list-thumb')
  }

  /**
   * 获取文件列表滚动容器节点
   */
  get listScrollBoxNode() {
    return this.listContentsNode ?? this.listThumbNode
  }

  /**
   * 获取文件列表类型
   */
  get listType(): FileListType {
    if (this.listContentsNode) {
      return FileListType.list
    }
    return FileListType.grid
  }

  /**
   * 获取文件列表 Item Nodes
   */
  get itemNodes() {
    return this.listCellNode?.querySelectorAll('li')
  }

  /** 旧版分页容器 */
  private get paginationNode(): HTMLElement | null {
    return document.querySelector<HTMLElement>(
      unsafeWindow.Main.CONFIG.PagintionBox,
    )
  }

  /**
   * 销毁
   */
  destroy(): void {
    this.observerContent?.disconnect()
    this.unwatchPreviewSetting?.()
    this.unwatchPreviewSetting = null
    this.autoPagination?.destroy()
    this.autoPagination = null
    this.destroyAllItemModLoader()
    this.scrollHistory?.destroy()
  }

  /**
   * 初始化
   */
  private async init() {
    this.updateItems()
    this.scrollHistory = new FileListScrollHistory()
    isReload() && this.scrollHistory.clearAll()
    if (this.listScrollBoxNode) {
      this.scrollHistory?.setScrollBox(this.listScrollBoxNode)
    }
    this.setupAutoPagination()
    this.watchItemsChange()
  }

  /**
   * 监听文件列表 Item 变化
   */
  private watchItemsChange() {
    let observerContent: MutationObserver | null = null
    observerContent = new MutationObserver((mutations) => {
      const shouldRefresh = shouldRefreshLegacyFileList(
        mutations.map(mutation => ({
          targetIsListContainer: this.isFileListContainer(mutation.target),
          containsFileItems: [
            ...mutation.addedNodes,
            ...mutation.removedNodes,
          ].some(node => this.containsFileListItem(node)),
          addedNodeCount: mutation.addedNodes.length,
          removedNodeCount: mutation.removedNodes.length,
        })),
      )
      if (!shouldRefresh) {
        return
      }
      this.updateItems()
      if (this.listScrollBoxNode) {
        this.scrollHistory?.setScrollBox(this.listScrollBoxNode)
        this.autoPagination?.setContainer(this.listScrollBoxNode)
      }
      this.autoPagination?.refreshControls()
    })

    if (!this.dataListBoxNode) {
      this.logger.error('文件列表容器节点不存在, 无法监听文件列表变化')
      return
    }

    observerContent.observe(this.dataListBoxNode!, {
      childList: true,
      subtree: true,
    })
    this.observerContent = observerContent
  }

  /** 初始化缩略图模式自动翻页 */
  private setupAutoPagination(): void {
    this.autoPagination = new FileListAutoPagination({
      getPreviousButton: () => this.findPaginationControl('上一页'),
      getNextButton: () => this.findPaginationControl('下一页'),
      getLoadButton: () => document.querySelector<HTMLElement>(
        '[menu="load_all_file"]',
      ),
      getContentKey: () => {
        const firstItem = this.listCellNode?.querySelector('li')
        const page = this.paginationNode?.querySelector('.current')
        return [
          firstItem?.getAttribute('file_id')
          ?? firstItem?.getAttribute('cid')
          ?? firstItem?.getAttribute('title')
          ?? '',
          page?.textContent?.trim() ?? '',
        ].join(':')
      },
      onPageChanged: () => this.autoPagination?.refreshControls(),
    })
    this.autoPagination.setContainer(this.listScrollBoxNode ?? null)
    this.autoPagination.setEnabled(
      userSettings.value.enableFilelistPreview,
    )
    this.unwatchPreviewSetting = userSettings.watch(
      'enableFilelistPreview',
      (_, enabled) => this.autoPagination?.setEnabled(enabled),
    )
  }

  /** 按文本查找旧版分页控件 */
  private findPaginationControl(label: string): HTMLElement | null {
    return Array.from(
      this.paginationNode?.querySelectorAll<HTMLElement>('a, button') ?? [],
    ).find(element => element.textContent?.trim() === label) ?? null
  }

  /** 判断节点是否为文件列表结构容器 */
  private isFileListContainer(node: Node): boolean {
    return node instanceof Element
      && node.matches('.list-cell, .list-contents')
  }

  /** 判断节点自身或后代是否包含真正的文件项 */
  private containsFileListItem(node: Node): boolean {
    if (!(node instanceof Element)) {
      return false
    }
    const itemSelector = 'li[rel="item"], li[file_id], li[cid]'
    return node.matches(itemSelector)
      || Boolean(node.querySelector(itemSelector))
  }

  /**
   * 更新文件列表
   */
  private updateItems() {
    const itemNodes = this.itemNodes
    const itemsSet = new Set(itemNodes)

    if (!itemsSet) {
      return
    }

    // 创建新 Item 修改器
    for (const item of itemsSet) {
      // 如果已经存在，则跳过
      if (this.itemModLoaderMaps.has(item)) {
        continue
      }
      const itemModLoader = new FileItemModLoader(
        item,
        this.listType,
        this.listScrollBoxNode!,
        itemMods,
      )
      itemModLoader.load()
      this.itemModLoaderMaps.set(item, itemModLoader)
    }
    // 销毁旧 Item 修改器
    for (const [key, value] of this.itemModLoaderMaps.entries()) {
      // 如果 li Node 存在，则跳过
      if (itemsSet.has(key)) {
        continue
      }
      // 销毁文件列表item
      value.destroy()
      // 删除文件列表item
      this.itemModLoaderMaps.delete(key)
    }
  }

  /**
   * 销毁所有 Item Mod Loader
   */
  private destroyAllItemModLoader(): void {
    this.itemModLoaderMaps.forEach((item) => {
      item.destroy()
    })
    this.itemModLoaderMaps.clear()
  }
}

export default FileListMod
