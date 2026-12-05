import type { TopRootSearchParams } from '@/pages/home/global'
import type { VideoPlayerMenuController } from '@/utils/videoPlayerMenu'
import { unsafeWindow } from '$'
import { BaseMod } from '@/pages/home/BaseMod'
import { openBatchRenameDialog } from '@/pages/storage/features/BatchRenameDialog/batchRenameDialog'
import { openDissolveDialog } from '@/pages/storage/features/DissolveDialog/dissolveDialog'
import { openCleanDialog } from '@/pages/storage/features/fileToolsDialog'
import { mountRefreshButton } from '@/pages/storage/features/refreshButton'
import {
  buildPreviewToggleMessage,
  PREVIEW_TOGGLE_TOAST_KEY,
  showToast,
} from '@/utils/toast'
import { getUrlParams } from '@/utils/url'
import { userSettings } from '@/utils/userSettings'
import { createVideoPlayerMenu } from '@/utils/videoPlayerMenu'
import { openOfflineTask } from './openOfflineTask'
import './index.css'
import 'iconify-icon'

/**
 * 顶部导航栏修改器
 * @description
 * 1. 添加自定义的云下载一级按钮
 * 2. 删除官方的云下载按钮
 * 3. 云下载按钮免除刷新重定向
 * 4. 添加预览切换开关
 */
export class TopHeaderMod extends BaseMod {
  /** 脚本追加的按钮（勾选时迁移到路径栏右侧） */
  private masterButtons: HTMLElement[] = []
  /** 勾选时脚本按钮的临时容器 */
  private selectedContainer: HTMLElement | null = null
  /** 勾选状态监听 */
  private selectedObserver: MutationObserver | null = null
  /** 当前是否处于勾选状态 */
  private selected = false
  /** 多选工具菜单注册在 document 上的事件清理函数 */
  private selectedMenuCleanup: (() => void) | null = null
  /** 刷新按钮销毁函数 */
  private stopRefreshButton: (() => void) | null = null
  /** 默认播放器菜单 */
  private playerMenu: VideoPlayerMenuController | null = null

  constructor() {
    super()
    this.init()
  }

  /** 顶部导航栏节点 */
  get topHeaderNode() {
    return document.querySelector(unsafeWindow.Main.CONFIG.TopPanelBox)
      ?.firstElementChild as HTMLElement
  }

  /** 销毁 */
  destroy() {
    this.selectedObserver?.disconnect()
    this.selectedObserver = null
    this.restoreButtons()
    this.stopRefreshButton?.()
    this.stopRefreshButton = null
    this.playerMenu?.destroy()
    this.playerMenu = null
  }

  /** 初始化 */
  private init() {
    if (!this.topHeaderNode)
      return
    const params = getUrlParams<TopRootSearchParams>(
      top?.window.location.search ?? '',
    )
    if (params.mode === 'search') {
      return
    }
    this.deleteOfficialDownloadButton()
    this.addMasterOfflineTaskButton()
    this.addPreviewSwitchButton()
    this.addDefaultVideoPlayerMenu()
    this.addCleanFilesButton()
    this.addDissolveButton()
    this.addBatchRenameButton()
    this.stopRefreshButton = mountRefreshButton()
    this.fixContextMenuPosition('upload_btn_add_dir')
    this.fixContextMenuPosition('create_new_add_dir')
    this.initSelectedWatch()
  }

