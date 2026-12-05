import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  FileListAutoPagination,
  getPaginationBoundaries,
  isIndependentWheelGesture,
  isPageButtonAvailable,
} from '../fileListAutoPagination'

class FakeElement {
  style = { display: '' }
  classList = {
    contains: (name: string) => this.classes.has(name),
  }

  scrollTop = 0
  scrollHeight = 1000
  clientHeight = 100
  click = vi.fn()
  scrollTo = vi.fn((options: ScrollToOptions) => {
    this.scrollTop = options.top ?? 0
  })

  private attrs = new Map<string, string>()
  private classes = new Set<string>()
  private listeners = new Map<string, Set<(event?: object) => void>>()

  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null
  }

  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value)
  }

  addEventListener(type: string, listener: (event?: object) => void): void {
    const listeners = this.listeners.get(type) ?? new Set()
    listeners.add(listener)
    this.listeners.set(type, listeners)
  }

  removeEventListener(type: string, listener: (event?: object) => void): void {
    this.listeners.get(type)?.delete(listener)
  }

  emitScroll(): void {
    this.listeners.get('scroll')?.forEach(listener => listener())
  }

  emitWheel(deltaY: number): void {
    this.listeners.get('wheel')?.forEach(listener => listener({ deltaY }))
  }

  emitTouchStart(clientY: number): void {
    this.listeners.get('touchstart')?.forEach(listener => listener({
      touches: [{ clientY }],
    }))
  }

  emitTouchMove(clientY: number): void {
    this.listeners.get('touchmove')?.forEach(listener => listener({
      touches: [{ clientY }],
    }))
  }

  emitTouchEnd(): void {
    this.listeners.get('touchend')?.forEach(listener => listener())
  }
}

function asElement(element: FakeElement): HTMLElement {
  return element as unknown as HTMLElement
}

function createController(options: {
  container: FakeElement
  previousButton?: FakeElement | null
  nextButton?: FakeElement | null
  loadButton?: FakeElement | null
  getContentKey?: () => string
  onPageChanged?: () => void
  pageChangeTimeout?: number
  layoutSettleTime?: number
}) {
  const controller = new FileListAutoPagination({
    getPreviousButton: () => options.previousButton
      ? asElement(options.previousButton)
      : null,
    getNextButton: () => options.nextButton
      ? asElement(options.nextButton)
      : null,
    getLoadButton: () => options.loadButton
      ? asElement(options.loadButton)
      : null,
    getContentKey: options.getContentKey ?? (() => 'page'),
    onPageChanged: options.onPageChanged,
    pageChangeTimeout: options.pageChangeTimeout,
    layoutSettleTime: options.layoutSettleTime,
  })
  controller.setContainer(asElement(options.container))
  controller.setEnabled(true)
  return controller
}

afterEach(() => {
  vi.useRealTimers()
})

describe('getPaginationBoundaries', () => {
  it('只在精确顶部或底部返回边界', () => {
    expect(getPaginationBoundaries({
      scrollTop: 0,
      scrollHeight: 1000,
      clientHeight: 100,
    })).toEqual(['top'])
    expect(getPaginationBoundaries({
      scrollTop: 900,
      scrollHeight: 1000,
      clientHeight: 100,
    })).toEqual(['bottom'])
    expect(getPaginationBoundaries({
      scrollTop: 850,
      scrollHeight: 1000,
      clientHeight: 100,
    })).toEqual([])
  })

  it('允许 1px 浮点误差但不提前 96px 触发', () => {
    expect(getPaginationBoundaries({
      scrollTop: 899.5,
      scrollHeight: 1000,
      clientHeight: 100,
    })).toEqual(['bottom'])
    expect(getPaginationBoundaries({
      scrollTop: 805,
      scrollHeight: 1000,
      clientHeight: 100,
    })).toEqual([])
  })

  it('不可滚动的短页面同时位于顶部和底部', () => {
    expect(getPaginationBoundaries({
      scrollTop: 0,
      scrollHeight: 80,
      clientHeight: 100,
    })).toEqual(['top', 'bottom'])
  })
})

