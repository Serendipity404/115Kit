import type {
  BatchRenameItem,
  BatchRenamePreview,
  BatchRenameRules,
  BatchRenameScope,
  RenameConflictPolicy,
  RenamePreviewRow,
  RenamePreviewStatus,
} from '../batchRename'
import { DEFAULT_BATCH_RENAME_RULES } from '../batchRename'

export interface BatchRenameTemplateExample {
  label: string
  template: string
  description: string
}

export type BatchRenamePreviewFilter = 'all' | RenamePreviewStatus
export type BatchRenamePresetId = 'reset' | 'text-replace' | 'index-prefix' | 'index-suffix'

export interface BatchRenamePreset {
  id: BatchRenamePresetId
  label: string
  description: string
}

export interface BatchRenameStats {
  total: number
  files: number
  folders: number
  ready: number
  readyFiles: number
  readyFolders: number
  unchanged: number
  conflicts: number
  invalid: number
  autoAdjusted: number
}

export interface BatchRenameNameDiff {
  prefix: string
  originalChanged: string
  renamedChanged: string
  suffix: string
}

export interface BatchRenameFlowStep {
  key: string
  label: string
  detail: string
  active: boolean
}

/** 隔离 115 页面的全局快捷键，但不阻止输入框自身默认编辑行为。 */
export function stopBatchRenameEditorEvent(event: Event): void {
  event.stopPropagation()
}

export const BATCH_RENAME_PRESETS: BatchRenamePreset[] = [
  {
    id: 'text-replace',
    label: '纯文字替换',
    description: '保留查找与替换内容，清除前后缀、序号和高级格式',
  },
  {
    id: 'index-prefix',
    label: '01-原名称',
    description: '在处理后的名称前添加两位序号',
  },
  {
    id: 'index-suffix',
    label: '原名称-01',
    description: '在处理后的名称后添加两位序号',
  },
  {
    id: 'reset',
    label: '恢复默认',
    description: '清空全部规则并恢复默认扩展名与冲突设置',
  },
]

export const BATCH_RENAME_TEMPLATE_EXAMPLES: BatchRenameTemplateExample[] = [
  {
    label: '处理后的名称',
    template: '{name}',
    description: '使用经过查找替换后的名称（默认）',
  },
  {
    label: '序号在前',
    template: '{index}-{name}',
    description: '例如 01-视频名称.mp4',
  },
  {
    label: '序号在后',
    template: '{name}-{index}',
    description: '例如 视频名称-01.mp4',
  },
  {
    label: '保留原名并标记',
    template: '{original}-已整理',
    description: '忽略查找替换结果，在原名称后添加标记',
  },
]

/**
 * 返回点击预览原名称时应写入“查找内容”的文字。
 * 默认保护扩展名时仅返回文件主名称，确保填入后能立即匹配；文件夹始终返回完整名称。
 */
export function getFindTextFromOriginal(
  item: BatchRenameItem,
  preserveExtension: boolean,
): string {
  if (item.isFolder || !preserveExtension) {
    return item.name
  }
  const dot = item.name.lastIndexOf('.')
  if (dot <= 0 || dot === item.name.length - 1) {
    return item.name
  }
  return item.name.slice(0, dot)
}

function cloneDefaultRules(): BatchRenameRules {
  return {
    ...DEFAULT_BATCH_RENAME_RULES,
    numbering: { ...DEFAULT_BATCH_RENAME_RULES.numbering },
  }
}

/** 应用通用方案；除恢复默认外保留当前查找、替换和扩展名选择。 */
export function applyBatchRenamePreset(
  current: BatchRenameRules,
  preset: BatchRenamePresetId,
): BatchRenameRules {
  if (preset === 'reset') {
    return cloneDefaultRules()
  }
  const next: BatchRenameRules = {
    ...current,
    prefix: '',
    suffix: '',
    template: '{name}',
    numbering: {
      ...current.numbering,
      enabled: false,
      position: 'suffix',
    },
  }
  if (preset === 'text-replace') {
    return next
  }
  return {
    ...next,
    template: preset === 'index-prefix' ? '{index}-{name}' : '{name}-{index}',
    numbering: {
      enabled: true,
      start: 1,
      step: 1,
      padding: 2,
      position: 'template',
    },
  }
}

