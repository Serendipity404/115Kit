import { describe, expect, it } from 'vitest'
import { shouldRetryVideoCover } from '../components/StorageVideoCover.utils'

describe('shouldRetryVideoCover', () => {
  it('重试错误和停止加载后的空白状态', () => {
    expect(shouldRetryVideoCover({
      isReady: false,
      isLoading: false,
      hasError: true,
    })).toBe(true)
    expect(shouldRetryVideoCover({
      isReady: false,
      isLoading: false,
      hasError: false,
    })).toBe(true)
  })

  it('跳过加载中和已成功的预览', () => {
    expect(shouldRetryVideoCover({
      isReady: false,
      isLoading: true,
      hasError: false,
    })).toBe(false)
    expect(shouldRetryVideoCover({
      isReady: true,
      isLoading: false,
      hasError: false,
    })).toBe(false)
  })
})
