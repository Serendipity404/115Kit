import type { StoragePathItem } from '@/types/storage'
import type { VideoPlayerMenuController } from '@/utils/videoPlayerMenu'
import { openCloudDownloadDialog } from '@/components/CloudDownloadDialog/cloudDownloadDialog'
import { getStorageCid } from '@/utils/pageVersion'
import {
  buildPreviewToggleMessage,
  PREVIEW_TOGGLE_TOAST_KEY,
  showToast,
} from '@/utils/toast'
import { userSettings } from '@/utils/userSettings'
import { createVideoPlayerMenu } from '@/utils/videoPlayerMenu'
import { waitForElementByText } from '../dom'
import { openBatchRenameDialog } from './BatchRenameDialog/batchRenameDialog'
import { openDissolveDialog } from './DissolveDialog/dissolveDialog'
import { openCleanDialog } from './fileToolsDialog'

/** 顶部工具栏配置 */
interface TopBarModOptions {
  /** 文件工具完成原生列表刷新后，同步脚本侧数据 */
  onRefresh?: () => Promise<void>
}

/**
 * 顶部工具栏修改器
 * @description 新版页面没有面包屑与路径标题，由脚本补充：
 * 1. 标题显示当前目录路径
 * 2. 文件列表工具栏（「新建」按钮后）添加「返回目录」按钮
 * 3. 文件列表工具栏（「新建」按钮后）添加「缩略图」开关（控制文件列表视频缩略图）
 * 4. 工具栏「上传」按钮前添加「云下载」按钮（与旧版一致）
 */
export class TopBarMod {
  /** 云下载按钮 */
  private cloudButton: HTMLButtonElement | null = null
  /** 返回目录按钮 */
  private backButton: HTMLButtonElement | null = null
  /** 预览开关按钮 */
  private previewButton: HTMLButtonElement | null = null
  /** 当前路径 */
  private path: StoragePathItem[] = []
  /** 工具栏插入锚点（「新建」按钮的包裹节点） */
  private anchor: HTMLElement | null = null
  /** 最后一个脚本按钮的包裹节点（返回目录插入锚点，保证排在末尾） */
  private lastToolButton: HTMLElement | null = null
  /** 头部容器（批量操作栏覆盖层与脚本按钮同处其中，作为监视范围） */
  private headerContainer: HTMLElement | null = null
  /** 普通按钮行及其与勾选操作栏共用的容器 */
  private toolbarRow: HTMLElement | null = null
  private toolbarContainer: HTMLElement | null = null
  /** 批量操作栏监视器（监听头部容器 DOM 变化） */
  private selectionWatcher: MutationObserver | null = null
  /** 批量操作栏注入防抖定时器 */
  private selectionCheckTimer: ReturnType<typeof setTimeout> | null = null
  /** 当前批量工具菜单的全局事件清理函数 */
  private selectionMenuCleanup: (() => void) | null = null
  /** 当前批量工具菜单容器 */
  private selectionTools: HTMLElement | null = null
  /** 由当前实例插入的普通工具栏按钮包裹节点 */
  private toolbarWrappers = new Set<HTMLElement>()
  /** 生命周期代次，用于阻止 destroy 后的异步注入 */
  private lifecycleGeneration = 0
  /** 默认播放器菜单 */
  private playerMenu: VideoPlayerMenuController | null = null

  constructor(private options: TopBarModOptions = {}) {}

  /**
   * 更新路径
   */
  update(path: StoragePathItem[]) {
    this.path = path
    this.setDocumentTitle(path)
    this.updateBackButton(path)
  }

  /**
   * 销毁
   */
  destroy() {
    this.lifecycleGeneration += 1
    this.stopSelectionWatcher()
    this.cleanupSelectionMenu()
    this.playerMenu?.destroy()
    this.playerMenu = null
    this.toolbarWrappers.forEach(wrapper => wrapper.remove())
    this.toolbarWrappers.clear()
    this.toolbarRow?.classList.remove('master-storage-toolbar__row')
    this.toolbarContainer?.classList.remove('master-storage-toolbar')
    this.toolbarRow = null
    this.toolbarContainer = null
    this.cloudButton = null
    this.backButton = null
    this.previewButton = null
    this.anchor = null
    this.lastToolButton = null
    this.headerContainer = null
  }

