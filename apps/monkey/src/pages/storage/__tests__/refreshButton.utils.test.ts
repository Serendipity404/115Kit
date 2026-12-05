import { describe, expect, it, vi } from 'vitest'
import { ICON_REFRESH, ICON_REFRESH_DATA } from '@/icons'
import {
  getRefreshButtonCopy,
  getRefreshSuccessMessage,
  invokeFileListRefresh,
} from '../features/refreshButton.utils'

describe('getRefreshButtonCopy', () => {
  it('空闲状态显示刷新操作文案', () => {
    expect(getRefreshButtonCopy(false)).toEqual({
      label: '刷新',
      title: '刷新文件列表及失败预览',
      ariaLabel: '刷新文件列表及失败预览',
    })
  })

  it('刷新中同步更新可见和无障碍文案', () => {
    expect(getRefreshButtonCopy(true)).toEqual({
      label: '刷新中',
      title: '正在刷新文件列表及失败预览',
      ariaLabel: '正在刷新文件列表及失败预览',
    })
  })

  it('根据预览重试数量返回刷新结果', () => {
    expect(getRefreshSuccessMessage(0)).toBe('已刷新')
    expect(getRefreshSuccessMessage(3)).toBe('已刷新，正在重试 3 个视频预览')
  })

  it('刷新图标包含可离线注册的 currentColor 数据', () => {
    expect(ICON_REFRESH).toBe('material-symbols:refresh-rounded')
    expect(ICON_REFRESH_DATA).toMatchObject({
      width: 24,
      height: 24,
    })
    expect(ICON_REFRESH_DATA.body).toContain('fill="currentColor"')
    expect(ICON_REFRESH_DATA.body).toContain('<path')
  })
})

describe('invokeFileListRefresh', () => {
  it('新版调用 React 文件列表刷新函数', async () => {
    const refreshAllFilesFileList = vi.fn().mockResolvedValue(undefined)

    expect(await invokeFileListRefresh({ refreshAllFilesFileList }, true))
      .toBe(true)
    expect(refreshAllFilesFileList).toHaveBeenCalledOnce()
  })

  it('旧版以 Main 为 this 调用 ReInstance 局部刷新', async () => {
    const reInstance = vi.fn().mockResolvedValue(undefined)
    const main = { ReInstance: reInstance }

    expect(await invokeFileListRefresh({ Main: main }, false))
      .toBe(true)
    expect(reInstance).toHaveBeenCalledWith({ refresh: true })
    expect(reInstance.mock.instances[0]).toBe(main)
  })

  it('页面刷新能力不可用时返回 false', async () => {
    await expect(invokeFileListRefresh({}, true)).resolves.toBe(false)
    await expect(invokeFileListRefresh({}, false)).resolves.toBe(false)
  })
})
