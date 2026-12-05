import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_BATCH_RENAME_RULES, transformBatchRenameItem } from '../features/batchRename'
import {
  applyBatchRenamePreset,
  BATCH_RENAME_TEMPLATE_EXAMPLES,
  buildBatchRenameConfirmation,
  buildBatchRenameFlow,
  buildBatchRenameNameDiff,
  buildBatchRenameStats,
  filterBatchRenameRows,
  getFindTextFromOriginal,
  stopBatchRenameEditorEvent,
} from '../features/BatchRenameDialog/batchRenameDialog.utils'

vi.mock('@/utils/drive115', () => ({
  drive115: {},
}))

const file = { id: '1', name: '示例视频.mp4', isFolder: false }
const folder = { id: '2', name: '示例.目录', isFolder: true }

describe('batchRenameDialog', () => {
  it('保护扩展名时一键填入文件主名称', () => {
    expect(getFindTextFromOriginal(file, true)).toBe('示例视频')
  })

  it('允许修改扩展名时一键填入完整文件名', () => {
    expect(getFindTextFromOriginal(file, false)).toBe('示例视频.mp4')
  })

  it('文件夹始终填入完整原名称', () => {
    expect(getFindTextFromOriginal(folder, true)).toBe('示例.目录')
  })

  it('无普通扩展名的文件保持完整名称', () => {
    expect(getFindTextFromOriginal({ ...file, name: '.gitignore' }, true)).toBe('.gitignore')
    expect(getFindTextFromOriginal({ ...file, name: 'README.' }, true)).toBe('README.')
  })

  it('编辑事件仅停止冒泡，不阻止复制粘贴默认行为', () => {
    const event = {
      stopPropagation: vi.fn(),
      preventDefault: vi.fn(),
    } as unknown as Event

    stopBatchRenameEditorEvent(event)

    expect(event.stopPropagation).toHaveBeenCalledOnce()
    expect(event.preventDefault).not.toHaveBeenCalled()
  })

  it('通用方案只覆盖声明的规则并保留查找内容', () => {
    const current = {
      ...DEFAULT_BATCH_RENAME_RULES,
      find: '旧名称',
      replacement: '新名称',
      prefix: '前-',
      suffix: '-后',
      numbering: { ...DEFAULT_BATCH_RENAME_RULES.numbering },
    }

    expect(applyBatchRenamePreset(current, 'text-replace')).toMatchObject({
      find: '旧名称',
      replacement: '新名称',
      prefix: '',
      suffix: '',
      template: '{name}',
      numbering: { enabled: false },
    })
    expect(applyBatchRenamePreset(current, 'index-prefix')).toMatchObject({
      find: '旧名称',
      template: '{index}-{name}',
      numbering: { enabled: true, padding: 2, position: 'template' },
    })
    expect(applyBatchRenamePreset(current, 'index-suffix')).toMatchObject({
      template: '{name}-{index}',
    })
    expect(applyBatchRenamePreset(current, 'reset')).toEqual(DEFAULT_BATCH_RENAME_RULES)
  })

  it('生成范围与预览状态统计', () => {
    const scope = { targets: [file, folder], allItems: [file, folder], selectedMode: true }
    const rows = [
      { ...file, newName: '新视频.mp4', status: 'ready' as const, reason: '', autoAdjusted: false },
      { ...folder, newName: folder.name, status: 'unchanged' as const, reason: '名称未变化', autoAdjusted: false },
    ]
    const stats = buildBatchRenameStats(scope, {
      rows,
      readyRows: rows.slice(0, 1),
      invalidCount: 0,
      conflictCount: 0,
      unchangedCount: 1,
      canExecute: true,
    })

    expect(stats).toEqual({
      total: 2,
      files: 1,
      folders: 1,
      ready: 1,
      readyFiles: 1,
      readyFolders: 0,
      unchanged: 1,
      conflicts: 0,
      invalid: 0,
      autoAdjusted: 0,
    })
    expect(buildBatchRenameConfirmation(stats, 'skip')).toContain('冲突策略：跳过冲突项，继续其他项目')
  })

  it('按状态和原名称或新名称筛选预览', () => {
    const rows = [
      { ...file, newName: '电影.mp4', status: 'ready' as const, reason: '', autoAdjusted: false },
      { ...folder, newName: '归档目录', status: 'conflict' as const, reason: '名称冲突', autoAdjusted: false },
    ]

    expect(filterBatchRenameRows(rows, '电影', 'all').map(row => row.id)).toEqual(['1'])
    expect(filterBatchRenameRows(rows, '示例', 'conflict').map(row => row.id)).toEqual(['2'])
    expect(filterBatchRenameRows(rows, '', 'ready').map(row => row.id)).toEqual(['1'])
  })

  it('切分名称差异并保留公共前后缀', () => {
    expect(buildBatchRenameNameDiff('abc.txt', 'axc.txt')).toEqual({
      prefix: 'a',
      originalChanged: 'b',
      renamedChanged: 'x',
      suffix: 'c.txt',
    })
    expect(buildBatchRenameNameDiff('a.txt', 'a-01.txt')).toEqual({
      prefix: 'a',
      originalChanged: '',
      renamedChanged: '-01',
      suffix: '.txt',
    })
  })

  it('按真实转换顺序生成规则流程摘要', () => {
    const flow = buildBatchRenameFlow({
      ...DEFAULT_BATCH_RENAME_RULES,
      find: 'S01',
      replacement: '第一季',
      prefix: '剧集-',
      numbering: { ...DEFAULT_BATCH_RENAME_RULES.numbering, enabled: true },
    })

    expect(flow.map(step => step.key)).toEqual(['replace', 'template', 'affix', 'numbering', 'extension'])
    expect(flow.filter(step => step.active).map(step => step.key)).toEqual(['replace', 'affix', 'numbering', 'extension'])
  })

  it('高级名称格式示例均可由现有转换器生成预览', () => {
    const names = BATCH_RENAME_TEMPLATE_EXAMPLES.map((example) => {
      return transformBatchRenameItem(file, 0, {
        find: '示例',
        replacement: '电影',
        useRegex: false,
        caseSensitive: true,
        prefix: '',
        suffix: '',
        template: example.template,
        preserveExtension: true,
        numbering: {
          enabled: true,
          start: 1,
          step: 1,
          padding: 2,
          position: 'template',
        },
      }).name
    })

    expect(names).toEqual([
      '电影视频.mp4',
      '01-电影视频.mp4',
      '电影视频-01.mp4',
      '示例视频-已整理.mp4',
    ])
  })
})
