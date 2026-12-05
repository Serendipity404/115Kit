import type { App } from 'vue'
import { unsafeWindow } from '$'
import { createApp } from 'vue'
import mainStyles from '@/styles/main.css?inline'
import { getStorageCid, isNewPage } from '@/utils/pageVersion'
import { resolveCloudDownloadCurrentDirectoryId } from './cloudDownloadDialog.utils'
import CloudDownloadDialog from './index.vue'

const GLOBAL_STATE_KEY = '__115master_cloud_download_dialog__'

function createDialogStyleSheet(): CSSStyleSheet | null {
  if (typeof CSSStyleSheet === 'undefined') {
    return null
  }
  try {
    const styleSheet = new CSSStyleSheet()
    styleSheet.replaceSync(mainStyles)
    return styleSheet
  }
  catch {
    return null
  }
}

/** 在工具栏初始化阶段预解析样式，避免首次点击时阻塞弹框首屏。 */
const dialogStyleSheet = createDialogStyleSheet()

interface CloudDownloadDialogState {
  app: App
  container: HTMLElement
}

export interface OpenCloudDownloadDialogOptions {
  initialLink?: string
  currentCid?: string
}

function getGlobalStateHost(): Record<string, CloudDownloadDialogState | undefined> {
  return (unsafeWindow ?? window) as unknown as Record<
    string,
    CloudDownloadDialogState | undefined
  >
}

/** 关闭并销毁当前云下载弹框 */
export function closeCloudDownloadDialog(): void {
  const host = getGlobalStateHost()
  const state = host[GLOBAL_STATE_KEY]
  state?.app.unmount()
  state?.container.remove()
  host[GLOBAL_STATE_KEY] = undefined
  // 兜底移除旧版本或异常执行残留的挂载节点
  document
    .querySelectorAll('[data-115master-cloud-download-dialog]')
    .forEach(container => container.remove())
}

/** 在新旧页面打开统一的脚本自有云下载弹框。 */
export function openCloudDownloadDialog(
  options: OpenCloudDownloadDialogOptions = {},
): void {
  closeCloudDownloadDialog()

  const newPage = isNewPage()
  const currentCid = resolveCloudDownloadCurrentDirectoryId({
    explicitCid: options.currentCid,
    newPage,
    storageCid: newPage ? getStorageCid() : undefined,
  })

  const container = document.createElement('div')
  container.setAttribute('data-115master-cloud-download-dialog', '')
  const shadowRoot = container.attachShadow({ mode: 'open' })
  const root = document.createElement('div')
  root.setAttribute('data-theme', 'light')
  if (dialogStyleSheet) {
    shadowRoot.adoptedStyleSheets = [dialogStyleSheet]
    shadowRoot.append(root)
  }
  else {
    const style = document.createElement('style')
    style.textContent = mainStyles
    shadowRoot.append(style, root)
  }
  document.body.append(container)

  const app = createApp(CloudDownloadDialog, {
    initialLink: options.initialLink ?? '',
    currentCid,
    onClose: closeCloudDownloadDialog,
  })
  app.mount(root)
  getGlobalStateHost()[GLOBAL_STATE_KEY] = { app, container }
}