export function buildBatchRenameStats(
  scope: BatchRenameScope,
  preview: BatchRenamePreview,
): BatchRenameStats {
  return {
    total: scope.targets.length,
    files: scope.targets.filter(item => !item.isFolder).length,
    folders: scope.targets.filter(item => item.isFolder).length,
    ready: preview.readyRows.length,
    readyFiles: preview.readyRows.filter(item => !item.isFolder).length,
    readyFolders: preview.readyRows.filter(item => item.isFolder).length,
    unchanged: preview.unchangedCount,
    conflicts: preview.conflictCount,
    invalid: preview.invalidCount,
    autoAdjusted: preview.rows.filter(row => row.autoAdjusted).length,
  }
}

export function filterBatchRenameRows(
  rows: readonly RenamePreviewRow[],
  query: string,
  filter: BatchRenamePreviewFilter,
): RenamePreviewRow[] {
  const normalizedQuery = query.trim().toLocaleLowerCase()
  return rows.filter((row) => {
    const matchesStatus = filter === 'all' || row.status === filter
    const matchesQuery = !normalizedQuery
      || row.name.toLocaleLowerCase().includes(normalizedQuery)
      || row.newName.toLocaleLowerCase().includes(normalizedQuery)
    return matchesStatus && matchesQuery
  })
}

/** 计算原名称与新名称的公共前后缀，用于纯展示的差异高亮。 */
export function buildBatchRenameNameDiff(
  original: string,
  renamed: string,
): BatchRenameNameDiff {
  if (original === renamed) {
    return { prefix: original, originalChanged: '', renamedChanged: '', suffix: '' }
  }
  let prefixLength = 0
  const maxPrefix = Math.min(original.length, renamed.length)
  while (prefixLength < maxPrefix && original[prefixLength] === renamed[prefixLength]) {
    prefixLength += 1
  }
  let suffixLength = 0
  const maxSuffix = Math.min(
    original.length - prefixLength,
    renamed.length - prefixLength,
  )
  while (
    suffixLength < maxSuffix
    && original[original.length - suffixLength - 1]
    === renamed[renamed.length - suffixLength - 1]
  ) {
    suffixLength += 1
  }
  return {
    prefix: original.slice(0, prefixLength),
    originalChanged: original.slice(prefixLength, original.length - suffixLength),
    renamedChanged: renamed.slice(prefixLength, renamed.length - suffixLength),
    suffix: suffixLength ? original.slice(-suffixLength) : '',
  }
}

export function buildBatchRenameFlow(
  rules: BatchRenameRules,
): BatchRenameFlowStep[] {
  return [
    {
      key: 'replace',
      label: rules.useRegex ? '正则替换' : '文字替换',
      detail: rules.find ? `“${rules.find}” → “${rules.replacement}”` : '未设置查找内容',
      active: !!rules.find,
    },
    {
      key: 'template',
      label: '名称格式',
      detail: rules.template || '{name}',
      active: !!rules.template && rules.template !== '{name}',
    },
    {
      key: 'affix',
      label: '前后缀',
      detail: `${rules.prefix ? `前缀“${rules.prefix}”` : ''}${rules.prefix && rules.suffix ? '，' : ''}${rules.suffix ? `后缀“${rules.suffix}”` : ''}` || '未设置',
      active: !!rules.prefix || !!rules.suffix,
    },
    {
      key: 'numbering',
      label: '序号',
      detail: rules.numbering.enabled
        ? `从 ${rules.numbering.start} 开始，步长 ${rules.numbering.step}，${rules.numbering.padding} 位`
        : '未启用',
      active: rules.numbering.enabled,
    },
    {
      key: 'extension',
      label: '扩展名',
      detail: rules.preserveExtension ? '文件扩展名保持不变' : '允许规则修改扩展名',
      active: true,
    },
  ]
}

export function conflictPolicyLabel(policy: RenameConflictPolicy): string {
  return {
    'block': '发现冲突时阻止全部执行',
    'skip': '跳过冲突项，继续其他项目',
    'auto-suffix': '自动追加 (1)、(2) 避免冲突',
  }[policy]
}

export function buildBatchRenameConfirmation(
  stats: BatchRenameStats,
  policy: RenameConflictPolicy,
): string[] {
  return [
    `实际重命名 ${stats.ready} 项（${stats.readyFiles} 个文件，${stats.readyFolders} 个文件夹）`,
    `${stats.unchanged} 项名称未变化，${stats.conflicts} 项冲突，${stats.invalid} 项无效`,
    stats.autoAdjusted ? `${stats.autoAdjusted} 项已自动追加冲突序号` : '',
    `冲突策略：${conflictPolicyLabel(policy)}`,
  ].filter(Boolean)
}
