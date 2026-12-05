import type {
  DissolveConflict,
  DissolveDirectoryRef,
  DissolveFailure,
  DissolvePlan,
  DissolveResult,
  DissolveTarget,
} from '../fileTools'
import type { SelectedItem } from '../selectedItems'

export interface DissolveScope {
  mode: 'all' | 'selected' | 'invalid'
  selectedDirectories: DissolveDirectoryRef[]
  ignoredFiles: DissolveDirectoryRef[]
  canScan: boolean
  title: string
  detail: string
}

export interface DissolveModeDescription {
  title: string
  summary: string
  source: string
  destination: string
  kept: string
  deleted: string
  danger: boolean
}

export interface DissolveResultSummary {
  tone: 'success' | 'warning' | 'error'
  title: string
  detail: string
}

export interface DissolveResultDetails {
  movedFiles: DissolveResult['movedFiles']
  deletedDirectories: DissolveResult['deletedDirectories']
  hiddenMovedFiles: number
  hiddenDeletedDirectories: number
}

export const DISSOLVE_RESULT_DETAIL_LIMIT = 100

/** 安全解析选择范围；有任何勾选项时绝不回退到全目录。 */
export function resolveDissolveScope(selectedItems: SelectedItem[]): DissolveScope {
  if (!selectedItems.length) {
    return {
      mode: 'all',
      selectedDirectories: [],
      ignoredFiles: [],
      canScan: true,
      title: '当前目录的全部直接子目录',
      detail: '将自动扫描每个子目录的全部层级，不处理当前目录中的直接文件',
    }
  }

  const selectedDirectories = selectedItems
    .filter(item => item.isFolder)
    .map(item => ({ id: item.id, name: item.name }))
  const ignoredFiles = selectedItems
    .filter(item => !item.isFolder)
    .map(item => ({ id: item.id, name: item.name }))

  if (!selectedDirectories.length) {
    return {
      mode: 'invalid',
      selectedDirectories,
      ignoredFiles,
      canScan: false,
      title: `已选择 ${ignoredFiles.length} 个文件`,
      detail: '解散子目录仅支持目录；不会改为处理当前目录，也不会发送移动或删除请求',
    }
  }

  return {
    mode: 'selected',
    selectedDirectories,
    ignoredFiles,
    canScan: true,
    title: `已选择 ${selectedDirectories.length} 个目录`,
    detail: ignoredFiles.length
      ? `另外选择的 ${ignoredFiles.length} 个文件不参与本次操作`
      : '仅处理这些选中目录，不扫描当前目录中的其他目录',
  }
}

export function describeDissolveMode(
  target: DissolveTarget,
  selectedMode: boolean,
): DissolveModeDescription {
  if (!selectedMode) {
    return {
      title: '汇总到当前目录',
      summary: '把所有后代文件移动到当前目录，随后删除已清空的子目录',
      source: '当前目录的全部直接子目录及其后代',
      destination: '当前目录',
      kept: '当前目录及其原有直接文件',
      deleted: '扫描到的全部子目录（仅在成功清空后）',
      danger: true,
    }
  }
  if (target === 'self') {
    return {
      title: '汇总到各选中目录（推荐）',
      summary: '每个选中目录分别汇总，选中目录本身及其直接文件保留',
      source: '各选中目录的后代子目录',
      destination: '对应的选中目录',
      kept: '选中目录及其中原有直接文件',
      deleted: '选中目录里面成功清空的后代目录',
      danger: false,
    }
  }
  return {
    title: '全部汇总到当前目录',
    summary: '文件跨选中目录汇总到当前目录，选中目录本身也会删除',
    source: '选中目录及其全部后代',
    destination: '当前目录',
    kept: '当前目录及其原有项目',
    deleted: '选中目录和其中成功清空的全部后代目录',
    danger: true,
  }
}

export function formatDissolveSnapshotTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function buildDissolveConfirmation(plan: DissolvePlan): string[] {
  const mode = describeDissolveMode(plan.target, plan.keptDirectories.length > 0)
  const lines = [
    `移动 ${plan.files.length} 个文件到${mode.destination}`,
    `删除 ${plan.directories.length} 个成功清空的目录`,
  ]
  if (plan.keptDirectories.length) {
    lines.push(`保留 ${plan.keptDirectories.length} 个选中目录`)
  }
  if (plan.keptFiles.length) {
    lines.push(`原地保留 ${plan.keptFiles.length} 个直接文件`)
  }
  if (plan.ignoredFiles.length) {
    lines.push(`忽略 ${plan.ignoredFiles.length} 个已选文件`)
  }
  if (plan.conflicts.length) {
    lines.push(`存在 ${plan.conflicts.length} 组潜在同名冲突，115 可能拒绝对应移动`)
  }
  return lines
}

export function summarizeDissolveConflicts(
  conflicts: readonly DissolveConflict[],
): string {
  if (!conflicts.length) {
    return '未发现潜在同名冲突'
  }
  const existing = conflicts.filter(conflict => conflict.existingTarget).length
  const internal = conflicts.length - existing
  return [
    existing ? `${existing} 组与目标位置现有项目同名` : '',
    internal ? `${internal} 组待移动文件彼此同名` : '',
  ].filter(Boolean).join('，')
}

export function failureStageLabel(stage: DissolveFailure['stage']): string {
  return {
    move: '移动失败',
    delete: '删除失败',
    blocked: '安全保留',
  }[stage]
}

/** 限制结果明细的 DOM 数量，同时保留完整结果数量用于统计。 */
export function buildDissolveResultDetails(
  result: DissolveResult,
  limit = DISSOLVE_RESULT_DETAIL_LIMIT,
): DissolveResultDetails {
  const safeLimit = Math.max(0, Math.floor(limit))
  return {
    movedFiles: result.movedFiles.slice(0, safeLimit),
    deletedDirectories: result.deletedDirectories.slice(0, safeLimit),
    hiddenMovedFiles: Math.max(0, result.movedFiles.length - safeLimit),
    hiddenDeletedDirectories: Math.max(
      0,
      result.deletedDirectories.length - safeLimit,
    ),
  }
}

export function summarizeDissolveResult(
  result: DissolveResult,
): DissolveResultSummary {
  const changed = result.moved > 0 || result.deletedDirs > 0
  if (!result.failures.length) {
    return {
      tone: 'success',
      title: '解散完成',
      detail: `已移动 ${result.moved} 个文件，删除 ${result.deletedDirs} 个目录`,
    }
  }
  if (changed) {
    return {
      tone: 'warning',
      title: '部分项目处理完成',
      detail: `已移动 ${result.moved} 个文件、删除 ${result.deletedDirs} 个目录；${result.failures.length} 个目录需要检查`,
    }
  }
  return {
    tone: 'error',
    title: '本次未完成任何变更',
    detail: `${result.failures.length} 个目录处理失败，原目录已尽可能保留`,
  }
}
