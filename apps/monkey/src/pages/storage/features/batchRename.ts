import type { StorageFileItem } from '@/types/storage'
import { drive115 } from '@/utils/drive115'
import { getDirectFiles, isFolderItem } from './fileTools'
import { getSelectedItems } from './selectedItems'

export interface BatchRenameItem {
  id: string
  name: string
  isFolder: boolean
}

export type RenameNumberingPosition = 'prefix' | 'suffix' | 'template'
export type RenameConflictPolicy = 'block' | 'skip' | 'auto-suffix'
export type RenamePreviewStatus = 'ready' | 'unchanged' | 'conflict' | 'invalid'

export interface BatchRenameRules {
  find: string
  replacement: string
  useRegex: boolean
  caseSensitive: boolean
  prefix: string
  suffix: string
  template: string
  preserveExtension: boolean
  numbering: {
    enabled: boolean
    start: number
    step: number
    padding: number
    position: RenameNumberingPosition
  }
}

export interface BatchRenameScope {
  allItems: BatchRenameItem[]
  targets: BatchRenameItem[]
  selectedMode: boolean
}

export type RenamePreviewRow = BatchRenameItem & {
  newName: string
  status: RenamePreviewStatus
  reason: string
  autoAdjusted: boolean
}

export interface BatchRenamePreview {
  rows: RenamePreviewRow[]
  readyRows: RenamePreviewRow[]
  invalidCount: number
  conflictCount: number
  unchangedCount: number
  canExecute: boolean
}

export interface BatchRenameProgress {
  completed: number
  total: number
  succeeded: number
  failed: number
  current: string
}

export interface BatchRenameExecutionResult {
  succeeded: RenamePreviewRow[]
  failed: Array<RenamePreviewRow & { error: string }>
}

export const DEFAULT_BATCH_RENAME_RULES: BatchRenameRules = {
  find: '',
  replacement: '',
  useRegex: false,
  caseSensitive: true,
  prefix: '',
  suffix: '',
  template: '{name}',
  preserveExtension: true,
  numbering: {
    enabled: false,
    start: 1,
    step: 1,
    padding: 1,
    position: 'suffix',
  },
}

function toBatchRenameItem(item: StorageFileItem): BatchRenameItem | null {
  const isFolder = isFolderItem(item)
  const id = item.fid || (isFolder ? item.cid : '')
  if (!id || !item.n) {
    return null
  }
  return { id, name: item.n, isFolder }
}

/** 加载当前目录全部直接子项，并按 DOM 勾选项确定处理范围。 */
export async function loadBatchRenameScope(cid: string): Promise<BatchRenameScope> {
  const allItems = (await getDirectFiles(cid))
    .map(toBatchRenameItem)
    .filter((item): item is BatchRenameItem => item !== null)
  const selected = getSelectedItems()
  if (!selected.length) {
    return { allItems, targets: allItems, selectedMode: false }
  }

  const byId = new Map(allItems.map(item => [item.id, item]))
  const targets = selected.map((item) => {
    return byId.get(item.id) ?? {
      id: item.id,
      name: item.name,
      isFolder: item.isFolder,
    }
  })
  return { allItems, targets, selectedMode: true }
}

