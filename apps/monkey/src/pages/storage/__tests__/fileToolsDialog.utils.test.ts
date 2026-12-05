import type { SelectedItem } from '../features/selectedItems'
import { describe, expect, it } from 'vitest'
import {
  buildCleanScopeDescription,
  shouldRefreshAfterClean,
  shouldRefreshAfterDissolve,
} from '../features/fileToolsDialog.utils'

function selectedItem(
  id: string,
  name: string,
  isFolder = false,
): SelectedItem {
  return { id, name, isFolder }
}

describe('文件工具刷新条件', () => {
  it('仅在清理实际删除文件后刷新', () => {
    expect(shouldRefreshAfterClean(0)).toBe(false)
    expect(shouldRefreshAfterClean(1)).toBe(true)
  })

  it('解散移动文件或删除目录后都刷新', () => {
    expect(shouldRefreshAfterDissolve(0, 0)).toBe(false)
    expect(shouldRefreshAfterDissolve(1, 0)).toBe(true)
    expect(shouldRefreshAfterDissolve(0, 1)).toBe(true)
  })
})

describe('buildCleanScopeDescription', () => {
  it('未选择项目时描述当前目录范围', () => {
    expect(buildCleanScopeDescription([])).toEqual({
      title: '当前目录',
      detail: '按照下方设置决定是否扫描当前目录的全部子目录',
      selectedDirectoryCount: 0,
    })
  })

  it('只选择文件时明确不会扫描其他目录', () => {
    expect(buildCleanScopeDescription([
      selectedItem('1', '广告.mp4'),
      selectedItem('2', 'readme.txt'),
    ])).toEqual({
      title: '已选中 2 项',
      detail: '广告.mp4、readme.txt · 仅处理这些文件，不会扫描其他目录',
      selectedDirectoryCount: 0,
    })
  })

  it('混合选择时汇总目录数量并截断长名称列表', () => {
    const result = buildCleanScopeDescription([
      selectedItem('1', '目录 A', true),
      selectedItem('2', '文件 B'),
      selectedItem('3', '目录 C', true),
      selectedItem('4', '文件 D'),
      selectedItem('5', '文件 E'),
    ])

    expect(result).toEqual({
      title: '已选中 5 项',
      detail: '目录 A、文件 B、目录 C、文件 D 等 5 项 · 含 2 个目录，目录自身参与匹配，未命中时自动递归全部层级',
      selectedDirectoryCount: 2,
    })
  })
})
