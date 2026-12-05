import type { App } from 'vue'
import { unsafeWindow } from '$'
import { createApp } from 'vue'
import mainStyles from '@/styles/main.css?inline'
import BatchRenameDialog from './index.vue'

const GLOBAL_STATE_KEY = '__115master_batch_rename_dialog__'

export interface BatchRenameDialogOptions {
  onRefresh?: () => Promise<void>
}

interface BatchRenameDialogState {
  app: App
  container: HTMLElement
}

function getGlobalStateHost(): Record<string, BatchRenameDialogState | undefined> {
  return (unsafeWindow ?? window) as unknown as Record<
    string,
    BatchRenameDialogState | undefined
  >
}

export function closeBatchRenameDialog(): void {
  const host = getGlobalStateHost()
  const state = host[GLOBAL_STATE_KEY]
  state?.app.unmount()
  state?.container.remove()
  host[GLOBAL_STATE_KEY] = undefined
  document
    .querySelectorAll('[data-115master-batch-rename-dialog]')
    .forEach(container => container.remove())
}

export function openBatchRenameDialog(
  cid: string,
  options?: BatchRenameDialogOptions,
): void {
  closeBatchRenameDialog()

  const container = document.createElement('div')
  container.setAttribute('data-115master-batch-rename-dialog', '')
  const shadowRoot = container.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = mainStyles
  const root = document.createElement('div')
  root.setAttribute('data-theme', 'light')
  shadowRoot.append(style, root)
  document.body.append(container)

  const app = createApp(BatchRenameDialog, {
    cid,
    onRefresh: options?.onRefresh,
    onClose: closeBatchRenameDialog,
  })
  app.mount(root)
  getGlobalStateHost()[GLOBAL_STATE_KEY] = { app, container }
}
