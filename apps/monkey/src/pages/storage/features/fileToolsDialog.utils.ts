import type { SelectedItem } from './selectedItems'

/** 清理弹框中的选中范围描述 */
export interface CleanScopeDescription {
  title: string
  detail: string
  selectedDirectoryCount: number
}

/** 清理操作是否实际改变了文件列表 */
export function shouldRefreshAfterClean(deleted: number): boolean {
  return deleted > 0
}

/** 解散操作是否实际移动文件或删除目录 */
export function shouldRefreshAfterDissolve(
  moved: number,
  deletedDirs: number,
): boolean {
  return moved > 0 || deletedDirs > 0
}

/**
 * 生成清理弹框中的选中范围说明
 */
export function buildCleanScopeDescription(
  selectedItems: SelectedItem[],
): CleanScopeDescription {
  if (!selectedItems.length) {
    return {
      title: '当前目录',
      detail: '按照下方设置决定是否扫描当前目录的全部子目录',
      selectedDirectoryCount: 0,
    }
  }

  const selectedDirectoryCount = selectedItems.filter(item => item.isFolder).length
  const names = selectedItems.map(item => item.name).slice(0, 4).join('、')
  const remaining = selectedItems.length - 4
  const typeText = selectedDirectoryCount
    ? `含 ${selectedDirectoryCount} 个目录，目录自身参与匹配，未命中时自动递归全部层级`
    : '仅处理这些文件，不会扫描其他目录'

  return {
    title: `已选中 ${selectedItems.length} 项`,
    detail: `${names}${remaining > 0 ? ` 等 ${selectedItems.length} 项` : ''} · ${typeText}`,
    selectedDirectoryCount,
  }
}
