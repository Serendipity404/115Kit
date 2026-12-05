import type { FileListPageWindow } from './refreshButton.utils'
import { GM_addStyle, unsafeWindow } from '$'
import { addIcon } from 'iconify-icon'
import { ICON_REFRESH, ICON_REFRESH_DATA } from '@/icons'
import { appLogger } from '@/utils/logger'
import { isNewPage } from '@/utils/pageVersion'
import { showToast } from '@/utils/toast'
import {
  getRefreshButtonCopy,
  getRefreshSuccessMessage,
  invokeFileListRefresh,
} from './refreshButton.utils'

/** 日志 */
const logger = appLogger.sub('RefreshButton')

/** 图标数据随脚本注册，避免页面无法访问 Iconify API 时按钮留白 */
addIcon(ICON_REFRESH, ICON_REFRESH_DATA)

/** 按钮 class */
const REFRESH_BTN_CLASS = 'master-refresh-btn'

/** 全局挂载标记（脚本可能多次执行，避免重复挂载） */
const MOUNTED_KEY = '__115master_refresh_btn_mounted__'

/** 刷新按钮样式（新旧版通用） */
GM_addStyle(`
.master-refresh-btn {
  position: fixed;
  right: 22px;
  bottom: 22px;
  z-index: 2147482000;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0;
  width: 44px;
  height: 44px;
  padding: 0 12px !important;
  overflow: hidden;
  box-sizing: border-box;
  color: #4b5563 !important;
  background: rgba(248, 247, 255, 0.96) !important;
  border: 1px solid rgba(124, 58, 237, 0.24) !important;
  border-radius: 14px;
  box-shadow:
    0 10px 28px rgba(31, 41, 55, 0.16),
    0 3px 10px rgba(124, 58, 237, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.95);
  backdrop-filter: blur(12px);
  cursor: pointer;
  white-space: nowrap;
  transition:
    width 0.2s cubic-bezier(0.2, 0.8, 0.2, 1),
    color 0.15s ease,
    background-color 0.15s ease,
    border-color 0.15s ease,
    box-shadow 0.15s ease,
    transform 0.15s ease;
}
.master-refresh-btn:hover,
.master-refresh-btn:focus-visible,
.master-refresh-btn--spinning {
  width: 104px;
  gap: 8px;
  color: #6d28d9 !important;
  background: rgba(250, 247, 255, 0.99) !important;
  border-color: rgba(124, 58, 237, 0.42) !important;
  box-shadow:
    0 12px 30px rgba(31, 41, 55, 0.15),
    0 3px 9px rgba(109, 40, 217, 0.1),
    inset 0 1px 0 #fff;
}
.master-refresh-btn:hover {
  transform: translateY(-2px);
}
.master-refresh-btn:active {
  transform: translateY(0) scale(0.98);
}
.master-refresh-btn:focus-visible {
  outline: 3px solid rgba(139, 92, 246, 0.22);
  outline-offset: 3px;
}
.master-refresh-btn:disabled {
  cursor: wait;
  opacity: 1;
}
.master-refresh-btn__icon {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  color: #7c3aed;
  font-size: 20px;
  line-height: 1;
}
.master-refresh-btn__label {
  max-width: 0;
  overflow: hidden;
  opacity: 0;
  color: currentColor;
  font-size: 13px;
  font-weight: 600;
  transform: translateX(6px);
  transition:
    max-width 0.2s ease,
    opacity 0.15s ease,
    transform 0.2s ease;
}
.master-refresh-btn:hover .master-refresh-btn__label,
.master-refresh-btn:focus-visible .master-refresh-btn__label,
.master-refresh-btn--spinning .master-refresh-btn__label {
  max-width: 52px;
  opacity: 1;
  transform: translateX(0);
}
.master-refresh-btn--spinning .master-refresh-btn__icon {
  animation: master-refresh-spin 0.8s linear infinite;
}
@keyframes master-refresh-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
@media (max-width: 640px) {
  .master-refresh-btn,
  .master-refresh-btn:hover,
  .master-refresh-btn:focus-visible,
  .master-refresh-btn--spinning {
    right: 14px;
    bottom: 14px;
    width: 44px;
    gap: 0;
  }
  .master-refresh-btn__label {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .master-refresh-btn,
  .master-refresh-btn__label {
    transition: none;
  }
  .master-refresh-btn--spinning .master-refresh-btn__icon {
    animation: none;
  }
}
`)

/**
 * 局部刷新文件列表
 * @description 新版：调用官方 React store 的 refreshAllFilesFileList；
 * 旧版：调用 iframe 内 Main.ReInstance({ refresh: true })。
 * 均只刷新文件列表，不整页刷新。
 * 注意：官方全局在页面主世界，需用 unsafeWindow 读取（沙箱 window 代理读不到）。
 */
export async function refreshFileList(): Promise<boolean> {
  const pageWindow = (unsafeWindow ?? window) as unknown as FileListPageWindow
  const newPage = isNewPage()
  const refreshed = await invokeFileListRefresh(pageWindow, newPage)
  if (!refreshed) {
    logger.warn(
      newPage
        ? '新版 refreshAllFilesFileList 不可用'
        : '旧版 Main.ReInstance 不可用',
    )
  }
  return refreshed
}

/**
 * 挂载右下角局部刷新按钮
 * @param onRefresh 官方刷新完成后的脚本侧回调，返回重试的视频预览数量
 * @returns 销毁函数（移除按钮并清理挂载标记）
 */
export function mountRefreshButton(
  onRefresh?: () => Promise<number | void>,
): () => void {
  const globalObj = window as unknown as Record<string, unknown>
  // 幂等：脚本多次执行/重复挂载时跳过
  if (globalObj[MOUNTED_KEY]) {
    return () => {}
  }
  const button = document.createElement('button')
  button.type = 'button'
  button.className = REFRESH_BTN_CLASS
  const icon = document.createElement('iconify-icon')
  icon.className = 'master-refresh-btn__icon'
  icon.setAttribute('icon', ICON_REFRESH)
  icon.setAttribute('noobserver', '')
  icon.setAttribute('aria-hidden', 'true')
  const label = document.createElement('span')
  label.className = 'master-refresh-btn__label'
  label.setAttribute('aria-hidden', 'true')
  button.append(icon, label)

  let refreshing = false
  const syncCopy = () => {
    const copy = getRefreshButtonCopy(refreshing)
    label.textContent = copy.label
    button.title = copy.title
    button.setAttribute('aria-label', copy.ariaLabel)
  }
  syncCopy()
  button.addEventListener('click', async () => {
    if (refreshing) {
      return
    }
    refreshing = true
    button.classList.add('master-refresh-btn--spinning')
    button.disabled = true
    syncCopy()
    try {
      const ok = await refreshFileList()
      if (ok) {
        /** 官方刷新完成后，同步脚本侧数据并按需重试失败预览 */
        const retriedPreviewCount = await onRefresh?.() ?? 0
        showToast(getRefreshSuccessMessage(retriedPreviewCount), 'success')
      }
      else {
        showToast('刷新失败，请手动刷新页面', 'warning')
      }
    }
    catch (error) {
      logger.error('刷新失败', error)
      showToast('刷新失败，请手动刷新页面', 'warning')
    }
    finally {
      refreshing = false
      button.classList.remove('master-refresh-btn--spinning')
      button.disabled = false
      syncCopy()
    }
  })

  document.body.append(button)
  globalObj[MOUNTED_KEY] = true

  return () => {
    button.remove()
    globalObj[MOUNTED_KEY] = false
  }
}
