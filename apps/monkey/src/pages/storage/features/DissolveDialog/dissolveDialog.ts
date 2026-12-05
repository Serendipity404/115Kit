import type { App } from 'vue'
import { unsafeWindow } from '$'
import { createApp } from 'vue'
import mainStyles from '@/styles/main.css?inline'
import DissolveDialog from './index.vue'

const GLOBAL_STATE_KEY = '__115master_dissolve_dialog__'

export interface DissolveDialogOptions {
  onRefresh?: () => Promise<void>
}

interface DissolveDialogState {
  app: App
  container: HTMLElement
}

function getGlobalStateHost(): Record<string, DissolveDialogState | undefined> {
  return (unsafeWindow ?? window) as unknown as Record<
    string,
    DissolveDialogState | undefined
  >
}

export function closeDissolveDialog(): void {
  const host = getGlobalStateHost()
  const state = host[GLOBAL_STATE_KEY]
  state?.app.unmount()
  state?.container.remove()
  host[GLOBAL_STATE_KEY] = undefined
  document
    .querySelectorAll('[data-115master-dissolve-dialog]')
    .forEach(container => container.remove())
}

export function openDissolveDialog(
  cid: string,
  options?: DissolveDialogOptions,
): void {
  closeDissolveDialog()

  const container = document.createElement('div')
  container.setAttribute('data-115master-dissolve-dialog', '')
  const shadowRoot = container.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = mainStyles
  const root = document.createElement('div')
  root.setAttribute('data-theme', 'light')
  shadowRoot.append(style, root)
  document.body.append(container)

  const app = createApp(DissolveDialog, {
    cid,
    onRefresh: options?.onRefresh,
    onClose: closeDissolveDialog,
  })
  app.mount(root)
  getGlobalStateHost()[GLOBAL_STATE_KEY] = { app, container }
}