  /**
   * 添加缩略图开关（插到「新建」按钮后面）
   */
  async addPreviewSwitch() {
    const generation = this.lifecycleGeneration
    /** 等待文件列表工具栏的「新建」按钮渲染（作为页面就绪信号与插入锚点） */
    const newButton = await waitForElementByText('新建', 'button')
    if (generation !== this.lifecycleGeneration || !newButton || this.previewButton) {
      return
    }
    this.anchor = newButton.parentElement as HTMLElement
    this.toolbarRow = this.anchor.parentElement?.parentElement ?? null
    this.toolbarContainer = this.toolbarRow?.parentElement ?? null
    this.toolbarRow?.classList.add('master-storage-toolbar__row')
    this.toolbarContainer?.classList.add('master-storage-toolbar')
    // 记录头部容器（批量栏覆盖层与脚本按钮同处其中，作为批量栏监视范围）
    this.headerContainer
      = newButton.closest<HTMLElement>('[class*="sticky"]') ?? document.body

    /** 添加「云下载」按钮（「上传」按钮前） */
    this.addCloudDownloadButton()

    const value = userSettings.value.enableFilelistPreview
    const button = this.createToolbarButton(
      `<span class="master-toolbar-btn__icon">${value ? '👁' : '🚫'}</span><span>缩略图</span>`,
      '缩略图开关',
      value,
    )
    button.addEventListener('click', () => {
      const next = !userSettings.value.enableFilelistPreview
      userSettings.value.enableFilelistPreview = next
      button.classList.toggle('active')
      button.querySelector('.master-toolbar-btn__icon')!.textContent
        = next ? '👁' : '🚫'
      showToast(buildPreviewToggleMessage(next), next ? 'success' : 'info', {
        replaceKey: PREVIEW_TOGGLE_TOAST_KEY,
      })
    })

    // 插入「新建」按钮之后
    this.anchor.insertAdjacentElement('afterend', this.wrapToolbarButton(button))
    this.previewButton = button

    // 追加文件工具按钮（缩略图按钮后面）
    this.addFileToolButtons()
    this.addDefaultVideoPlayerMenu()
    // 监视勾选操作栏（单选和多选时均可能出现）
    this.startSelectionWatcher()
  }

  /**
   * 添加「云下载」按钮（插到「上传」按钮前，与旧版一致）
   */
  private addCloudDownloadButton() {
    if (this.cloudButton) {
      return
    }
    const generation = this.lifecycleGeneration
    void waitForElementByText('上传', 'button').then((uploadButton) => {
      if (
        generation !== this.lifecycleGeneration
        || !uploadButton
        || this.cloudButton
      ) {
        return
      }
      const button = this.createToolbarButton(
        '<span class="master-toolbar-btn__icon">☁</span><span>云下载</span>',
        '云下载',
        false,
      )
      button.addEventListener('click', () => {
        openCloudDownloadDialog({ currentCid: getStorageCid() })
      })
      uploadButton.parentElement?.insertAdjacentElement(
        'beforebegin',
        this.wrapToolbarButton(button),
      )
      this.cloudButton = button
    })
  }

