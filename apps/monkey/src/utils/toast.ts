/**
 * 轻量 Toast 提示
 * @description 页面内右上角弹框提示（不依赖 Vue，旧版 Mod 与新版 TS 类均可使用），
 * 自动淡入淡出并移除
 */

/** Toast 类型 */
export type ToastType = 'info' | 'success' | 'warning'

/** Toast 默认时长（毫秒） */
export const TOAST_DURATION_MS = 2500

/** 缩略图开关提示的替换标识 */
export const PREVIEW_TOGGLE_TOAST_KEY = 'preview-toggle'

/** Toast 可选配置 */
export type ToastOptions = Readonly<{
  /** 显示时长（毫秒） */
  duration?: number
  /** 相同标识的活动提示会被新提示立即替换 */
  replaceKey?: string
}>

/** Toast 容器节点 */
let toastContainer: HTMLDivElement | null = null

/** 可替换 Toast 的立即销毁函数 */
const activeToastDestroyers = new Map<string, () => void>()

/** 是否已注入样式 */
let styleInjected = false

/**
 * 生成开关状态提示文案
 * @param enabled 是否已开启
 * @returns 提示文案
 */
export function buildPreviewToggleMessage(enabled: boolean): string {
  return enabled ? '缩略图已开启' : '缩略图已关闭'
}

/**
 * 注入 Toast 样式
 */
function injectToastStyle() {
  if (styleInjected) {
    return
  }
  styleInjected = true
  const style = document.createElement('style')
  style.textContent = `
.master-toast-wrap {
  position: fixed;
  /* 顶部居中（顶部导航栏下方，避免遮挡） */
  top: 72px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 2147483000;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  pointer-events: none;
}
.master-toast {
  min-width: 160px;
  max-width: 320px;
  padding: 10px 16px;
  border-radius: 8px;
  font-size: 13px;
  line-height: 1.4;
  color: #fff;
  background: rgba(15, 23, 42, 0.92);
  border-left: 3px solid #2777f8;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
  opacity: 0;
  transform: translateY(-8px);
  transition: opacity 0.25s ease, transform 0.25s ease;
}
.master-toast.master-toast--success {
  border-left-color: #22c55e;
}
.master-toast.master-toast--warning {
  border-left-color: #f59e0b;
}
.master-toast.master-toast--show {
  opacity: 1;
  transform: translateY(0);
}
.master-toast.master-toast--hide {
  opacity: 0;
  transform: translateY(-8px);
}
`
  ;(document.head ?? document.documentElement).append(style)
}

/**
 * 获取 Toast 容器（懒创建）
 */
function getToastContainer(): HTMLDivElement {
  injectToastStyle()
  if (!toastContainer || !toastContainer.isConnected) {
    toastContainer = document.createElement('div')
    toastContainer.className = 'master-toast-wrap'
    document.body.append(toastContainer)
  }
  return toastContainer
}

/**
 * 显示 Toast 提示
 * @param message 提示内容
 * @param type 提示类型
 * @param options 显示时长或可选配置；数字参数保持旧调用兼容
 * @returns 移除函数
 */
export function showToast(
  message: string,
  type: ToastType = 'info',
  options: number | ToastOptions = TOAST_DURATION_MS,
): () => void {
  const duration = typeof options === 'number'
    ? options
    : options.duration ?? TOAST_DURATION_MS
  const replaceKey = typeof options === 'number' ? undefined : options.replaceKey

  /** 新提示立即顶替同标识旧提示，不保留旧提示的淡出占位 */
  if (replaceKey) {
    activeToastDestroyers.get(replaceKey)?.()
  }

  const container = getToastContainer()
  const toast = document.createElement('div')
  toast.className = `master-toast master-toast--${type}`
  toast.textContent = message
  container.append(toast)

  let hideStarted = false
  let destroyed = false
  let hideTimer: ReturnType<typeof setTimeout> | undefined
  let removeTimer: ReturnType<typeof setTimeout> | undefined

  const showFrame = requestAnimationFrame(() => {
    if (!destroyed) {
      toast.classList.add('master-toast--show')
    }
  })

  /** 立即销毁节点并清理全部异步任务，用于同标识提示替换 */
  const destroy = () => {
    if (destroyed) {
      return
    }
    destroyed = true
    cancelAnimationFrame(showFrame)
    if (hideTimer) {
      clearTimeout(hideTimer)
    }
    if (removeTimer) {
      clearTimeout(removeTimer)
    }
    toast.remove()
    if (replaceKey && activeToastDestroyers.get(replaceKey) === destroy) {
      activeToastDestroyers.delete(replaceKey)
    }
  }

  /** 常规移除保留淡出动画 */
  const remove = () => {
    if (hideStarted || destroyed) {
      return
    }
    hideStarted = true
    toast.classList.remove('master-toast--show')
    toast.classList.add('master-toast--hide')
    removeTimer = setTimeout(destroy, 250)
  }

  hideTimer = setTimeout(remove, duration)
  if (replaceKey) {
    activeToastDestroyers.set(replaceKey, destroy)
  }
  return remove
}
