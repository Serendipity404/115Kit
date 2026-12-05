import { throttle } from 'lodash'

/**
 * 新版页面文件列表滚动位置记录
 * @description 与旧版 FileListScrollHistory 行为一致，按目录 id 记忆滚动位置，
 * key 加版本前缀避免与旧版数据冲突
 */
export class StorageScrollHistory {
  /** 存储 key */
  private STORAGE_KEY = '115_master_storage_scroll_history'
  /** 滚动容器 */
  private container: HTMLElement | null = null
  /** 当前目录 id */
  private cid = ''
  /** 存储 key 前缀（区分新旧版） */
  private KEY_PREFIX = 'v2'

  /** 滚动事件处理 */
  private handleScroll = throttle(
    () => {
      const scrollTop = this.container?.scrollTop ?? 0
      this.save(this.cid, scrollTop)
    },
    1000 / 60,
    {
      leading: true,
      trailing: true,
    },
  )

  /** 获取存储数据 */
  private get storeData(): Record<string, number> {
    try {
      return JSON.parse(
        sessionStorage.getItem(this.STORAGE_KEY) ?? '{}',
      ) as Record<string, number>
    }
    catch {
      return {}
    }
  }

  /** 设置存储数据 */
  private set storeData(data: Record<string, number>) {
    sessionStorage.setItem(this.STORAGE_KEY, JSON.stringify(data))
  }

  /**
   * 设置滚动容器
   * @param container 滚动容器
   * @param cid 目录 id
   */
  setContainer(container: HTMLElement, cid: string) {
    this.container = container
    this.cid = cid
    this.restore()
    this.container.addEventListener('scroll', this.handleScroll)
  }

  /**
   * 销毁
   */
  destroy() {
    this.container?.removeEventListener('scroll', this.handleScroll)
    this.container = null
  }

  /**
   * 保存滚动位置
   */
  private save(cid: string, position: number) {
    const storeData = this.storeData
    storeData[this.getDataKey(cid)] = position
    this.storeData = storeData
  }

  /**
   * 恢复滚动位置
   */
  private restore() {
    const position = this.storeData[this.getDataKey(this.cid)] ?? 0
    if (position > 0 && this.container) {
      // 等待列表渲染后恢复
      setTimeout(() => {
        if (this.container?.isConnected) {
          this.container.scrollTo({
            top: position,
            behavior: 'instant',
          })
        }
      }, 100)
    }
  }

  /**
   * 获取存储 key
   */
  private getDataKey(cid: string) {
    return `${this.KEY_PREFIX}:${cid}`
  }
}