  /**
   * 追加「清理文件」「解散子目录」「批量重命名」按钮（缩略图按钮后）
   */
  private addFileToolButtons() {
    const insertAfter = this.previewButton?.parentElement ?? this.anchor
    if (!insertAfter) {
      return
    }

    const cleanBtn = this.createToolbarButton(
      '<span class="master-toolbar-btn__icon">🗑</span><span>清理文件</span>',
      '按条件清理当前目录文件',
      false,
    )
    cleanBtn.addEventListener('click', () => {
      openCleanDialog(getStorageCid(), this.options)
    })
    insertAfter.insertAdjacentElement(
      'afterend',
      this.wrapToolbarButton(cleanBtn),
    )

    const dissolveBtn = this.createToolbarButton(
      '<span class="master-toolbar-btn__icon">📂</span><span>解散子目录</span>',
      '递归汇总子目录文件，并安全删除已清空目录',
      false,
    )
    dissolveBtn.addEventListener('click', () => {
      void openDissolveDialog(getStorageCid(), this.options)
    })
    cleanBtn.parentElement?.insertAdjacentElement(
      'afterend',
      this.wrapToolbarButton(dissolveBtn),
    )

    const renameBtn = this.createToolbarButton(
      '<span class="master-toolbar-btn__icon">✏</span><span>批量重命名</span>',
      '批量重命名勾选项；未勾选时处理当前目录全部项目',
      false,
    )
    renameBtn.classList.add('master-batch-rename-btn')
    renameBtn.addEventListener('click', () => {
      openBatchRenameDialog(getStorageCid(), this.options)
    })
    dissolveBtn.parentElement?.insertAdjacentElement(
      'afterend',
      this.wrapToolbarButton(renameBtn),
    )
    // 记录最后一个脚本按钮（返回目录插到其后，保证排在末尾）
    this.lastToolButton = renameBtn.parentElement
  }

  /** 添加默认播放器选择菜单 */
  private addDefaultVideoPlayerMenu() {
    const insertAfter = this.lastToolButton ?? this.previewButton?.parentElement
    if (!insertAfter) {
      return
    }
    const menu = createVideoPlayerMenu()
    menu.trigger.classList.add('master-toolbar-btn')
    const wrapper = document.createElement('div')
    wrapper.className = 'relative'
    wrapper.append(menu.element)
    this.toolbarWrappers.add(wrapper)
    insertAfter.insertAdjacentElement('afterend', wrapper)
    this.lastToolButton = wrapper
    this.playerMenu = menu
  }

  /**
   * 启动批量操作栏监视
   * @description 115 新界面勾选文件时，会渲染一个绝对定位的白色操作栏覆盖层
   * （absolute top-0 left-0 right-0 bg-white z-10）盖住脚本按钮工具栏行，导致脚本按钮
   * 视觉上消失。监听头部容器 DOM 变化，批量栏出现时注入单一「工具」菜单，
   * 由菜单承载缩略图、清理、解散和批量重命名，避免挤占原生操作区。
   */
  private startSelectionWatcher() {
    if (this.selectionWatcher || !this.headerContainer) {
      return
    }
    this.selectionWatcher = new MutationObserver(() => {
      if (this.selectionCheckTimer) {
        return
      }
      this.selectionCheckTimer = setTimeout(() => {
        this.selectionCheckTimer = null
        this.injectSelectionTools()
      }, 150)
    })
    this.selectionWatcher.observe(this.headerContainer, {
      childList: true,
      subtree: true,
    })
    // 初始立即检查一次（覆盖打开页面即已处于选中状态的情况）
    this.injectSelectionTools()
  }

  /**
   * 停止批量操作栏监视
   */
  private stopSelectionWatcher() {
    this.selectionWatcher?.disconnect()
    this.selectionWatcher = null
    if (this.selectionCheckTimer) {
      clearTimeout(this.selectionCheckTimer)
      this.selectionCheckTimer = null
    }
  }

  /**
   * 清理批量工具菜单注册在 document 上的事件
   */
  private cleanupSelectionMenu() {
    this.selectionMenuCleanup?.()
    this.selectionMenuCleanup = null
    this.selectionTools?.remove()
    this.selectionTools = null
  }

  /**
   * 定位 115 的批量操作栏覆盖层
   * @description 以「已选中 N 项」文本为锚点，向上查找 absolute + z-10 且内含「取消」
   * 按钮的覆盖层，兼容单选和多选状态。
   */
  private findSelectionOverlay(): HTMLElement | null {
    const root = this.headerContainer ?? document.body
    const nodes = Array.from(root.querySelectorAll('span, div'))
    for (const el of nodes) {
      if (el.children.length > 0) {
        continue
      }
      const text = (el.textContent ?? '').trim()
      if (!/^已选中\s*\d+\s*项/.test(text)) {
        continue
      }
      /** 向上找 absolute + z-10 的覆盖层 */
      let cur: HTMLElement | null = el.parentElement
      for (let i = 0; i < 6 && cur; i++) {
        const cs = getComputedStyle(cur)
        if (cs.position === 'absolute' && cs.zIndex === '10') {
          /** 校验覆盖层内确有「取消」按钮（批量操作栏特征） */
          const hasCancel = Array.from(cur.querySelectorAll('button'))
            .some(b => b.textContent?.trim() === '取消')
          if (hasCancel) {
            return cur
          }
          break
        }
        cur = cur.parentElement
      }
    }
    return null
  }

