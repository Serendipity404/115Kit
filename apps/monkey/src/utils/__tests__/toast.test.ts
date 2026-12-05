import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

class FakeClassList {
  private readonly values = new Set<string>()

  add(...tokens: string[]) {
    tokens.forEach(token => this.values.add(token))
  }

  remove(...tokens: string[]) {
    tokens.forEach(token => this.values.delete(token))
  }
}

class FakeElement {
  className = ''
  textContent = ''
  isConnected: boolean
  readonly children: FakeElement[] = []
  readonly classList = new FakeClassList()
  private parent: FakeElement | null = null

  constructor(isConnected = false) {
    this.isConnected = isConnected
  }

  append(...nodes: FakeElement[]) {
    nodes.forEach((node) => {
      node.remove()
      node.parent = this
      node.isConnected = this.isConnected
      this.children.push(node)
    })
  }

  remove() {
    if (this.parent) {
      const index = this.parent.children.indexOf(this)
      if (index >= 0) {
        this.parent.children.splice(index, 1)
      }
      this.parent = null
    }
    this.isConnected = false
  }
}

let fakeBody: FakeElement

function getToastItems(): FakeElement[] {
  const container = fakeBody.children.find(
    element => element.className === 'master-toast-wrap',
  )
  return container?.children ?? []
}

describe('toast', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.useFakeTimers()
    fakeBody = new FakeElement(true)
    const fakeHead = new FakeElement(true)
    vi.stubGlobal('document', {
      body: fakeBody,
      head: fakeHead,
      documentElement: fakeHead,
      createElement: () => new FakeElement(),
    })
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0)
      return 1
    })
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('buildPreviewToggleMessage 生成开关状态文案', async () => {
    const { buildPreviewToggleMessage } = await import('@/utils/toast')

    expect(buildPreviewToggleMessage(true)).toBe('缩略图已开启')
    expect(buildPreviewToggleMessage(false)).toBe('缩略图已关闭')
  })

  it('相同 replaceKey 的新提示立即替换旧提示', async () => {
    const { PREVIEW_TOGGLE_TOAST_KEY, showToast } = await import('@/utils/toast')

    showToast('缩略图已开启', 'success', {
      duration: 1000,
      replaceKey: PREVIEW_TOGGLE_TOAST_KEY,
    })
    vi.advanceTimersByTime(500)
    showToast('缩略图已关闭', 'info', {
      duration: 2500,
      replaceKey: PREVIEW_TOGGLE_TOAST_KEY,
    })

    expect(getToastItems()).toHaveLength(1)
    expect(getToastItems()[0]?.textContent).toBe('缩略图已关闭')

    /** 越过旧提示原本的隐藏与移除时间，新提示仍然存在 */
    vi.advanceTimersByTime(750)
    expect(getToastItems()).toHaveLength(1)
    expect(getToastItems()[0]?.textContent).toBe('缩略图已关闭')

    vi.advanceTimersByTime(1750)
    expect(getToastItems()).toHaveLength(1)
    vi.advanceTimersByTime(250)
    expect(getToastItems()).toHaveLength(0)
  })

  it('没有 replaceKey 的普通提示保持并存且兼容数字时长', async () => {
    const { showToast } = await import('@/utils/toast')

    showToast('第一条', 'info', 1000)
    showToast('第二条', 'warning', 1000)

    expect(getToastItems().map(item => item.textContent)).toEqual([
      '第一条',
      '第二条',
    ])

    vi.advanceTimersByTime(1000)
    expect(getToastItems()).toHaveLength(2)
    vi.advanceTimersByTime(250)
    expect(getToastItems()).toHaveLength(0)
  })
})
