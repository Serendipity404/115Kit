import type { DissolvePlan, DissolveResult } from '../features/fileTools'
import type { SelectedItem } from '../features/selectedItems'
import { describe, expect, it } from 'vitest'
import {
  buildDissolveConfirmation,
  buildDissolveResultDetails,
  describeDissolveMode,
  failureStageLabel,
  resolveDissolveScope,
  summarizeDissolveConflicts,
  summarizeDissolveResult,
} from '../features/DissolveDialog/dissolveDialog.utils'

function selectedItem(id: string, name: string, isFolder: boolean): SelectedItem {
  return { id, name, isFolder }
}

function plan(overrides: Partial<DissolvePlan> = {}): DissolvePlan {
  return {
    currentCid: '0',
    target: 'self',
    roots: [{ id: '1', name: '目录' }],
    files: [],
    keptFiles: [],
    directories: [],
    keptDirectories: [{ id: '1', name: '目录' }],
    ignoredFiles: [],
    conflicts: [],
    scannedDirectories: 1,
    createdAt: 1,
    ...overrides,
  }
}

function result(overrides: Partial<DissolveResult> = {}): DissolveResult {
  return {
    moved: 0,
    deletedDirs: 0,
    failedDirs: [],
    failures: [],
    movedFiles: [],
    deletedDirectories: [],
    keptDirectories: [],
    ignoredFiles: [],
    ...overrides,
  }
}

describe('resolveDissolveScope', () => {
  it('无选择时处理当前目录全部直接子目录', () => {
    expect(resolveDissolveScope([])).toMatchObject({
      mode: 'all',
      canScan: true,
      selectedDirectories: [],
      ignoredFiles: [],
    })
  })

  it('只选择文件时禁止扫描且不会回退到全目录', () => {
    const scope = resolveDissolveScope([
      selectedItem('f1', 'a.mp4', false),
      selectedItem('f2', 'b.txt', false),
    ])
    expect(scope).toMatchObject({
      mode: 'invalid',
      canScan: false,
      selectedDirectories: [],
      ignoredFiles: [{ id: 'f1', name: 'a.mp4' }, { id: 'f2', name: 'b.txt' }],
    })
    expect(scope.detail).toContain('不会改为处理当前目录')
  })

  it('混合选择时仅处理目录并明确忽略文件', () => {
    const scope = resolveDissolveScope([
      selectedItem('d1', '目录', true),
      selectedItem('f1', '文件.txt', false),
    ])
    expect(scope).toMatchObject({
      mode: 'selected',
      canScan: true,
      selectedDirectories: [{ id: 'd1', name: '目录' }],
      ignoredFiles: [{ id: 'f1', name: '文件.txt' }],
    })
    expect(scope.detail).toContain('不参与本次操作')
  })
})

describe('解散提示摘要', () => {
  it('两种选中目录模式完整说明保留和删除范围', () => {
    expect(describeDissolveMode('self', true)).toMatchObject({
      destination: '对应的选中目录',
      danger: false,
    })
    expect(describeDissolveMode('parent', true)).toMatchObject({
      destination: '当前目录',
      danger: true,
    })
  })

  it('确认摘要包含移动、删除、保留、忽略和冲突', () => {
    const lines = buildDissolveConfirmation(plan({
      files: [{ id: 'f', name: 'a', sourceCid: '2', sourcePath: '目录/子/a', targetCid: '1', targetLabel: '目录', rootId: '1' }],
      keptFiles: [{ id: 'k', name: 'b', sourceCid: '1', sourcePath: '目录/b', targetCid: '1', targetLabel: '目录', rootId: '1' }],
      directories: [{ id: '2', name: '子', parentCid: '1', path: '目录/子', rootId: '1', depth: 2 }],
      ignoredFiles: [{ id: 'i', name: '忽略.txt' }],
      conflicts: [{ name: 'a', targetCid: '1', targetLabel: '目录', existingTarget: true, sourcePaths: ['目录/子/a'] }],
    }))
    expect(lines.join('；')).toContain('移动 1 个文件')
    expect(lines.join('；')).toContain('删除 1 个')
    expect(lines.join('；')).toContain('保留 1 个')
    expect(lines.join('；')).toContain('忽略 1 个')
    expect(lines.join('；')).toContain('潜在同名冲突')
  })

  it('冲突摘要区分目标既有同名和待移动文件互相同名', () => {
    expect(summarizeDissolveConflicts([
      { name: 'a', targetCid: '0', targetLabel: '当前目录', existingTarget: true, sourcePaths: ['A/a'] },
      { name: 'b', targetCid: '0', targetLabel: '当前目录', existingTarget: false, sourcePaths: ['A/b', 'B/b'] },
    ])).toBe('1 组与目标位置现有项目同名，1 组待移动文件彼此同名')
  })

  it('成功明细按分组限制展示数量并返回未展开数量', () => {
    const movedFiles = Array.from({ length: 4 }, (_, index) => ({
      id: `f${index}`,
      name: `文件${index}.txt`,
      sourceCid: '2',
      sourcePath: `目录/子/文件${index}.txt`,
      targetCid: '1',
      targetLabel: '目录',
      rootId: '1',
    }))
    const deletedDirectories = Array.from({ length: 3 }, (_, index) => ({
      id: `d${index}`,
      name: `子目录${index}`,
      parentCid: '1',
      path: `目录/子目录${index}`,
      rootId: '1',
      depth: 2,
    }))

    expect(buildDissolveResultDetails(result({
      movedFiles,
      deletedDirectories,
    }), 2)).toEqual({
      movedFiles: movedFiles.slice(0, 2),
      deletedDirectories: deletedDirectories.slice(0, 2),
      hiddenMovedFiles: 2,
      hiddenDeletedDirectories: 1,
    })
  })

  it('成功明细限制会规范为非负整数', () => {
    const movedFile = {
      id: 'f',
      name: '文件.txt',
      sourceCid: '2',
      sourcePath: '目录/子/文件.txt',
      targetCid: '1',
      targetLabel: '目录',
      rootId: '1',
    }
    const details = buildDissolveResultDetails(result({ movedFiles: [movedFile] }), -1)

    expect(details.movedFiles).toEqual([])
    expect(details.hiddenMovedFiles).toBe(1)
  })

  it('结果摘要区分成功、部分成功和完全失败', () => {
    expect(summarizeDissolveResult(result({ moved: 2 })).tone).toBe('success')
    expect(summarizeDissolveResult(result({
      moved: 1,
      failures: [{ directoryId: '1', directoryName: 'A', path: 'A', stage: 'delete', reason: '失败', retryable: true }],
    })).tone).toBe('warning')
    expect(summarizeDissolveResult(result({
      failures: [{ directoryId: '1', directoryName: 'A', path: 'A', stage: 'move', reason: '失败', retryable: true }],
    })).tone).toBe('error')
    expect(failureStageLabel('blocked')).toBe('安全保留')
  })
})
