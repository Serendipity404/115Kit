/** 翻页方向 */
export type PageTurnDirection = 'previous' | 'next'

/** 列表边界 */
export type PaginationBoundary = 'top' | 'bottom' | null

/** 列表滚动尺寸 */
export interface ScrollBoundaryMetrics {
  scrollTop: number
  scrollHeight: number
  clientHeight: number
  epsilon?: number
}

/**
 * 获取当前全部精确边界
 * @description 不使用提前阈值；不可滚动的短页面同时位于顶部和底部。
 */
export function getPaginationBoundaries(
  metrics: ScrollBoundaryMetrics,
): Array<Exclude<PaginationBoundary, null>> {
  const epsilon = metrics.epsilon ?? 1
  const maxScrollTop = Math.max(0, metrics.scrollHeight - metrics.clientHeight)
  const boundaries: Array<Exclude<PaginationBoundary, null>> = []
  if (metrics.scrollTop <= epsilon) {
    boundaries.push('top')
  }
  if (metrics.scrollTop >= maxScrollTop - epsilon) {
    boundaries.push('bottom')
  }
  return boundaries
}

/** 判断两次滚轮输入是否属于独立手势 */
export function isIndependentWheelGesture(
  previousInputAt: number,
  currentInputAt: number,
  minimumGap: number,
): boolean {
  return previousInputAt > 0
    && currentInputAt - previousInputAt >= minimumGap
}

/** 分页按钮可用状态 */
export interface PageButtonState {
  exists: boolean
  disabled: boolean
  ariaDisabled: boolean
  classDisabled: boolean
}

/** 判断官方分页按钮是否可用 */
export function isPageButtonAvailable(state: PageButtonState): boolean {
  return state.exists
    && !state.disabled
    && !state.ariaDisabled
    && !state.classDisabled
}

/** 自动翻页控制器配置 */
interface FileListAutoPaginationOptions {
  /** 获取官方上一页按钮 */
  getPreviousButton: () => HTMLElement | null
  /** 获取官方下一页按钮 */
  getNextButton: () => HTMLElement | null
  /** 获取会切换到全量/虚拟模式的按钮 */
  getLoadButton: () => HTMLElement | null
  /** 获取当前页面内容身份（换页后必须变化） */
  getContentKey: () => string
  /** 换页完成后的同步回调 */
  onPageChanged?: () => void
  /** 等待官方完成换页的超时 */
  pageChangeTimeout?: number
  /** 判定独立滚轮手势的静默间隔 */
  wheelGestureGap?: number
  /** 换页后等待缩略图完成布局的时间 */
  layoutSettleTime?: number
}

const DEFAULT_PAGE_CHANGE_TIMEOUT = 5000
const DEFAULT_WHEEL_GESTURE_GAP = 350
const DEFAULT_LAYOUT_SETTLE_TIME = 120
const PAGE_CHANGE_POLL_INTERVAL = 50
const USER_INTENT_TTL = 1500

/** 延迟 */
function delay(timeout: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, timeout))
}

/** 边界对应的翻页方向 */
function boundaryDirection(
  boundary: Exclude<PaginationBoundary, null>,
): PageTurnDirection {
  return boundary === 'top' ? 'previous' : 'next'
}

/** 翻页方向对应的边界 */
function directionBoundary(
  direction: PageTurnDirection,
): Exclude<PaginationBoundary, null> {
  return direction === 'previous' ? 'top' : 'bottom'
}

/**
 * 文件列表缩略图模式自动翻页
 * @description 第一次到达边界只驻留；用户停顿后再次越界滚动才触发 115 官方分页按钮。
 */
export class FileListAutoPagination {
  private container: HTMLElement | null = null
  private enabled = false
  private inFlight = false
  private previousScrollTop = 0
  private armedBoundary: PaginationBoundary = null
  private intentDirection: PageTurnDirection | null = null
  private userIntentUntil = 0
  private lastWheelAt = 0
  private previousTouchY: number | null = null
  private touchCanTurn = false
  private observedContentKey = ''
  private taskVersion = 0
  private hiddenLoadButton: {
    element: HTMLElement
    display: string
  } | null = null

  constructor(private readonly options: FileListAutoPaginationOptions) {}

  /** 设置滚动容器；容器被官方替换时自动解绑旧节点 */
  setContainer(container: HTMLElement | null): void {
    if (this.container === container) {
      this.refreshControls()
      return
    }
    this.removeContainerListeners()
    this.container = container
    this.previousScrollTop = container?.scrollTop ?? 0
    this.clearBoundaryState()
    this.observedContentKey = this.options.getContentKey()
    this.container?.addEventListener('scroll', this.handleScroll, {
      passive: true,
    })
    this.container?.addEventListener('wheel', this.handleWheel, {
      passive: true,
    })
    this.container?.addEventListener('touchstart', this.handleTouchStart, {
      passive: true,
    })
    this.container?.addEventListener('touchmove', this.handleTouchMove, {
      passive: true,
    })
    this.container?.addEventListener('touchend', this.handleTouchEnd, {
      passive: true,
    })
    this.refreshControls()
  }

