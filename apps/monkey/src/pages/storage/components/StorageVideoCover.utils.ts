/** 视频预览加载状态 */
export interface VideoCoverLoadState {
  /** 是否已成功生成预览 */
  isReady: boolean
  /** 是否正在加载 */
  isLoading: boolean
  /** 是否存在加载错误 */
  hasError: boolean
}

/**
 * 判断视频预览是否需要重试
 * @description 错误或停止加载后的空白状态可重试；成功和加载中状态保持不动。
 */
export function shouldRetryVideoCover(state: VideoCoverLoadState): boolean {
  return state.hasError || (!state.isReady && !state.isLoading)
}
