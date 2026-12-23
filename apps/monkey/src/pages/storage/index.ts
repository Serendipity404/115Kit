import { registerMagnetTaskHandler } from '@/pages/magnet'
import { appLogger } from '@/utils/logger'
import { getStorageCid } from '@/utils/pageVersion'
import { watchUrlChange } from './dom'
import { mountRefreshButton } from './features/refreshButton'
import { TopBarMod } from './features/topBar'
import { FileListAdapter } from './FileListAdapter'
import { StorageScrollHistory } from './scrollHistory'
import './index.css'

/** 日志 */
const logger = appLogger.sub('StoragePage')

/**
 * 新版 115 网盘页
 * @description 适配 /storage/allfiles 文件列表页：
 * 文件列表增强（封面、115Kit 播放、下载、文件夹中键、滚动记忆）、
 * 路径标题、返回目录按钮、预览开关
 */
class StoragePage {
  /** 文件列表适配器 */
  private adapter: FileListAdapter | null = null
  /** 顶部工具栏 */
  private topBar: TopBarMod | null = null
  /** 滚动历史 */
  private scrollHistory: StorageScrollHistory | null = null
  /** 当前目录 id */
  private cid = ''
  /** 路由变化监听取消函数 */
  private stopWatchUrl: (() => void) | null = null
  /** 刷新按钮销毁函数 */
  private stopRefreshButton: (() => void) | null = null

  /**
   * 初始化
   */
  async init() {
    registerMagnetTaskHandler()
    if (!location.pathname.endsWith('/allfiles')) {
      return
    }
    this.cid = getStorageCid()
    this.topBar = new TopBarMod({
      onRefresh: () => this.refreshAdapter(),
    })
    await this.topBar.addPreviewSwitch()
    this.stopRefreshButton = mountRefreshButton(
      () => this.refreshAdapterAndRetryPreviews(),
    )
    this.scrollHistory = new StorageScrollHistory()
    this.createAdapter()
    await this.adapter?.init()
    this.stopWatchUrl = watchUrlChange(() => this.handleUrlChange())
  }

  /**
   * 销毁
   */
  destroy() {
    this.adapter?.destroy()
    this.adapter = null
    this.topBar?.destroy()
    this.topBar = null
    this.stopWatchUrl?.()
    this.stopWatchUrl = null
    this.stopRefreshButton?.()
    this.stopRefreshButton = null
  }

  /** 官方列表刷新后同步脚本侧文件数据与增强 */
  private async refreshAdapter() {
    await this.adapter?.refreshAll()
  }

  /** 右下角刷新后同步文件数据，并只重试失败或空白的视频预览 */
  private async refreshAdapterAndRetryPreviews(): Promise<number> {
    await this.adapter?.refresh()
    return this.adapter?.retryFailedVideoCovers() ?? 0
  }

  /**
   * 创建文件列表适配器
   */
  private createAdapter() {
    this.adapter = new FileListAdapter({
      cid: this.cid,
      getScrollContainer: () => this.adapter?.container ?? null,
      onPath: path => this.topBar?.update(path),
      scrollHistory: this.scrollHistory!,
    })
  }

  /**
   * 处理 SPA 路由变化
   */
  private handleUrlChange() {
    // 返回文件列表页：若之前离开过（topBar 已被销毁），重建导航按钮与适配器
    if (location.pathname.endsWith('/allfiles')) {
      if (!this.topBar) {
        logger.info('返回文件列表页，重建导航栏与适配器')
        this.cid = getStorageCid()
        this.topBar = new TopBarMod({
          onRefresh: () => this.refreshAdapter(),
        })
        void this.topBar.addPreviewSwitch()
        this.stopRefreshButton = mountRefreshButton(
          () => this.refreshAdapterAndRetryPreviews(),
        )
        this.scrollHistory = new StorageScrollHistory()
        this.createAdapter()
        void this.adapter?.init()
        return
      }
      const cid = getStorageCid()
      if (cid === this.cid) {
        return
      }
      logger.info('目录切换:', this.cid, '->', cid)
      this.cid = cid
      // 重建适配器以适配新目录
      this.adapter?.destroy()
      this.scrollHistory = new StorageScrollHistory()
      this.createAdapter()
      void this.adapter?.init()
      return
    }
    // 离开文件列表页（如进入云下载/左侧常用入口）：轻量清理功能，
    // 但保留 URL 变化监听（watchUrlChange），浏览器返回时可重建
    logger.info('离开文件列表页，轻量清理')
    this.adapter?.destroy()
    this.adapter = null
    this.topBar?.destroy()
    this.topBar = null
    this.stopRefreshButton?.()
    this.stopRefreshButton = null
    this.scrollHistory = null
  }
}

/**
 * 新版网盘页入口
 */
let storagePageInstance: StoragePage | null = null

export function storagePage() {
  // 脚本可能被执行两次（Violentmonkey 重复注入/SPA 重导航），先销毁旧实例避免重复挂载
  storagePageInstance?.destroy()
  storagePageInstance = new StoragePage()
  void storagePageInstance.init()
}