  /** 设置是否启用（跟随缩略图开关） */
  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) {
      this.refreshControls()
      return
    }
    this.enabled = enabled
    if (!enabled) {
      this.cancelPendingTurn()
    }
    this.previousScrollTop = this.container?.scrollTop ?? 0
    this.refreshControls()
  }

  /** 同步官方“加载全部/加载更多”按钮显隐 */
  refreshControls(): void {
    this.syncContentIdentity()
    if (!this.enabled) {
      this.restoreLoadButton()
      return
    }
    const loadButton = this.options.getLoadButton()
    if (this.hiddenLoadButton?.element !== loadButton) {
      this.restoreLoadButton()
    }
    if (!loadButton || this.hiddenLoadButton) {
      return
    }
    this.hiddenLoadButton = {
      element: loadButton,
      display: loadButton.style.display,
    }
    loadButton.style.display = 'none'
  }

  /** 销毁 */
  destroy(): void {
    this.cancelPendingTurn()
    this.removeContainerListeners()
    this.container = null
    this.restoreLoadButton()
  }

  /** 滚动事件：只负责进入/离开边界状态，不直接翻页 */
  private handleScroll = (): void => {
    const container = this.container
    if (!container) {
      return
    }
    this.refreshControls()
    const scrollTop = container.scrollTop
    const movementDirection: PageTurnDirection | null = scrollTop
      > this.previousScrollTop
      ? 'next'
      : scrollTop < this.previousScrollTop
        ? 'previous'
        : null
    this.previousScrollTop = scrollTop

    if (!this.enabled || this.inFlight) {
      return
    }
    if (
      this.armedBoundary
      && !this.isAtBoundary(this.armedBoundary)
    ) {
      this.armedBoundary = null
    }
    if (!movementDirection) {
      return
    }
    const boundary = directionBoundary(movementDirection)
    if (
      this.isAtBoundary(boundary)
      && this.hasRecentIntent(movementDirection)
      && this.isButtonAvailable(this.getPageButton(movementDirection))
    ) {
      this.armedBoundary = boundary
    }
  }

  /** 鼠标滚轮：边界处需停顿后再次朝外滚动才翻页 */
  private handleWheel = (event: WheelEvent): void => {
    if (!this.enabled || this.inFlight || event.deltaY === 0) {
      return
    }
    const direction: PageTurnDirection = event.deltaY > 0
      ? 'next'
      : 'previous'
    const now = Date.now()
    const isIndependent = isIndependentWheelGesture(
      this.lastWheelAt,
      now,
      this.options.wheelGestureGap ?? DEFAULT_WHEEL_GESTURE_GAP,
    )
    this.lastWheelAt = now
    const expectedBoundary = directionBoundary(direction)
    const atExpectedBoundary = this.isAtBoundary(expectedBoundary)
    const button = this.getPageButton(direction)

    if (
      atExpectedBoundary
      && this.armedBoundary === expectedBoundary
      && isIndependent
      && this.isButtonAvailable(button)
    ) {
      this.clearBoundaryState()
      if (button) {
        void this.turnPage(button)
      }
      return
    }

    this.markUserIntent(direction)
    if (
      atExpectedBoundary
      && this.isButtonAvailable(button)
    ) {
      this.armedBoundary = expectedBoundary
    }
  }

  /** 记录触摸起点；只有在边界已准备时开始的新手势才允许翻页 */
  private handleTouchStart = (event: TouchEvent): void => {
    this.previousTouchY = event.touches[0]?.clientY ?? null
    const boundary = this.armedBoundary
    this.touchCanTurn = Boolean(
      boundary
      && this.isAtBoundary(boundary)
      && this.isButtonAvailable(
        this.getPageButton(boundaryDirection(boundary)),
      ),
    )
  }

  /** 识别触摸方向；同一次滑动到边界不会直接翻页 */
  private handleTouchMove = (event: TouchEvent): void => {
    if (!this.enabled || this.inFlight) {
      return
    }
    const touchY = event.touches[0]?.clientY
    if (touchY == null || this.previousTouchY == null || touchY === this.previousTouchY) {
      return
    }
    const direction: PageTurnDirection = touchY < this.previousTouchY
      ? 'next'
      : 'previous'
    this.previousTouchY = touchY
    const expectedBoundary = directionBoundary(direction)
    const atExpectedBoundary = this.isAtBoundary(expectedBoundary)
    const button = this.getPageButton(direction)

    if (
      this.touchCanTurn
      && atExpectedBoundary
      && this.armedBoundary === expectedBoundary
      && this.isButtonAvailable(button)
    ) {
      this.touchCanTurn = false
      this.clearBoundaryState()
      if (button) {
        void this.turnPage(button)
      }
      return
    }

    this.markUserIntent(direction)
    if (
      atExpectedBoundary
      && this.isButtonAvailable(button)
    ) {
      this.armedBoundary = expectedBoundary
    }
  }

  /** 一次触摸结束后必须重新 touchstart 才可能触发边界翻页 */
  private handleTouchEnd = (): void => {
    this.previousTouchY = null
    this.touchCanTurn = false
  }

  /** 触发并等待官方上一页/下一页 */
  private async turnPage(button: HTMLElement): Promise<void> {
    this.inFlight = true
    const taskVersion = ++this.taskVersion
    const previousKey = this.options.getContentKey()
    button.click()

    const changed = await this.waitForPageChange(previousKey, taskVersion)
    if (taskVersion !== this.taskVersion) {
      return
    }
    if (changed) {
      this.options.onPageChanged?.()
      await delay(
        this.options.layoutSettleTime ?? DEFAULT_LAYOUT_SETTLE_TIME,
      )
      if (taskVersion !== this.taskVersion) {
        return
      }
      this.positionAfterTurn()
    }
    this.inFlight = false
    this.clearBoundaryState()
    this.previousScrollTop = this.container?.scrollTop ?? 0
    this.refreshControls()
  }

  /** 换页后落在页首 */
  private positionAfterTurn(): void {
    this.container?.scrollTo({ top: 0, behavior: 'instant' })
  }

  /** 等待首项/当前页身份变化 */
  private async waitForPageChange(
    previousKey: string,
    taskVersion: number,
  ): Promise<boolean> {
    const timeout = this.options.pageChangeTimeout
      ?? DEFAULT_PAGE_CHANGE_TIMEOUT
    const deadline = Date.now() + timeout
    while (Date.now() < deadline && taskVersion === this.taskVersion) {
      await delay(PAGE_CHANGE_POLL_INTERVAL)
      const nextKey = this.options.getContentKey()
      if (nextKey && nextKey !== previousKey) {
        return true
      }
    }
    return false
  }

  /** 是否位于指定精确边界 */
  private isAtBoundary(
    boundary: Exclude<PaginationBoundary, null>,
  ): boolean {
    if (!this.container) {
      return false
    }
    return getPaginationBoundaries({
      scrollTop: this.container.scrollTop,
      scrollHeight: this.container.scrollHeight,
      clientHeight: this.container.clientHeight,
    }).includes(boundary)
  }

  /** 获取指定方向的官方分页按钮 */
  private getPageButton(direction: PageTurnDirection): HTMLElement | null {
    return direction === 'previous'
      ? this.options.getPreviousButton()
      : this.options.getNextButton()
  }

  /** 将元素状态映射为可测试的纯数据 */
  private isButtonAvailable(button: HTMLElement | null): boolean {
    return isPageButtonAvailable({
      exists: Boolean(button),
      disabled: Boolean(button?.getAttribute('disabled') != null),
      ariaDisabled: button?.getAttribute('aria-disabled') === 'true',
      classDisabled: Boolean(button?.classList.contains('disabled')),
    })
  }

  /** 手动翻页或列表重建时清除残留边界状态 */
  private syncContentIdentity(): void {
    const contentKey = this.options.getContentKey()
    if (!contentKey || contentKey === this.observedContentKey) {
      return
    }
    this.observedContentKey = contentKey
    if (!this.inFlight) {
      this.clearBoundaryState()
      this.previousScrollTop = this.container?.scrollTop ?? 0
    }
  }

  /** 标记近期真实用户滚动意图 */
  private markUserIntent(direction: PageTurnDirection): void {
    this.intentDirection = direction
    this.userIntentUntil = Date.now() + USER_INTENT_TTL
  }

  /** 是否存在同方向的近期真实滚动意图 */
  private hasRecentIntent(direction: PageTurnDirection): boolean {
    return this.intentDirection === direction
      && Date.now() <= this.userIntentUntil
  }

  /** 清除边界和手势状态 */
  private clearBoundaryState(): void {
    this.armedBoundary = null
    this.intentDirection = null
    this.userIntentUntil = 0
    this.lastWheelAt = 0
    this.previousTouchY = null
    this.touchCanTurn = false
  }

  /** 解绑当前滚动容器的全部监听 */
  private removeContainerListeners(): void {
    this.container?.removeEventListener('scroll', this.handleScroll)
    this.container?.removeEventListener('wheel', this.handleWheel)
    this.container?.removeEventListener('touchstart', this.handleTouchStart)
    this.container?.removeEventListener('touchmove', this.handleTouchMove)
    this.container?.removeEventListener('touchend', this.handleTouchEnd)
  }

  /** 取消未完成任务 */
  private cancelPendingTurn(): void {
    this.taskVersion += 1
    this.inFlight = false
    this.clearBoundaryState()
  }

  /** 恢复被隐藏的官方加载按钮 */
  private restoreLoadButton(): void {
    if (!this.hiddenLoadButton) {
      return
    }
    this.hiddenLoadButton.element.style.display = this.hiddenLoadButton.display
    this.hiddenLoadButton = null
  }
}
