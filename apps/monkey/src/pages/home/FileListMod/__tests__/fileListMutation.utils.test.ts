import { describe, expect, it } from 'vitest'
import { shouldRefreshLegacyFileList } from '../fileListMutation.utils'

describe('shouldRefreshLegacyFileList', () => {
  it('深层列表容器批量替换文件项时刷新', () => {
    expect(shouldRefreshLegacyFileList([
      {
        targetIsListContainer: true,
        containsFileItems: true,
        addedNodeCount: 144,
        removedNodeCount: 40,
      },
    ])).toBe(true)
  })

  it('新增列表容器或其后代包含文件项时刷新', () => {
    expect(shouldRefreshLegacyFileList([
      {
        targetIsListContainer: false,
        containsFileItems: true,
        addedNodeCount: 1,
        removedNodeCount: 0,
      },
    ])).toBe(true)
  })

  it('忽略文件项内部封面和菜单的无关变更', () => {
    expect(shouldRefreshLegacyFileList([
      {
        targetIsListContainer: false,
        containsFileItems: false,
        addedNodeCount: 1,
        removedNodeCount: 0,
      },
      {
        targetIsListContainer: false,
        containsFileItems: false,
        addedNodeCount: 1,
        removedNodeCount: 1,
      },
    ])).toBe(false)
  })

  it('没有新增或移除节点时不刷新', () => {
    expect(shouldRefreshLegacyFileList([
      {
        targetIsListContainer: true,
        containsFileItems: true,
        addedNodeCount: 0,
        removedNodeCount: 0,
      },
    ])).toBe(false)
  })
})
