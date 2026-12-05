/**
 * 新版 115 页面 DOM 工具
 */

/**
 * 等待选择器匹配的元素出现
 * @param selector CSS 选择器
 * @param timeout 超时时间（毫秒）
 * @param root 根节点
 * @returns 匹配元素，超时返回 null
 */
export function waitForSelector<T extends Element>(
  selector: string,
  timeout = 15000,
  root: ParentNode = document,
): Promise<T | null> {
  return new Promise((resolve) => {
    const existing = root.querySelector(selector)
    if (existing) {
      resolve(existing as T)
      return
    }

    let settled = false
    const observer = new MutationObserver(() => {
      const el = root.querySelector(selector)
      if (el) {
        settled = true
        observer.disconnect()
        resolve(el as T)
      }
    })
    observer.observe(root, {
      childList: true,
      subtree: true,
    })
    setTimeout(() => {
      if (!settled) {
        observer.disconnect()
        resolve(null)
      }
    }, timeout)
  })
}

/**
 * 等待包含指定文本的元素出现
 * @param text 文本内容
 * @param tag 元素标签
 * @param timeout 超时时间（毫秒）
 * @returns 匹配元素，超时返回 null
 */
export function waitForElementByText<T extends HTMLElement>(
  text: string,
  tag = 'button',
  timeout = 15000,
): Promise<T | null> {
  return new Promise((resolve) => {
    const match = (): T | null => {
      const els = Array.from(document.querySelectorAll<T>(tag))
      return els.find(el => el.textContent?.includes(text)) ?? null
    }

    const existing = match()
    if (existing) {
      resolve(existing)
      return
    }

    let settled = false
    const observer = new MutationObserver(() => {
      const el = match()
      if (el) {
        settled = true
        observer.disconnect()
        resolve(el)
      }
    })
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    })
    setTimeout(() => {
      if (!settled) {
        observer.disconnect()
        resolve(null)
      }
    }, timeout)
  })
}

/**
 * 监听 SPA 路由变化
 * @description Next.js 客户端导航通过 history.pushState/replaceState 改变 URL，
 * 需要拦截这些方法并在变化时回调
 * @param callback 路由变化回调
 * @returns 取消监听函数
 */
export function watchUrlChange(callback: () => void): () => void {
  let lastUrl = window.location.href
  const handle = () => {
    if (window.location.href !== lastUrl) {
      lastUrl = window.location.href
      callback()
    }
  }

  const originalPushState = history.pushState
  const originalReplaceState = history.replaceState
  history.pushState = function (...args) {
    const result = originalPushState.apply(this, args)
    handle()
    return result
  }
  history.replaceState = function (...args) {
    const result = originalReplaceState.apply(this, args)
    handle()
    return result
  }
  window.addEventListener('popstate', handle)
  window.addEventListener('hashchange', handle)

  return () => {
    history.pushState = originalPushState
    history.replaceState = originalReplaceState
    window.removeEventListener('popstate', handle)
    window.removeEventListener('hashchange', handle)
  }
}
