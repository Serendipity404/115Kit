import type { DissolvePlan } from '../features/fileTools'
import type { StorageFileItem } from '@/types/storage'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { drive115 } from '@/utils/drive115'
import { executeDissolvePlan, scanDissolvePlan } from '../features/fileTools'

vi.mock('@/utils/drive115', () => ({
  drive115: {
    getFiles: vi.fn(),
    moveFiles: vi.fn(),
    deleteFiles: vi.fn(),
  },
}))

const mockedGetFiles = vi.mocked(drive115.getFiles)
const mockedMoveFiles = vi.mocked(drive115.moveFiles)
const mockedDeleteFiles = vi.mocked(drive115.deleteFiles)

function folder(id: string, name: string): StorageFileItem {
  return { cid: id, n: name } as StorageFileItem
}

function file(id: string, name: string, cid: string): StorageFileItem {
  return { fid: id, cid, n: name } as StorageFileItem
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe('scanDissolvePlan', () => {
  it('无选择时递归统计全部直接子目录并检测两类同名冲突', async () => {
    mockedGetFiles.mockImplementation((params: { cid?: string }) => {
      const data = {
        0: [file('existing', 'same.txt', '0'), folder('a', 'A'), folder('b', 'B')],
        a: [file('a1', 'same.txt', 'a'), folder('inner', 'inner')],
        inner: [file('a2', 'dup.txt', 'inner')],
        b: [file('b1', 'dup.txt', 'b')],
      }[params.cid ?? '0'] ?? []
      return Promise.resolve({ state: true, data } as never)
    })
    const progress = vi.fn()

    const plan = await scanDissolvePlan('0', { onProgress: progress })

    expect(plan.roots.map(root => root.name)).toEqual(['A', 'B'])
    expect(plan.files).toHaveLength(3)
    expect(plan.directories.map(dir => dir.path)).toEqual(['A/inner', 'A', 'B'])
    expect(plan.scannedDirectories).toBe(3)
    expect(plan.conflicts).toHaveLength(2)
    expect(plan.conflicts).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'same.txt', existingTarget: true }),
      expect.objectContaining({ name: 'dup.txt', existingTarget: false, sourcePaths: ['A/inner/dup.txt', 'B/dup.txt'] }),
    ]))
    expect(progress).toHaveBeenLastCalledWith({
      scannedDirectories: 3,
      discoveredFiles: 3,
      currentPath: 'B',
    })
    expect(Object.isFrozen(plan)).toBe(true)
    expect(Object.isFrozen(plan.files)).toBe(true)
  })

  it('汇总到选中目录时保留根目录直接文件并仅移动后代文件', async () => {
    mockedGetFiles.mockImplementation((params: { cid?: string }) => {
      const data = {
        root: [file('keep', 'same.txt', 'root'), folder('child', 'child')],
        child: [file('move', 'same.txt', 'child'), file('other', 'other.txt', 'child')],
      }[params.cid ?? ''] ?? []
      return Promise.resolve({ state: true, data } as never)
    })

    const plan = await scanDissolvePlan('0', {
      selectedDirs: [{ id: 'root', name: '选中目录' }],
      ignoredFiles: [{ id: 'ignored', name: '忽略.mp4' }],
      target: 'self',
    })

    expect(plan.keptDirectories).toEqual([{ id: 'root', name: '选中目录' }])
    expect(plan.keptFiles.map(item => item.name)).toEqual(['same.txt'])
    expect(plan.files.map(item => item.name)).toEqual(['same.txt', 'other.txt'])
    expect(plan.directories.map(item => item.path)).toEqual(['选中目录/child'])
    expect(plan.ignoredFiles).toEqual([{ id: 'ignored', name: '忽略.mp4' }])
    expect(plan.conflicts).toEqual([
      expect.objectContaining({ name: 'same.txt', targetLabel: '选中目录', existingTarget: true }),
    ])
  })

  it('扫描开始前已取消时不读取目录', async () => {
    const controller = new AbortController()
    controller.abort()

    await expect(scanDissolvePlan('0', { signal: controller.signal }))
      .rejects
      .toMatchObject({ name: 'AbortError' })
    expect(mockedGetFiles).not.toHaveBeenCalled()
  })
})

describe('executeDissolvePlan', () => {
  it('移动失败时保留失败目录及全部上层目录并记录阶段原因', async () => {
    mockedGetFiles.mockImplementation((params: { cid?: string }) => {
      const data = {
        0: [folder('outer', 'outer')],
        outer: [folder('inner', 'inner')],
        inner: [file('f', 'video.mp4', 'inner')],
      }[params.cid ?? '0'] ?? []
      return Promise.resolve({ state: true, data } as never)
    })
    const plan = await scanDissolvePlan('0')
    mockedMoveFiles.mockResolvedValue(false)
    mockedDeleteFiles.mockResolvedValue(true)
    const progress = vi.fn()

    const result = await executeDissolvePlan(plan, { onProgress: progress })

    expect(result.moved).toBe(0)
    expect(result.deletedDirs).toBe(0)
    expect(result.failures).toEqual([
      expect.objectContaining({ path: 'outer/inner', stage: 'move', retryable: true }),
      expect.objectContaining({ path: 'outer', stage: 'blocked', retryable: true }),
    ])
    expect(mockedDeleteFiles).not.toHaveBeenCalled()
    expect(progress).toHaveBeenLastCalledWith({
      completed: 3,
      total: 3,
      stage: 'blocked',
      path: 'outer',
    })
  })

  it('大目录分批移动时准确记录部分成功并保留目录', async () => {
    const files = Array.from({ length: 1151 }, (_, index) => ({
      id: String(index),
      name: `${index}.txt`,
      sourceCid: 'outer',
      sourcePath: `outer/${index}.txt`,
      targetCid: '0',
      targetLabel: '当前目录',
      rootId: 'outer',
    }))
    const plan = {
      currentCid: '0',
      target: 'parent',
      roots: [{ id: 'outer', name: 'outer' }],
      files,
      keptFiles: [],
      directories: [{ id: 'outer', name: 'outer', parentCid: '0', path: 'outer', rootId: 'outer', depth: 1 }],
      keptDirectories: [],
      ignoredFiles: [],
      conflicts: [],
      scannedDirectories: 1,
      createdAt: 1,
    } satisfies DissolvePlan
    mockedMoveFiles
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false)

    const result = await executeDissolvePlan(plan)

    expect(mockedMoveFiles).toHaveBeenCalledTimes(2)
    expect(result.moved).toBe(1150)
    expect(result.failures).toEqual([
      expect.objectContaining({ stage: 'move', reason: expect.stringContaining('另有 1150 个已移动') }),
    ])
    expect(mockedDeleteFiles).not.toHaveBeenCalled()
  })

  it('成功时返回移动与删除的完整明细', async () => {
    mockedGetFiles.mockImplementation((params: { cid?: string }) => {
      const data = params.cid === '0'
        ? [folder('outer', 'outer')]
        : [file('f', 'video.mp4', 'outer')]
      return Promise.resolve({ state: true, data } as never)
    })
    const plan = await scanDissolvePlan('0')
    mockedMoveFiles.mockResolvedValue(true)
    mockedDeleteFiles.mockResolvedValue(true)

    const result = await executeDissolvePlan(plan)

    expect(result).toMatchObject({
      moved: 1,
      deletedDirs: 1,
      failedDirs: [],
      failures: [],
    })
    expect(result.movedFiles.map(item => item.sourcePath)).toEqual(['outer/video.mp4'])
    expect(result.deletedDirectories.map(item => item.path)).toEqual(['outer'])
  })
})
