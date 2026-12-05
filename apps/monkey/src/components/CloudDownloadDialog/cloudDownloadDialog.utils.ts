import type {
  CloudDownloadDirectory,
  CloudDownloadRecentDirectoryItem,
  CloudDownloadTaskResult,
} from '@/utils/drive115/cloudDownload'
import {
  MAX_CLOUD_DOWNLOAD_INPUT_LENGTH,
  MAX_CLOUD_DOWNLOAD_LINKS,
  parseCloudDownloadInput,
} from '@/utils/drive115/cloudDownload.utils'

export type CloudDownloadResultFilter = 'all' | 'success' | 'failed'

export interface CloudDownloadInputSummary {
  urls: string[]
  rejected: string[]
  nonEmptyLines: number
  validCount: number
  invalidCount: number
  remainingCapacity: number
  overLinkLimit: boolean
  overLengthLimit: boolean
}

export const MAX_RECENT_DIRECTORIES = 5
export const MAX_CLOUD_DOWNLOAD_FOLDER_NAME_LENGTH = 255
export const CLOUD_DOWNLOAD_FOLDER_NAME_FORBIDDEN_PATTERN = /[<>:"/\\|?*]/

export interface CloudDownloadFolderNameValidation {
  name: string
  error: string
}

/** 规范化并校验新建文件夹名称。 */
export function validateCloudDownloadFolderName(
  value: string,
  existingNames: readonly string[] = [],
): CloudDownloadFolderNameValidation {
  const name = value.trim()
  if (!name) {
    return { name, error: '请输入文件夹名称' }
  }
  if (name.length > MAX_CLOUD_DOWNLOAD_FOLDER_NAME_LENGTH) {
    return { name, error: '文件夹名称过长，请不超过 255 个字符' }
  }
  if (CLOUD_DOWNLOAD_FOLDER_NAME_FORBIDDEN_PATTERN.test(name)) {
    return { name, error: '文件夹名称不能包含以下字符：< > : " / \\ | ? *' }
  }
  if (existingNames.includes(name)) {
    return { name, error: '当前目录已存在同名文件夹' }
  }
  return { name, error: '' }
}

/**
 * 从旧版页面 URL 读取当前目录 id
 */
export function getLegacyCurrentDirectoryId(
  url = top?.window.location.href ?? window.location.href,
): string {
  try {
    return new URL(url).searchParams.get('cid') ?? '0'
  }
  catch {
    return '0'
  }
}

export function resolveCloudDownloadCurrentDirectoryId(options: {
  explicitCid?: string
  newPage: boolean
  storageCid?: string
  legacyUrl?: string
}): string {
  const explicitCid = options.explicitCid?.trim()
  if (explicitCid) {
    return explicitCid
  }
  if (options.newPage) {
    return options.storageCid?.trim() || '0'
  }
  return getLegacyCurrentDirectoryId(options.legacyUrl)
}

/**
 * 最近目录按最早到最新排序、去重并限制为五项
 */
export function normalizeRecentDirectories(
  source: CloudDownloadRecentDirectoryItem[],
  resolved: Map<string, CloudDownloadDirectory>,
): CloudDownloadDirectory[] {
  const sorted = [...source]
    .filter(item => /^\d+$/.test(item.file_id.trim()))
    .sort((a, b) => Number(a.update_time) - Number(b.update_time))

  const result: CloudDownloadDirectory[] = []
  for (const item of sorted) {
    const directory = resolved.get(item.file_id.trim())
    if (!directory) {
      continue
    }
    const duplicateIndex = result.findIndex(entry => entry.cid === directory.cid)
    if (duplicateIndex >= 0) {
      result.splice(duplicateIndex, 1)
    }
    result.push(directory)
  }
  return result.slice(-MAX_RECENT_DIRECTORIES)
}

/**
 * 将目录移动到历史队尾
 */
export function touchRecentDirectory(
  history: CloudDownloadDirectory[],
  directory: CloudDownloadDirectory,
): CloudDownloadDirectory[] {
  return [
    ...history.filter(item => item.cid !== directory.cid),
    directory,
  ].slice(-MAX_RECENT_DIRECTORIES)
}

/**
 * 根据持久化开关选择初始保存目录
 */
export function selectInitialDirectory(options: {
  useCurrentDirectory: boolean
  currentDirectory: CloudDownloadDirectory | null
  recentDirectories: CloudDownloadDirectory[]
  defaultDirectory: CloudDownloadDirectory | null
}): CloudDownloadDirectory {
  if (options.useCurrentDirectory && options.currentDirectory) {
    return options.currentDirectory
  }
  return options.recentDirectories[options.recentDirectories.length - 1]
    ?? options.defaultDirectory
    ?? options.currentDirectory
    ?? { cid: '0', name: '根目录', fullPath: '根目录' }
}

/** 只从已成功解析的目录中选择初始保存位置。 */
export function selectVerifiedInitialDirectory(options: {
  useCurrentDirectory: boolean
  currentDirectory: CloudDownloadDirectory | null
  recentDirectories: CloudDownloadDirectory[]
  defaultDirectory: CloudDownloadDirectory | null
}): CloudDownloadDirectory | null {
  if (options.useCurrentDirectory && !options.currentDirectory) {
    return null
  }
  const directory = selectInitialDirectory(options)
  return [
    options.currentDirectory,
    options.defaultDirectory,
    ...options.recentDirectories,
  ].some(item => item?.cid === directory.cid)
    ? directory
    : null
}

/** 将剪贴板文本插入当前选区，并确保插入内容末尾恰好有一个换行。 */
export function insertCloudDownloadPastedText(
  value: string,
  pastedText: string,
  selectionStart: number,
  selectionEnd: number,
): { value: string, caretPosition: number } {
  const insertedText = `${pastedText.replace(/(?:\r\n?|\n)+$/, '')}\n`
  return {
    value: `${value.slice(0, selectionStart)}${insertedText}${value.slice(selectionEnd)}`,
    caretPosition: selectionStart + insertedText.length,
  }
}

/** 实时解析输入，用于展示统计；提交时继续复用相同协议校验。 */
export function buildCloudDownloadInputSummary(
  value: string,
): CloudDownloadInputSummary {
  const { urls, rejected } = parseCloudDownloadInput(value)
  const nonEmptyLines = value.split(/\r?\n/)
    .filter(line => line.trim().length > 0)
    .length
  return {
    urls,
    rejected,
    nonEmptyLines,
    validCount: urls.length,
    invalidCount: rejected.length,
    remainingCapacity: Math.max(0, MAX_CLOUD_DOWNLOAD_LINKS - urls.length),
    overLinkLimit: urls.length > MAX_CLOUD_DOWNLOAD_LINKS,
    overLengthLimit: value.length > MAX_CLOUD_DOWNLOAD_INPUT_LENGTH,
  }
}

/** 云下载结果汇总 */
export function summarizeCloudDownloadResults(
  results: CloudDownloadTaskResult[],
): {
  succeeded: CloudDownloadTaskResult[]
  failed: CloudDownloadTaskResult[]
} {
  return {
    succeeded: results.filter(item => item.state),
    failed: results.filter(item => !item.state),
  }
}

export function filterCloudDownloadResults(
  results: readonly CloudDownloadTaskResult[],
  filter: CloudDownloadResultFilter,
): CloudDownloadTaskResult[] {
  if (filter === 'success') {
    return results.filter(item => item.state)
  }
  if (filter === 'failed') {
    return results.filter(item => !item.state)
  }
  return [...results]
}

export function cloudDownloadResultName(
  result: CloudDownloadTaskResult,
): string {
  return result.name || result.url || result.info_hash || '未知任务'
}

/** 格式化字节数 */
export function formatBytes(value: number): string {
  if (!Number.isFinite(value) || value <= 0) {
    return '0 B'
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = Math.min(
    Math.floor(Math.log(value) / Math.log(1024)),
    units.length - 1,
  )
  const number = value / 1024 ** index
  return `${number >= 10 || index === 0 ? number.toFixed(0) : number.toFixed(1)} ${units[index]}`
}