  /**
   * 向批量操作栏注入单一「工具」菜单，避免挤占 115 原生操作区
   */
  private injectSelectionTools() {
    const overlay = this.findSelectionOverlay()
    if (!overlay) {
      this.cleanupSelectionMenu()
      return
    }
    /** 仅处理可见覆盖层 */
    const rect = overlay.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) {
      this.cleanupSelectionMenu()
      return
    }
    this.playerMenu?.close()
    // 防重复注入（115 会随勾选数量变化重渲染批量栏）
    if (overlay.querySelector('.master-selection-tools')) {
      return
    }
    const row = overlay.children[0] as HTMLElement | undefined
    if (!row) {
      this.cleanupSelectionMenu()
      return
    }
    const cancelBtn = Array.from(row.querySelectorAll('button'))
      .find(b => b.textContent?.trim() === '取消')
    if (!cancelBtn) {
      this.cleanupSelectionMenu()
      return
    }

    this.cleanupSelectionMenu()

    /** 菜单容器（置于「取消」前，仅占一个按钮宽度） */
    const group = document.createElement('div')
    group.className = 'master-selection-tools'

    const divider = document.createElement('span')
    divider.className = 'master-selection-divider'

    const menu = document.createElement('div')
    menu.className = 'master-selection-menu'

    const trigger = this.createToolbarButton(
      '<span class="master-toolbar-btn__icon">✨</span><span>工具</span><span class="master-selection-menu__chevron">▾</span>',
      '115Master 工具',
      false,
    )
    trigger.classList.add('master-selection-menu__trigger')
    trigger.setAttribute('aria-haspopup', 'menu')
    trigger.setAttribute('aria-expanded', 'false')

    const panel = document.createElement('div')
    panel.className = 'master-selection-menu__panel'
    panel.setAttribute('role', 'menu')
    panel.hidden = true