function splitExtension(name: string, isFolder: boolean, preserve: boolean) {
  if (isFolder || !preserve) {
    return { stem: name, extension: '' }
  }
  const dot = name.lastIndexOf('.')
  if (dot <= 0 || dot === name.length - 1) {
    return { stem: name, extension: '' }
  }
  return { stem: name.slice(0, dot), extension: name.slice(dot) }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function replaceName(value: string, rules: BatchRenameRules): string {
  if (!rules.find) {
    return value
  }
  const source = rules.useRegex ? rules.find : escapeRegExp(rules.find)
  const expression = new RegExp(source, rules.caseSensitive ? 'g' : 'gi')
  return value.replace(expression, rules.replacement)
}

function formattedIndex(index: number, rules: BatchRenameRules): string {
  const value = rules.numbering.start + index * rules.numbering.step
  return String(value).padStart(Math.max(1, rules.numbering.padding), '0')
}

/** 按固定流水线生成单项的新名称。 */
export function transformBatchRenameItem(
  item: BatchRenameItem,
  index: number,
  rules: BatchRenameRules,
): { name: string, error: string } {
  try {
    const { stem, extension } = splitExtension(
      item.name,
      item.isFolder,
      rules.preserveExtension,
    )
    const replaced = replaceName(stem, rules)
    const sequence = formattedIndex(index, rules)
    const template = rules.template || '{name}'
    const includesExtension = template.includes('{ext}')
    let name = template.replace(
      /\{(name|original|index|ext)\}/g,
      (_, token: string) => {
        if (token === 'name')
          return replaced
        if (token === 'original')
          return stem
        if (token === 'index')
          return sequence
        return extension
      },
    )
    name = `${rules.prefix}${name}${rules.suffix}`
    if (rules.numbering.enabled && rules.numbering.position !== 'template') {
      name = rules.numbering.position === 'prefix'
        ? `${sequence}${name}`
        : `${name}${sequence}`
    }
    if (extension && !includesExtension) {
      name += extension
    }
    return { name: name.trim(), error: '' }
  }
  catch (error) {
    return {
      name: item.name,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

function validateName(name: string): string {
  if (!name || name === '.' || name === '..') {
    return '名称不能为空'
  }
  const hasControlCharacter = Array.from(name)
    .some(character => character.charCodeAt(0) < 32)
  if (/[\\/:*?"<>|]/.test(name) || hasControlCharacter) {
    return '名称包含不允许的字符'
  }
  if (/[. ]$/.test(name)) {
    return '名称不能以空格或句点结尾'
  }
  if (name.length > 255) {
    return '名称不能超过 255 个字符'
  }
  return ''
}

function normalizedName(name: string): string {
  return name.normalize('NFC').toLocaleLowerCase()
}

function appendConflictSuffix(name: string, isFolder: boolean, index: number): string {
  if (isFolder) {
    return `${name} (${index})`
  }
  const dot = name.lastIndexOf('.')
  if (dot <= 0) {
    return `${name} (${index})`
  }
  return `${name.slice(0, dot)} (${index})${name.slice(dot)}`
}

/** 生成预览并应用阻止、跳过或自动后缀冲突策略。 */
export function buildBatchRenamePreview(
  scope: BatchRenameScope,
  rules: BatchRenameRules,
  conflictPolicy: RenameConflictPolicy,
): BatchRenamePreview {
  const rows = scope.targets.map<RenamePreviewRow>((item, index) => {
    const transformed = transformBatchRenameItem(item, index, rules)
    const validationError = transformed.error || validateName(transformed.name)
    return {
      ...item,
      newName: transformed.name,
      status: validationError
        ? 'invalid'
        : transformed.name === item.name
          ? 'unchanged'
          : 'ready',
      reason: validationError || (transformed.name === item.name ? '名称未变化' : ''),
      autoAdjusted: false,
    }
  })

  if (conflictPolicy === 'auto-suffix') {
    const changingIds = new Set(
      rows
        .filter(row => row.status === 'ready')
        .map(row => row.id),
    )
    const occupied = new Set(
      scope.allItems
        .filter(item => !changingIds.has(item.id))
        .map(item => normalizedName(item.name)),
    )
    for (const row of rows) {
      if (row.status !== 'ready') {
        continue
      }
      let candidate = row.newName
      let suffix = 1
      while (occupied.has(normalizedName(candidate))) {
        candidate = appendConflictSuffix(row.newName, row.isFolder, suffix)
        suffix += 1
      }
      row.autoAdjusted = candidate !== row.newName
      row.newName = candidate
      if (row.autoAdjusted) {
        row.reason = '已自动追加序号以避免冲突'
      }
      occupied.add(normalizedName(candidate))
    }
  }
  else {
    const targetCounts = new Map<string, number>()
    for (const row of rows) {
      if (row.status === 'ready') {
        const key = normalizedName(row.newName)
        targetCounts.set(key, (targetCounts.get(key) ?? 0) + 1)
      }
    }
    const markConflict = (row: RenamePreviewRow) => {
      row.status = 'conflict'
      row.reason = conflictPolicy === 'skip'
        ? '名称冲突，将跳过此项'
        : '名称与当前目录中的其他项目冲突'
    }
    for (const row of rows) {
      if (row.status === 'ready'
        && (targetCounts.get(normalizedName(row.newName)) ?? 0) > 1) {
        markConflict(row)
      }
    }

    /** 跳过项不会释放原名称，需要迭代传播其造成的后续冲突。 */
    let foundConflict = true
    while (foundConflict) {
      foundConflict = false
      const releasingIds = new Set(
        rows.filter(row => row.status === 'ready').map(row => row.id),
      )
      const occupied = new Set(
        scope.allItems
          .filter(item => !releasingIds.has(item.id))
          .map(item => normalizedName(item.name)),
      )
      for (const row of rows) {
        if (row.status === 'ready' && occupied.has(normalizedName(row.newName))) {
          markConflict(row)
          foundConflict = true
        }
      }
    }
  }

  const readyRows = rows.filter(row => row.status === 'ready')
  const invalidCount = rows.filter(row => row.status === 'invalid').length
  const conflictCount = rows.filter(row => row.status === 'conflict').length
  const unchangedCount = rows.filter(row => row.status === 'unchanged').length
  return {
    rows,
    readyRows,
    invalidCount,
    conflictCount,
    unchangedCount,
    canExecute: readyRows.length > 0
      && invalidCount === 0
      && (conflictPolicy !== 'block' || conflictCount === 0),
  }
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }
  return String(error)
}

/**
 * 优先整体提交；失败时递归拆分，直至隔离到单项错误。
 */
export async function executeBatchRename(
  rows: RenamePreviewRow[],
  onProgress?: (progress: BatchRenameProgress) => void,
): Promise<BatchRenameExecutionResult> {
  const succeeded: RenamePreviewRow[] = []
  const failed: Array<RenamePreviewRow & { error: string }> = []
  let completed = 0
  const reportProgress = (current: string) => {
    onProgress?.({
      completed,
      total: rows.length,
      succeeded: succeeded.length,
      failed: failed.length,
      current,
    })
  }
  reportProgress('正在提交重命名计划…')

  const run = async (batch: RenamePreviewRow[]): Promise<void> => {
    if (!batch.length) {
      return
    }
    try {
      const mapping = Object.fromEntries(batch.map(row => [row.id, row.newName]))
      const response = await drive115.renameFiles(mapping)
      if (!response.state) {
        throw new Error(response.error || response.message || '批量重命名失败')
      }
      succeeded.push(...batch)
      completed += batch.length
      reportProgress(
        batch.length === 1
          ? batch[0]!.name
          : `${batch[0]!.name} 等 ${batch.length} 项`,
      )
    }
    catch (error) {
      if (batch.length === 1) {
        failed.push({ ...batch[0]!, error: errorMessage(error) })
        completed += 1
        reportProgress(batch[0]!.name)
        return
      }
      const middle = Math.ceil(batch.length / 2)
      await run(batch.slice(0, middle))
      await run(batch.slice(middle))
    }
  }

  await run(rows)
  return { succeeded, failed }
}
