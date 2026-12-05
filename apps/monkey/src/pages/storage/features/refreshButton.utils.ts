/** 刷新按钮可见文案与无障碍文案 */
export interface RefreshButtonCopy {
  label: string
  title: string
  ariaLabel: string
}

/** 页面主世界中与文件列表刷新有关的 API */
export interface FileListPageWindow {
  refreshAllFilesFileList?: () => void | Promise<void>
  Main?: {
    ReInstance?: (setting: { refresh: true }) => void | Promise<void>
  }
}

/**
 * 调用页面原生的文件列表刷新能力
 * @param pageWindow 页面主世界 window
 * @param newPage 是否为新版页面
 */
export async function invokeFileListRefresh(
  pageWindow: FileListPageWindow,
  newPage: boolean,
): Promise<boolean> {
  if (newPage) {
    if (!pageWindow.refreshAllFilesFileList) {
      return false
    }
    await pageWindow.refreshAllFilesFileList()
    return true
  }

  const main = pageWindow.Main
  if (!main?.ReInstance) {
    return false
  }
  await main.ReInstance({ refresh: true })
  return true
}

/**
 * 根据刷新状态返回按钮文案
 */
export function getRefreshButtonCopy(refreshing: boolean): RefreshButtonCopy {
  return refreshing
    ? {
        label: '刷新中',
        title: '正在刷新文件列表及失败预览',
        ariaLabel: '正在刷新文件列表及失败预览',
      }
    : {
        label: '刷新',
        title: '刷新文件列表及失败预览',
        ariaLabel: '刷新文件列表及失败预览',
      }
}

/** 根据重试数量生成刷新成功提示 */
export function getRefreshSuccessMessage(retriedPreviewCount: number): string {
  return retriedPreviewCount > 0
    ? `已刷新，正在重试 ${retriedPreviewCount} 个视频预览`
    : '已刷新'
}
