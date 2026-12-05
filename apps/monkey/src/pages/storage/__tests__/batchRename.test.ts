import type { BatchRenameRules, BatchRenameScope, RenamePreviewRow } from '../features/batchRename'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { drive115 } from '@/utils/drive115'
import {
  buildBatchRenamePreview,
  DEFAULT_BATCH_RENAME_RULES,
  executeBatchRename,
  transformBatchRenameItem,
} from '../features/batchRename'

vi.mock('@/utils/drive115', () => ({
  drive115: {
    getFiles: vi.fn(),
    renameFiles: vi.fn(),
  },
}))

const mockedRenameFiles = vi.mocked(drive115.renameFiles)

function rules(overrides: Partial<BatchRenameRules> = {}): BatchRenameRules {
  return {
    ...DEFAULT_BATCH_RENAME_RULES,
    ...overrides,
    numbering: {
      ...DEFAULT_BATCH_RENAME_RULES.numbering,
      ...overrides.numbering,
    },
  }
}

function scope(
  targets: BatchRenameScope['targets'],
  allItems: BatchRenameScope['allItems'] = targets,
): BatchRenameScope {
  return { targets, allItems, selectedMode: true }
}

beforeEach(() => vi.resetAllMocks())

describe('batchRename', () => {
  it('普通替换默认只处理主文件名并保留扩展名', () => {
    const result = transformBatchRenameItem(
      { id: '1', name: 'Episode.txt', isFolder: false },
      0,
      rules({ find: 'Episode', replacement: 'EP', prefix: '[', suffix: ']' }),
    )
    expect(result).toEqual({ name: '[EP].txt', error: '' })
  })

  it('允许修改扩展名时处理完整文件名', () => {
    const result = transformBatchRenameItem(
      { id: '1', name: 'video.txt', isFolder: false },
      0,
      rules({ find: 'txt', replacement: 'md', preserveExtension: false }),
    )
    expect(result.name).toBe('video.md')
  })

  it('正则、模板与补零序号按固定流水线生成名称', () => {
    const result = transformBatchRenameItem(
      { id: '1', name: 'EPISODE-12.mkv', isFolder: false },
      2,
      rules({
        find: 'episode-(\\d+)',
        replacement: 'S01E$1',
        useRegex: true,
        caseSensitive: false,
        template: '{index}-{name}',
        numbering: { enabled: true, start: 3, step: 2, padding: 3, position: 'template' },
      }),
    )
    expect(result.name).toBe('007-S01E12.mkv')
  })

  it('非法正则在预览中标记为无效并阻止执行', () => {
    const preview = buildBatchRenamePreview(
      scope([{ id: '1', name: 'a.txt', isFolder: false }]),
      rules({ find: '[', useRegex: true }),
      'skip',
    )
    expect(preview.invalidCount).toBe(1)
    expect(preview.canExecute).toBe(false)
  })

  it('阻止策略检测重复目标名称', () => {
    const preview = buildBatchRenamePreview(
      scope([
        { id: '1', name: 'a.txt', isFolder: false },
        { id: '2', name: 'b.txt', isFolder: false },
      ]),
      rules({ template: 'same' }),
      'block',
    )
    expect(preview.conflictCount).toBe(2)
    expect(preview.readyRows).toHaveLength(0)
    expect(preview.canExecute).toBe(false)
  })

  it('跳过策略保留非冲突项继续执行', () => {
    const targets = [
      { id: '1', name: 'a.txt', isFolder: false },
      { id: '2', name: 'b.txt', isFolder: false },
    ]
    const preview = buildBatchRenamePreview(
      scope(targets, [...targets, { id: '3', name: 'a-new.txt', isFolder: false }]),
      rules({ template: '{name}-new' }),
      'skip',
    )
    expect(preview.rows[0]?.status).toBe('conflict')
    expect(preview.rows[1]?.status).toBe('ready')
    expect(preview.canExecute).toBe(true)
  })

  it('跳过项保留原名时会继续传播后续冲突', () => {
    const targets = [
      { id: '1', name: 'a', isFolder: true },
      { id: '2', name: 'x-a', isFolder: true },
    ]
    const preview = buildBatchRenamePreview(
      scope(targets, [...targets, { id: '3', name: 'x-x-a', isFolder: true }]),
      rules({ prefix: 'x-' }),
      'skip',
    )
    expect(preview.conflictCount).toBe(2)
    expect(preview.readyRows).toHaveLength(0)
  })

  it('自动后缀策略在文件扩展名前追加序号', () => {
    const preview = buildBatchRenamePreview(
      scope([
        { id: '1', name: 'a.txt', isFolder: false },
        { id: '2', name: 'b.txt', isFolder: false },
      ]),
      rules({ template: 'same' }),
      'auto-suffix',
    )
    expect(preview.rows.map(row => row.newName)).toEqual(['same.txt', 'same (1).txt'])
    expect(preview.readyRows).toHaveLength(2)
  })

  it('文件夹按完整名称处理并在末尾追加冲突序号', () => {
    const preview = buildBatchRenamePreview(
      scope([
        { id: '1', name: '目录A', isFolder: true },
        { id: '2', name: '目录B', isFolder: true },
      ]),
      rules({ template: '目录' }),
      'auto-suffix',
    )
    expect(preview.rows.map(row => row.newName)).toEqual(['目录', '目录 (1)'])
  })

  it('整体请求失败后递归拆分并隔离单项失败', async () => {
    mockedRenameFiles.mockImplementation(async (mapping) => {
      if ('bad' in mapping)
        throw new Error('服务端拒绝')
      return { state: true }
    })
    const rows = [
      { id: 'good-1', name: 'a', newName: 'A', isFolder: false, status: 'ready', reason: '', autoAdjusted: false },
      { id: 'bad', name: 'b', newName: 'B', isFolder: false, status: 'ready', reason: '', autoAdjusted: false },
      { id: 'good-2', name: 'c', newName: 'C', isFolder: false, status: 'ready', reason: '', autoAdjusted: false },
    ] satisfies RenamePreviewRow[]
    const progress = vi.fn()

    const result = await executeBatchRename(rows, progress)

    expect(result.succeeded.map(item => item.id)).toEqual(['good-1', 'good-2'])
    expect(result.failed).toMatchObject([{ id: 'bad', error: '服务端拒绝' }])
    expect(mockedRenameFiles).toHaveBeenCalledTimes(5)
    expect(progress).toHaveBeenLastCalledWith({
      completed: 3,
      total: 3,
      succeeded: 2,
      failed: 1,
      current: 'c',
    })
    expect(progress).toHaveBeenNthCalledWith(1, {
      completed: 0,
      total: 3,
      succeeded: 0,
      failed: 0,
      current: '正在提交重命名计划…',
    })
  })
})
