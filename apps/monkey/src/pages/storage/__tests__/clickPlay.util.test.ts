import { describe, expect, it } from 'vitest'
import {
  buildNativePlayerUrl,
  DBL_CLICK_INTERVAL_MS,
  isDoubleClick,
} from '../features/clickPlay.util'

describe('clickPlay.util', () => {
  it('buildNativePlayerUrl 构造新版原生播放页地址', () => {
    expect(buildNativePlayerUrl('abc123')).toBe(
      'https://115.com/players/video/abc123',
    )
    expect(buildNativePlayerUrl('dcrtjqe9jahq9x241')).toBe(
      'https://115.com/players/video/dcrtjqe9jahq9x241',
    )
  })

  it('isDoubleClick 判断双击间隔', () => {
    const now = 1000
    expect(isDoubleClick(now - 100, now)).toBe(true)
    expect(isDoubleClick(now - DBL_CLICK_INTERVAL_MS + 1, now)).toBe(true)
    expect(isDoubleClick(now - DBL_CLICK_INTERVAL_MS, now)).toBe(false)
    expect(isDoubleClick(now - 2000, now)).toBe(false)
    expect(isDoubleClick(0, now)).toBe(false)
  })
})