describe('isIndependentWheelGesture', () => {
  it('只有经过静默间隔的后续滚轮输入才算独立手势', () => {
    expect(isIndependentWheelGesture(1000, 1400, 350)).toBe(true)
    expect(isIndependentWheelGesture(1000, 1200, 350)).toBe(false)
    expect(isIndependentWheelGesture(0, 1400, 350)).toBe(false)
  })
})

describe('isPageButtonAvailable', () => {
  it('仅接受存在且未禁用的分页按钮', () => {
    expect(isPageButtonAvailable({
      exists: true,
      disabled: false,
      ariaDisabled: false,
      classDisabled: false,
    })).toBe(true)
    expect(isPageButtonAvailable({
      exists: true,
      disabled: true,
      ariaDisabled: false,
      classDisabled: false,
    })).toBe(false)
    expect(isPageButtonAvailable({
      exists: false,
      disabled: false,
      ariaDisabled: false,
      classDisabled: false,
    })).toBe(false)
  })
})

describe('fileListAutoPagination', () => {
  it('启用时隐藏加载按钮，禁用和销毁时恢复原样', () => {
    const container = new FakeElement()
    const loadButton = new FakeElement()
    loadButton.style.display = 'inline-flex'
    const controller = createController({ container, loadButton })

    expect(loadButton.style.display).toBe('none')
    controller.setEnabled(false)
    expect(loadButton.style.display).toBe('inline-flex')
    controller.setEnabled(true)
    controller.destroy()
    expect(loadButton.style.display).toBe('inline-flex')
  })

  it('程序化滚动到底不会准备或触发翻页', () => {
    const container = new FakeElement()
    const nextButton = new FakeElement()
    const controller = createController({ container, nextButton })

    container.scrollTop = 900
    container.emitScroll()
    container.emitWheel(100)
    expect(nextButton.click).not.toHaveBeenCalled()
    controller.destroy()
  })

  it('不可滚动的短页面也能通过第二次下滑进入下一页', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const container = new FakeElement()
    container.scrollHeight = 80
    const nextButton = new FakeElement()
    let contentKey = 'short-page-1'
    nextButton.click.mockImplementation(() => {
      contentKey = 'short-page-2'
    })
    const controller = createController({
      container,
      nextButton,
      getContentKey: () => contentKey,
      layoutSettleTime: 0,
    })

    container.emitWheel(100)
    expect(nextButton.click).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(400)
    container.emitWheel(100)
    expect(nextButton.click).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(100)
    controller.destroy()
  })

  it('首次触底只驻留，停顿后的第二次下滑才进入下一页并回顶', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const container = new FakeElement()
    container.scrollTop = 800
    const nextButton = new FakeElement()
    let contentKey = 'page-1'
    nextButton.click.mockImplementation(() => {
      contentKey = 'page-2'
    })
    const onPageChanged = vi.fn()
    const controller = createController({
      container,
      nextButton,
      getContentKey: () => contentKey,
      onPageChanged,
      layoutSettleTime: 100,
    })

    container.emitWheel(100)
    container.scrollTop = 900
    container.emitScroll()
    expect(nextButton.click).not.toHaveBeenCalled()

    container.emitWheel(100)
    expect(nextButton.click).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(400)
    container.emitWheel(100)
    expect(nextButton.click).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(200)
    expect(container.scrollTo).toHaveBeenCalledWith({
      top: 0,
      behavior: 'instant',
    })
    expect(onPageChanged).toHaveBeenCalledTimes(1)
    controller.destroy()
  })

  it('首次到顶只驻留，停顿后的第二次上滑进入上一页并回到顶部', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const container = new FakeElement()
    container.scrollTop = 100
    container.scrollHeight = 1200
    const previousButton = new FakeElement()
    let contentKey = 'page-2'
    previousButton.click.mockImplementation(() => {
      contentKey = 'page-1'
    })
    const controller = createController({
      container,
      previousButton,
      getContentKey: () => contentKey,
      layoutSettleTime: 100,
    })

    container.emitWheel(-100)
    container.scrollTop = 0
    container.emitScroll()
    expect(previousButton.click).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(400)
    container.emitWheel(-100)
    expect(previousButton.click).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(200)
    expect(container.scrollTo).toHaveBeenCalledWith({
      top: 0,
      behavior: 'instant',
    })
    controller.destroy()
  })

  it('手动换页导致内容身份变化时清除准备状态', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const container = new FakeElement()
    container.scrollTop = 800
    const nextButton = new FakeElement()
    let contentKey = 'page-1'
    const controller = createController({
      container,
      nextButton,
      getContentKey: () => contentKey,
    })

    container.emitWheel(100)
    container.scrollTop = 900
    container.emitScroll()
    contentKey = 'manual-page-2'
    controller.refreshControls()
    await vi.advanceTimersByTimeAsync(400)
    container.emitWheel(100)
    expect(nextButton.click).not.toHaveBeenCalled()
    controller.destroy()
  })

  it('离开边界会取消准备状态，重新触底后仍需第二次手势', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const container = new FakeElement()
    container.scrollTop = 800
    const nextButton = new FakeElement()
    const controller = createController({ container, nextButton })

    container.emitWheel(100)
    container.scrollTop = 900
    container.emitScroll()
    container.scrollTop = 700
    container.emitScroll()
    await vi.advanceTimersByTimeAsync(400)
    container.emitWheel(100)
    expect(nextButton.click).not.toHaveBeenCalled()

    container.scrollTop = 900
    container.emitScroll()
    await vi.advanceTimersByTimeAsync(400)
    container.emitWheel(100)
    expect(nextButton.click).toHaveBeenCalledTimes(1)
    controller.destroy()
  })

  it('同一次触摸滑到底不会翻页，新的触摸上滑才翻页', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const container = new FakeElement()
    container.scrollTop = 800
    const nextButton = new FakeElement()
    let contentKey = 'page-1'
    nextButton.click.mockImplementation(() => {
      contentKey = 'page-2'
    })
    const controller = createController({
      container,
      nextButton,
      getContentKey: () => contentKey,
      layoutSettleTime: 0,
    })

    container.emitTouchStart(500)
    container.emitTouchMove(400)
    container.scrollTop = 900
    container.emitScroll()
    container.emitTouchMove(300)
    expect(nextButton.click).not.toHaveBeenCalled()

    container.emitTouchEnd()
    container.emitTouchStart(500)
    container.emitTouchMove(400)
    expect(nextButton.click).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(100)
    controller.destroy()
  })

  it('首末页按钮不可用时边界手势不触发', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const container = new FakeElement()
    const previousButton = new FakeElement()
    previousButton.setAttribute('disabled', '')
    const controller = createController({ container, previousButton })

    container.emitWheel(-100)
    await vi.advanceTimersByTimeAsync(400)
    container.emitWheel(-100)
    expect(previousButton.click).not.toHaveBeenCalled()
    controller.destroy()
  })

  it('换页未完成时保持锁，超时后重新要求完整的两阶段手势', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const container = new FakeElement()
    container.scrollTop = 800
    const nextButton = new FakeElement()
    const controller = createController({
      container,
      nextButton,
      getContentKey: () => 'same-page',
      pageChangeTimeout: 100,
    })

    container.emitWheel(100)
    container.scrollTop = 900
    container.emitScroll()
    await vi.advanceTimersByTimeAsync(400)
    container.emitWheel(100)
    expect(nextButton.click).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(150)
    container.emitWheel(100)
    expect(nextButton.click).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(400)
    container.emitWheel(100)
    expect(nextButton.click).toHaveBeenCalledTimes(2)
    controller.destroy()
  })
})