  /**
   * 监听勾选状态：官方操作条（#js_operate_box）出现时把脚本按钮
   * 迁移到路径栏右侧，避免与操作条重叠；消失时恢复原位
   */
  private initSelectedWatch() {
    const topPanel = this.topHeaderNode?.parentElement
    if (!topPanel) {
      return
    }
    this.selectedObserver = new MutationObserver(() => {
      const operateBox = topPanel.querySelector('#js_operate_box')
      const visible = !!operateBox
        && getComputedStyle(operateBox).display !== 'none'
      if (visible && !this.selected) {
        this.selected = true
        this.moveToSelectedBar()
      }
      else if (!visible && this.selected) {
        this.selected = false
        this.restoreButtons()
      }
    })
    this.selectedObserver.observe(topPanel, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class'],
    })
    /**
     * 初始状态（页面加载即已勾选的情况）
     */
    const operateBox = topPanel.querySelector('#js_operate_box')
    this.selected = !!operateBox
      && getComputedStyle(operateBox).display !== 'none'
    if (this.selected) {
      this.moveToSelectedBar()
    }
  }

  /**
   * 勾选时在路径栏右侧创建单一「工具」菜单
   */
  private moveToSelectedBar() {
    const pathBox = document.querySelector('#js_top_header_file_path_box')
    if (!pathBox || this.selectedContainer) {
      return
    }

    const container = document.createElement('div')
    container.className = 'master-selected-actions'
    /** 阻止旧版路径栏的委托点击处理取消当前多选状态 */
    const stopOfficialEvent = (event: Event) => {
      event.preventDefault()
      event.stopPropagation()
    }
    container.addEventListener('pointerdown', stopOfficialEvent)
    container.addEventListener('mousedown', stopOfficialEvent)
    container.addEventListener('click', stopOfficialEvent)

    const menu = document.createElement('div')
    menu.className = 'master-selected-menu'

    const trigger = document.createElement('button')
    trigger.type = 'button'
    trigger.className = 'master-selected-menu__trigger'
    trigger.title = '115Master 工具'
    trigger.setAttribute('aria-haspopup', 'menu')
    trigger.setAttribute('aria-expanded', 'false')
    trigger.innerHTML = `
      <iconify-icon icon="material-symbols:wand-stars-outline-rounded" noobserver></iconify-icon>
      <span>工具</span>
      <iconify-icon class="master-selected-menu__chevron" icon="material-symbols:keyboard-arrow-down-rounded" noobserver></iconify-icon>
    `

    const panel = document.createElement('div')
    panel.className = 'master-selected-menu__panel'
    panel.setAttribute('role', 'menu')
    panel.hidden = true

    const closeMenu = () => {
      panel.hidden = true
      trigger.classList.remove('active')
      trigger.setAttribute('aria-expanded', 'false')
    }
    const syncPreviewState = () => {
      const item = panel.querySelector<HTMLElement>('[data-tool="preview"]')
      const state = item?.querySelector<HTMLElement>('.master-selected-menu__state')
      const icon = item?.querySelector('iconify-icon')
      const enabled = userSettings.value.enableFilelistPreview
      item?.classList.toggle('active', enabled)
      item?.setAttribute('aria-checked', String(enabled))
      icon?.setAttribute(
        'icon',
        enabled ? 'material-symbols:preview-rounded' : 'material-symbols:preview-off-rounded',
      )
      if (state) {
        state.textContent = enabled ? '已开启' : '已关闭'
      }
    }
    const toggleMenu = () => {
      const open = panel.hidden
      if (open) {
        syncPreviewState()
      }
      panel.hidden = !open
      trigger.classList.toggle('active', open)
      trigger.setAttribute('aria-expanded', String(open))
    }
    const createMenuItem = (
      tool: string,
      icon: string,
      label: string,
      title: string,
      sourceSelector: string,
    ) => {
      const item = document.createElement('button')
      item.type = 'button'
      item.className = 'master-selected-menu__item'
      item.dataset.tool = tool
      item.title = title
      item.setAttribute('role', 'menuitem')
      item.innerHTML = `
        <iconify-icon icon="${icon}" noobserver></iconify-icon>
        <span class="master-selected-menu__label">${label}</span>
      `
      item.addEventListener('click', () => {
        closeMenu()
        this.masterButtons.find(button => button.matches(sourceSelector))?.click()
        if (tool === 'preview') {
          syncPreviewState()
        }
      })
      return item
    }

    const offlineItem = createMenuItem(
      'offline',
      'material-symbols:cloud-download-outline-rounded',
      '云下载',
      '添加云下载任务',
      '.master-offline-task-btn',
    )
    const previewItem = createMenuItem(
      'preview',
      'material-symbols:preview-rounded',
      '缩略图',
      '切换文件列表缩略图',
      '.master-preview-switch-btn',
    )
    previewItem.setAttribute('role', 'menuitemcheckbox')
    const previewState = document.createElement('span')
    previewState.className = 'master-selected-menu__state'
    previewItem.append(previewState)
    const cleanItem = createMenuItem(
      'clean',
      'material-symbols:delete-outline-rounded',
      '清理文件',
      '按条件清理当前目录文件',
      '.master-clean-btn',
    )
    const dissolveItem = createMenuItem(
      'dissolve',
      'material-symbols:folder-delete-outline-rounded',
      '解散子目录',
      '递归汇总子目录文件，并安全删除已清空目录',
      '.master-dissolve-btn',
    )
    const renameItem = createMenuItem(
      'rename',
      'material-symbols:drive-file-rename-outline-rounded',
      '批量重命名',
      '重命名当前勾选的文件与文件夹',
      '.master-batch-rename-btn',
    )

    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !container.contains(event.target)) {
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
    this.selectedMenuCleanup = () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }

    panel.append(offlineItem, previewItem, cleanItem, dissolveItem, renameItem)
    menu.append(trigger, panel)
    container.append(menu)
    pathBox.append(container)
    this.selectedContainer = container
    syncPreviewState()
  }

  /**
   * 取消勾选时移除临时工具菜单，普通工具栏按钮始终保留在原位
   */
  private restoreButtons() {
    this.selectedMenuCleanup?.()
    this.selectedMenuCleanup = null
    this.selectedContainer?.remove()
    this.selectedContainer = null
  }

  /** 删除官方的离线任务按钮 */
  private deleteOfficialDownloadButton() {
    const downloadButton = this.topHeaderNode?.querySelector(
      '.button[menu=\'offline_task\']',
    )
    if (downloadButton) {
      downloadButton.remove()
    }
  }

  /** 添加 Master 离线任务按钮 */
  private addMasterOfflineTaskButton() {
    const button = this.createMasterOfflineTaskButton()
    this.topHeaderNode?.prepend(button)
    this.masterButtons.push(button)
  }

  /** 创建 Master 离线任务按钮 */
  private createMasterOfflineTaskButton() {
    const button = document.createElement('a')
    button.classList.add('button', 'master-offline-task-btn')
    button.href = 'javascript:void(0)'
    button.innerHTML = `
            <i class="icon-operate ifo-linktask"></i>
            <span>云下载</span>
        `
    button.style.background = '#3a4783'
    button.style.borderColor = '#3a4783'
    button.onclick = () => {
      openOfflineTask()
    }
    return button
  }

  /** 添加预览切换开关 */
  private addPreviewSwitchButton() {
    const button = this.createPreviewSwitchButton()
    this.topHeaderNode?.append(button)
    this.masterButtons.push(button)
  }

  /** 创建预览切换开关 */
  private createPreviewSwitchButton() {
    const value = userSettings.value.enableFilelistPreview
    const button = document.createElement('a')
    button.classList.add('button', 'btn-line', 'master-preview-switch-btn')
    if (value) {
      button.classList.add('active')
    }
    button.setAttribute('title', '缩略图开关')
    button.href = 'javascript:void(0)'
    button.innerHTML = `
      <iconify-icon class="preview-off" icon="material-symbols:preview-off" noobserver></iconify-icon>
      <iconify-icon class="preview-on" icon="material-symbols:preview" noobserver></iconify-icon>
    `
    button.onclick = () => {
      const next = !userSettings.value.enableFilelistPreview
      userSettings.value.enableFilelistPreview = next
      button.classList.toggle('active')
      showToast(buildPreviewToggleMessage(next), next ? 'success' : 'info', {
        replaceKey: PREVIEW_TOGGLE_TOAST_KEY,
      })
    }
    return button
  }

  /** 添加默认播放器选择菜单 */
  private addDefaultVideoPlayerMenu() {
    const menu = createVideoPlayerMenu()
    menu.trigger.classList.add('button', 'btn-line')
    this.topHeaderNode?.append(menu.element)
    this.masterButtons.push(menu.element)
    this.playerMenu = menu
  }

  /**
   * 添加「清理文件」按钮（缩略图按钮后）
   */
  private addCleanFilesButton() {
    const button = document.createElement('a')
    button.classList.add('button', 'btn-line', 'master-clean-btn')
    button.setAttribute('title', '按条件清理当前目录文件')
    button.href = 'javascript:void(0)'
    button.innerHTML = `
      <iconify-icon icon="material-symbols:delete-outline" noobserver></iconify-icon>
      <span>清理文件</span>
    `
    button.onclick = () => {
      openCleanDialog(this.getCid())
    }
    this.topHeaderNode?.append(button)
    this.masterButtons.push(button)
  }

  /**
   * 添加「解散子目录」按钮（缩略图按钮后）
   */
  private addDissolveButton() {
    const button = document.createElement('a')
    button.classList.add('button', 'btn-line', 'master-dissolve-btn')
    button.setAttribute('title', '递归汇总子目录文件，并安全删除已清空目录')
    button.href = 'javascript:void(0)'
    button.innerHTML = `
      <iconify-icon icon="material-symbols:folder-delete-outline" noobserver></iconify-icon>
      <span>解散子目录</span>
    `
    button.onclick = () => {
      void openDissolveDialog(this.getCid())
    }
    this.topHeaderNode?.append(button)
    this.masterButtons.push(button)
  }

  /** 添加「批量重命名」按钮（紧跟解散子目录） */
  private addBatchRenameButton() {
    const button = document.createElement('a')
    button.classList.add('button', 'btn-line', 'master-batch-rename-btn')
    button.setAttribute('title', '批量重命名勾选项；未勾选时处理当前目录全部项目')
    button.href = 'javascript:void(0)'
    button.innerHTML = `
      <iconify-icon icon="material-symbols:drive-file-rename-outline-rounded" noobserver></iconify-icon>
      <span>批量重命名</span>
    `
    button.onclick = () => {
      openBatchRenameDialog(this.getCid())
    }
    this.topHeaderNode?.append(button)
    this.masterButtons.push(button)
  }

  /**
   * 获取当前目录 id（顶层 URL 参数）
   */
  private getCid(): string {
    const params = getUrlParams<TopRootSearchParams>(
      top?.window.location.search ?? '',
    )
    return params.cid?.toString() ?? '0'
  }

  /** 修正右键菜单位置 */
  private fixContextMenuPosition(name: string) {
    const tabNode = document.querySelector<HTMLElement>(
      `[data-dropdown-tab="${name}"]`,
    )
    const contextMenuNode = document.querySelector<HTMLElement>(
      `[data-dropdown-content="${name}"]`,
    )
    if (!tabNode || !contextMenuNode)
      return
    const tabRect = tabNode.getBoundingClientRect()
    contextMenuNode.style.left = `${tabRect.left}px`
  }
}