    const closeMenu = () => {
      panel.hidden = true
      trigger.classList.remove('active')
      trigger.setAttribute('aria-expanded', 'false')
    }
    const toggleMenu = () => {
      const open = panel.hidden
      panel.hidden = !open
      trigger.classList.toggle('active', open)
      trigger.setAttribute('aria-expanded', String(open))
    }
    const createMenuItem = (
      icon: string,
      label: string,
      description: string,
    ) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'master-selection-menu__item'
      button.title = description
      button.setAttribute('role', 'menuitem')
      button.innerHTML = `
        <span class="master-selection-menu__item-icon">${icon}</span>
        <span class="master-selection-menu__item-label">${label}</span>
      `
      return button
    }

    /** 缩略图开关（与主工具栏同一逻辑，并在菜单中展示状态） */
    const previewItem = createMenuItem('👁', '缩略图', '切换文件列表缩略图')
    previewItem.setAttribute('role', 'menuitemcheckbox')
    const previewState = document.createElement('span')
    previewState.className = 'master-selection-menu__item-state'
    const syncPreviewState = () => {
      const enabled = userSettings.value.enableFilelistPreview
      previewItem.classList.toggle('active', enabled)
      previewItem.setAttribute('aria-checked', String(enabled))
      previewItem.querySelector('.master-selection-menu__item-icon')!.textContent
        = enabled ? '👁' : '🚫'
      previewState.textContent = enabled ? '已开启' : '已关闭'
    }
    previewItem.append(previewState)
    syncPreviewState()
    previewItem.addEventListener('click', () => {
      const next = !userSettings.value.enableFilelistPreview
      userSettings.value.enableFilelistPreview = next
      syncPreviewState()
      if (this.previewButton) {
        this.previewButton.classList.toggle('active', next)
        this.previewButton.querySelector('.master-toolbar-btn__icon')!.textContent
          = next ? '👁' : '🚫'
      }
      closeMenu()
      showToast(buildPreviewToggleMessage(next), next ? 'success' : 'info', {
        replaceKey: PREVIEW_TOGGLE_TOAST_KEY,
      })
    })

    const cleanItem = createMenuItem('🗑', '清理文件', '按条件清理当前目录文件')
    cleanItem.addEventListener('click', () => {
      closeMenu()
      openCleanDialog(getStorageCid(), this.options)
    })

    const dissolveItem = createMenuItem('📂', '解散子目录', '递归汇总子目录文件，并安全删除已清空目录')
    dissolveItem.addEventListener('click', () => {
      closeMenu()
      void openDissolveDialog(getStorageCid(), this.options)
    })

    const renameItem = createMenuItem('✏', '批量重命名', '重命名当前勾选的文件与文件夹')
    renameItem.addEventListener('click', () => {
      closeMenu()
      openBatchRenameDialog(getStorageCid(), this.options)
    })

    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !group.contains(event.target)) {
        closeMenu()
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !panel.hidden) {
        closeMenu()
        trigger.focus()
      }
    }
    trigger.addEventListener('click', toggleMenu)
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    this.selectionMenuCleanup = () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }

    panel.append(previewItem, cleanItem, dissolveItem, renameItem)
    menu.append(trigger, panel)
    group.append(divider, menu)
    row.insertBefore(group, cancelBtn)
    this.selectionTools = group
  }

  /**
   * 设置页面标题为当前目录路径
   */
  private setDocumentTitle(path: StoragePathItem[]) {
    const names = path
      .map(item => item.name)
      .filter(name => name && name !== '根目录')
    const title = [...names].reverse().join(' < ')
    if (title && top?.document) {
      top.document.title = title
    }
  }

  /**
   * 更新返回目录按钮显示
   * @description 与旧版一致：非根目录均显示返回按钮（回到父目录）
   */
  private updateBackButton(path: StoragePathItem[]) {
    const current = path[path.length - 1]
    const atRoot = !current || current.cid === '0' || path.length <= 1
    if (atRoot) {
      this.removeBackButton()
    }
    else if (!this.backButton) {
      this.addBackButton()
    }
  }

  /**
   * 添加返回目录按钮（插到所有脚本按钮之后，工具栏末尾）
   */
  private addBackButton() {
    const button = this.createToolbarButton(
      '<span class="master-toolbar-btn__icon">←</span><span>返回目录</span>',
      '返回目录',
      false,
    )
    button.addEventListener('click', () => {
      /** 返回父目录（父为根目录时同样返回） */
      const parent = this.path[this.path.length - 2]
      if (parent?.cid) {
        location.href = `/storage/allfiles?cid=${parent.cid}&mode=wangpan`
      }
    })

    /** 插到最后一个脚本按钮之后（工具栏末尾）；无脚本按钮时退回「新建」之后 */
    const insertAfter = this.lastToolButton ?? this.anchor
    if (insertAfter) {
      insertAfter.insertAdjacentElement('afterend', this.wrapToolbarButton(button))
    }
    this.backButton = button
  }

  /**
   * 删除返回目录按钮
   */
  private removeBackButton() {
    const wrapper = this.backButton?.parentElement
    wrapper?.remove()
    if (wrapper) {
      this.toolbarWrappers.delete(wrapper)
    }
    this.backButton = null
  }

  /**
   * 创建工具栏按钮（样式与「新建」按钮一致）
   */
  private createToolbarButton(
    innerHTML: string,
    title: string,
    active: boolean,
  ): HTMLButtonElement {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = `master-toolbar-btn${active ? ' active' : ''}`
    button.title = title
    button.innerHTML = innerHTML
    return button
  }

  /**
   * 包裹按钮（与原生「新建」按钮同构：DIV.relative > button）
   */
  private wrapToolbarButton(button: HTMLButtonElement): HTMLDivElement {
    const wrapper = document.createElement('div')
    wrapper.className = 'relative'
    wrapper.append(button)
    this.toolbarWrappers.add(wrapper)
    return wrapper
  }
}
