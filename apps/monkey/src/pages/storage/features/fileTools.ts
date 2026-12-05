import type { CleanRuleItem, CleanRules } from '@/types/fileTools'
import type { StorageFileItem } from '@/types/storage'
import { drive115 } from '@/utils/drive115'

// 类型上移至 types/fileTools.ts，此处 re-export 保持既有导入路径兼容
export type { CleanRuleItem, CleanRules }

/** 分页大小 */
const PAGE_SIZE = 1150

/**
 * 是否文件夹项
 * @description 115 API 数据中文件夹项没有 fid（自己的 id 在 cid 字段）；
 * 文件项（视频/图片/文档等）都有 fid。不能用 iv 判定（iv 是「是否视频」标志，
 * 非视频文件没有 iv 字段，会被误判为文件夹）。
 */
export function isFolderItem(item: StorageFileItem | { fid?: string }): boolean {
  return !item.fid
}

/**
 * 判断文件是否匹配清理规则
 * @description 两类条件（后缀/关键词）独立 OR：任一条目匹配即清理；
 * 每条目 = 名称匹配 且（若填了大小上限）大小不超过该上限
 */
export function matchesCleanRules(
  name: string,
  size: number,
  rules: CleanRules,
): boolean {
  const { suffixes, keywords } = rules
  const lower = name.toLowerCase()

  /** 后缀条目匹配（列表内 OR）：名称以 .后缀 结尾，且不超过该条的大小上限 */
  const suffixList = (suffixes ?? [])
    .map(item => ({ ...item, value: item.value.trim().toLowerCase() }))
    .filter(item => item.value)
  if (
    suffixList.some(item =>
      lower.endsWith(`.${item.value}`)
      && sizeFits(item.maxSizeMB, size),
    )
  ) {
    return true
  }

  /** 关键词条目匹配（列表内 OR）：名称包含关键词，且不超过该条的大小上限 */
  const keywordList = (keywords ?? [])
    .map(item => ({ ...item, value: item.value.trim() }))
    .filter(item => item.value)
  if (
    keywordList.some(item =>
      name.includes(item.value)
      && sizeFits(item.maxSizeMB, size),
    )
  ) {
    return true
  }

  return false
}

/** 文件夹仅按独立关键词匹配，不应用文件大小或后缀规则 */
export function matchesFolderRules(name: string, rules: CleanRules): boolean {
  return (rules.folderKeywords ?? []).some((keyword) => {
    const value = keyword.trim()
    return Boolean(value) && name.includes(value)
  })
}

/**
 * 判断大小是否满足条目大小上限（不填/非法/<=0 视为不限）
 */
function sizeFits(maxSizeMB: number | undefined, size: number): boolean {
  if (maxSizeMB == null || Number.isNaN(maxSizeMB) || maxSizeMB <= 0) {
    return true
  }
  return size <= maxSizeMB * 1024 * 1024
}

/**
 * 获取目录下所有直接文件项
 */
export async function getDirectFiles(cid: string): Promise<StorageFileItem[]> {
  const files: StorageFileItem[] = []
  const seenIds = new Set<string>()
  let offset = 0

  while (true) {
    const res = await drive115.getFiles({
      aid: 1,
      cid,
      offset,
      limit: PAGE_SIZE,
      show_dir: 1,
      nf: '',
      qid: 0,
      type: 0,
      source: '',
      format: 'json',
      star: '',
      is_q: '',
      is_share: '',
      r_all: 1,
      o: 'file_name',
      asc: 1,
      cur: Math.floor(offset / PAGE_SIZE) + 1,
      natsort: 1,
    })
    if (!res.state || !Array.isArray(res.data)) {
      break
    }

    const page = res.data as unknown as StorageFileItem[]
    let added = 0
    for (const item of page) {
      const id = item.fid || (item.cid && isFolderItem(item) ? item.cid : '')
      if (!id || seenIds.has(id)) {
        continue
      }
      seenIds.add(id)
      files.push(item)
      added += 1
    }
    if (page.length < PAGE_SIZE || added === 0) {
      break
    }
    offset += PAGE_SIZE
  }

  return files
}

/** 匹配到的待清理文件（含所属目录，便于分组删除与相对路径展示） */
export interface MatchedCleanFile {
  /** true 表示整个文件夹（fid 保存目录 cid）；缺省为文件 */
  isFolder?: boolean
  /** 文件 id */
  fid: string
  /** 所属目录 id（删除时作为 pid） */
  dirCid: string
  /** 显示名（子目录内文件带相对路径） */
  displayName: string
}

/**
 * 递归收集目录（含任意层级子目录）下匹配规则的文件
 * @param cid 目录 id
 * @param rules 清理规则
 * @param path 当前目录相对路径（根目录为 ''）
 * @param onProgress 进度回调
 * @param includeSubdirs 是否递归子目录
 * @returns 匹配文件列表
 */
async function collectMatchedFiles(
  cid: string,
  rules: CleanRules,
  path: string,
  onProgress?: (message: string) => void,
  includeSubdirs = true,
): Promise<MatchedCleanFile[]> {
  onProgress?.(`正在扫描目录「${path || '当前目录'}」...`)
  const items = await getDirectFiles(cid)
  const matched: MatchedCleanFile[] = []
  const subDirs: StorageFileItem[] = []

  for (const item of items) {
    if (isFolderItem(item)) {
      if (item.cid && matchesFolderRules(item.n, rules)) {
        matched.push({
          fid: item.cid,
          dirCid: cid,
          displayName: path ? `${path}/${item.n}` : item.n,
          isFolder: true,
        })
      }
      else {
        subDirs.push(item)
      }
      continue
    }
    if (matchesCleanRules(item.n, item.s ?? 0, rules)) {
      matched.push({
        fid: item.fid!,
        dirCid: cid,
        displayName: path ? `${path}/${item.n}` : item.n,
      })
    }
  }

  // 递归子目录（任意层级；includeSubdirs=false 时不进入）
  if (includeSubdirs) {
    for (const dir of subDirs) {
      const dirId = dir.cid || dir.fid
      if (!dirId) {
        continue
      }
      const subPath = path ? `${path}/${dir.n}` : dir.n
      const subMatched = await collectMatchedFiles(
        dirId,
        rules,
        subPath,
        onProgress,
        includeSubdirs,
      )
      matched.push(...subMatched)
    }
  }

  return matched
}

/**
 * 清理文件选项（选中项模式）
 */
export interface CleanFilesOptions {
  /** 选中的文件 id 列表（仅处理这些文件） */
  selectedFiles?: string[]
  /** 选中的目录列表（递归其全部子目录内文件） */
  selectedDirs?: { id: string, name: string }[]
  /** 查询阶段确认过的精确文件快照；提供时不再重新扫描 */
  confirmedMatches?: MatchedCleanFile[]
}

/**
 * 清理文件：按规则筛选文件并删除
 * @param cid 当前目录 id
 * @param rules 清理规则
 * @param onProgress 进度回调
 * @param queryOnly 仅查询（不删除），用于预览匹配结果
 * @param includeSubdirs 是否递归清理子目录（默认 true；有选中目录时总是递归）
 * @param opts 选中项模式：提供 selectedFiles/selectedDirs 时仅处理选中内容
 * @returns 匹配数量、删除数量、匹配文件名与精确文件快照
 */
export async function cleanFiles(
  cid: string,
  rules: CleanRules,
  onProgress?: (message: string) => void,
  queryOnly = false,
  includeSubdirs = true,
  opts?: CleanFilesOptions,
): Promise<{
  matched: number
  deleted: number
  matchedNames: string[]
  matchedFiles: MatchedCleanFile[]
}> {
  onProgress?.('正在获取文件列表...')
  const matchedFiles: MatchedCleanFile[] = []

  if (opts?.confirmedMatches) {
    /** 删除阶段严格复用查询快照，避免删除预览后新增的匹配文件 */
    matchedFiles.push(...opts.confirmedMatches.map(item => ({ ...item })))
  }
  else if (opts?.selectedFiles?.length || opts?.selectedDirs?.length) {
    /** 选中项模式：处理选中的文件 + 选中目录树内文件 */
    const selectedFileSet = new Set(opts.selectedFiles ?? [])
    for (const dir of opts.selectedDirs ?? []) {
      if (matchesFolderRules(dir.name, rules)) {
        matchedFiles.push({ fid: dir.id, dirCid: cid, displayName: dir.name, isFolder: true })
        continue
      }
      const subMatched = await collectMatchedFiles(
        dir.id,
        rules,
        dir.name,
        onProgress,
        true,
      )
      matchedFiles.push(...subMatched)
    }
    if (selectedFileSet.size) {
      /** 选中文件按 id 从当前目录获取元数据匹配 */
      const dirFiles = await getDirectFiles(cid)
      for (const item of dirFiles) {
        if (isFolderItem(item) || !item.fid || !selectedFileSet.has(item.fid)) {
          continue
        }
        if (matchesCleanRules(item.n, item.s ?? 0, rules)) {
          matchedFiles.push({
            fid: item.fid,
            dirCid: cid,
            displayName: item.n,
          })
        }
      }
    }
  }
  else {
    /** 常规模式：当前目录（可选递归子目录） */
    const subMatched = await collectMatchedFiles(
      cid,
      rules,
      '',
      onProgress,
      includeSubdirs,
    )
    matchedFiles.push(...subMatched)
  }

  const matchedNames = matchedFiles.map(item => item.displayName)

  if (!matchedFiles.length || queryOnly) {
    return {
      matched: matchedFiles.length,
      deleted: 0,
      matchedNames,
      matchedFiles: matchedFiles.map(item => ({ ...item })),
    }
  }

  /** 按所属目录分组删除（每目录一批） */
  let deleted = 0
  const byDir = new Map<string, string[]>()
  matchedFiles.forEach((item) => {
    const list = byDir.get(item.dirCid) ?? []
    list.push(item.fid)
    byDir.set(item.dirCid, list)
  })
  for (const [dirCid, fids] of byDir) {
    onProgress?.(`正在删除 ${fids.length} 个项目...`)
    const ok = await drive115.deleteFiles(dirCid, fids)
    if (ok) {
      deleted += fids.length
    }
  }
  return {
    matched: matchedFiles.length,
    deleted,
    matchedNames,
    matchedFiles: matchedFiles.map(item => ({ ...item })),
  }
}

/** 解散文件目标 */
export type DissolveTarget = 'self' | 'parent'

/** 可处理的目录引用 */
export interface DissolveDirectoryRef {
  id: string
  name: string
}

/** 被忽略的已选文件 */
export interface DissolveIgnoredFile extends DissolveDirectoryRef {}

/** 执行计划中的文件 */
export interface DissolvePlanFile extends DissolveDirectoryRef {
  sourceCid: string
  sourcePath: string
  targetCid: string
  targetLabel: string
  rootId: string
}

/** 执行计划中的待删除目录（按由内到外排序） */
export interface DissolvePlanDirectory extends DissolveDirectoryRef {
  parentCid: string
  path: string
  rootId: string
  depth: number
}

/** 潜在同名冲突 */
export interface DissolveConflict {
  name: string
  targetCid: string
  targetLabel: string
  existingTarget: boolean
  sourcePaths: string[]
}

/** 自动扫描生成的不可变执行计划 */
export interface DissolvePlan {
  currentCid: string
  target: DissolveTarget
  roots: readonly DissolveDirectoryRef[]
  files: readonly DissolvePlanFile[]
  keptFiles: readonly DissolvePlanFile[]
  directories: readonly DissolvePlanDirectory[]
  keptDirectories: readonly DissolveDirectoryRef[]
  ignoredFiles: readonly DissolveIgnoredFile[]
  conflicts: readonly DissolveConflict[]
  scannedDirectories: number
  createdAt: number
}

/** 扫描进度 */
export interface DissolveScanProgress {
  scannedDirectories: number
  discoveredFiles: number
  currentPath: string
}

/** 执行进度 */
export interface DissolveExecutionProgress {
  completed: number
  total: number
  stage: 'move' | 'delete' | 'blocked'
  path: string
}

/** 解散失败明细 */
export interface DissolveFailure {
  directoryId: string
  directoryName: string
  path: string
  stage: 'move' | 'delete' | 'blocked'
  reason: string
  retryable: boolean
}

/** 解散结果 */
export interface DissolveResult {
  /** 移动文件数 */
  moved: number
  /** 成功删除目录数 */
  deletedDirs: number
  /** 失败目录名列表（兼容原有调用） */
  failedDirs: string[]
  /** 完整失败明细 */
  failures: DissolveFailure[]
  /** 成功移动文件 */
  movedFiles: DissolvePlanFile[]
  /** 成功删除目录 */
  deletedDirectories: DissolvePlanDirectory[]
  /** 按模式保留的目录 */
  keptDirectories: DissolveDirectoryRef[]
  /** 未参与操作的已选文件 */
  ignoredFiles: DissolveIgnoredFile[]
}

/** 解散扫描选项 */
export interface DissolveScanOptions {
  selectedDirs?: readonly DissolveDirectoryRef[]
  ignoredFiles?: readonly DissolveIgnoredFile[]
  target?: DissolveTarget
  signal?: AbortSignal
  onProgress?: (progress: DissolveScanProgress) => void
}

/** 解散执行选项 */
export interface ExecuteDissolveOptions {
  onProgress?: (progress: DissolveExecutionProgress) => void
}

function throwIfDissolveScanAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('扫描已取消', 'AbortError')
  }
}

function normalizeDissolveName(name: string): string {
  return name.normalize('NFC').toLocaleLowerCase()
}

function freezeDissolvePlan(plan: DissolvePlan): DissolvePlan {
  const freezeItems = <T extends object>(items: readonly T[]) => {
    items.forEach((item) => {
      if ('sourcePaths' in item && Array.isArray(item.sourcePaths)) {
        Object.freeze(item.sourcePaths)
      }
      Object.freeze(item)
    })
    Object.freeze(items)
  }
  freezeItems(plan.roots)
  freezeItems(plan.files)
  freezeItems(plan.keptFiles)
  freezeItems(plan.directories)
  freezeItems(plan.keptDirectories)
  freezeItems(plan.ignoredFiles)
  freezeItems(plan.conflicts)
  return Object.freeze(plan)
}

/**
 * 递归扫描并冻结本次解散范围；不会发送移动或删除请求。
 */
export async function scanDissolvePlan(
  currentCid: string,
  options: DissolveScanOptions = {},
): Promise<DissolvePlan> {
  const target = options.target ?? (options.selectedDirs?.length ? 'self' : 'parent')
  const selectedDirs = [...(options.selectedDirs ?? [])]
  const ignoredFiles = [...(options.ignoredFiles ?? [])]
  const files: DissolvePlanFile[] = []
  const keptFiles: DissolvePlanFile[] = []
  const directories: DissolvePlanDirectory[] = []
  const keptDirectories: DissolveDirectoryRef[] = []
  const existingNames = new Map<string, Map<string, string>>()
  let scannedDirectories = 0
  let roots: DissolveDirectoryRef[] = selectedDirs

  throwIfDissolveScanAborted(options.signal)
  if (!roots.length) {
    const currentItems = await getDirectFiles(currentCid)
    throwIfDissolveScanAborted(options.signal)
    roots = currentItems
      .filter(isFolderItem)
      .map(item => ({ id: item.cid || item.fid || '', name: item.n }))
      .filter(item => item.id)
    const names = new Map<string, string>()
    currentItems.forEach(item => names.set(normalizeDissolveName(item.n), item.n))
    existingNames.set(currentCid, names)
  }
  else if (target === 'parent') {
    const currentItems = await getDirectFiles(currentCid)
    throwIfDissolveScanAborted(options.signal)
    const names = new Map<string, string>()
    currentItems.forEach(item => names.set(normalizeDissolveName(item.n), item.n))
    existingNames.set(currentCid, names)
  }

  const scanDirectory = async (
    dir: DissolveDirectoryRef,
    parentCid: string,
    path: string,
    root: DissolveDirectoryRef,
    targetCid: string,
    targetLabel: string,
    deleteSelf: boolean,
    isRoot: boolean,
  ): Promise<void> => {
    throwIfDissolveScanAborted(options.signal)
    const items = await getDirectFiles(dir.id)
    throwIfDissolveScanAborted(options.signal)
    scannedDirectories += 1
    const fileItems = items.filter(item => !isFolderItem(item) && item.fid)

    if (target === 'self' && isRoot) {
      const names = existingNames.get(targetCid) ?? new Map<string, string>()
      items.forEach(item => names.set(normalizeDissolveName(item.n), item.n))
      existingNames.set(targetCid, names)
      fileItems.forEach((item) => {
        keptFiles.push({
          id: item.fid!,
          name: item.n,
          sourceCid: dir.id,
          sourcePath: `${path}/${item.n}`,
          targetCid,
          targetLabel,
          rootId: root.id,
        })
      })
    }
    else {
      fileItems.forEach((item) => {
        files.push({
          id: item.fid!,
          name: item.n,
          sourceCid: dir.id,
          sourcePath: `${path}/${item.n}`,
          targetCid,
          targetLabel,
          rootId: root.id,
        })
      })
    }

    options.onProgress?.({
      scannedDirectories,
      discoveredFiles: files.length,
      currentPath: path,
    })

    const childDirs = items
      .filter(isFolderItem)
      .map(item => ({ id: item.cid || item.fid || '', name: item.n }))
      .filter(item => item.id)
    for (const child of childDirs) {
      await scanDirectory(
        child,
        dir.id,
        `${path}/${child.name}`,
        root,
        targetCid,
        targetLabel,
        true,
        false,
      )
    }

    if (deleteSelf) {
      directories.push({
        ...dir,
        parentCid,
        path,
        rootId: root.id,
        depth: path.split('/').length,
      })
    }
  }

  for (const root of roots) {
    const keepRoot = target === 'self' && selectedDirs.length > 0
    if (keepRoot) {
      keptDirectories.push(root)
    }
    await scanDirectory(
      root,
      currentCid,
      root.name,
      root,
      keepRoot ? root.id : currentCid,
      keepRoot ? root.name : '当前目录',
      !keepRoot,
      true,
    )
  }

  const plannedByTarget = new Map<string, Map<string, DissolvePlanFile[]>>()
  files.forEach((file) => {
    const targetFiles = plannedByTarget.get(file.targetCid) ?? new Map()
    const key = normalizeDissolveName(file.name)
    const sameNames = targetFiles.get(key) ?? []
    sameNames.push(file)
    targetFiles.set(key, sameNames)
    plannedByTarget.set(file.targetCid, targetFiles)
  })

  const conflicts: DissolveConflict[] = []
  plannedByTarget.forEach((targetFiles, targetCid) => {
    targetFiles.forEach((sameNames, key) => {
      const existingTarget = existingNames.get(targetCid)?.has(key) ?? false
      if (!existingTarget && sameNames.length < 2) {
        return
      }
      conflicts.push({
        name: sameNames[0]!.name,
        targetCid,
        targetLabel: sameNames[0]!.targetLabel,
        existingTarget,
        sourcePaths: sameNames.map(file => file.sourcePath),
      })
    })
  })

  return freezeDissolvePlan({
    currentCid,
    target,
    roots: [...roots],
    files,
    keptFiles,
    directories,
    keptDirectories,
    ignoredFiles,
    conflicts,
    scannedDirectories,
    createdAt: Date.now(),
  })
}

/**
 * 删除并失败重试一次（覆盖 API 瞬时失败/后端移动延迟）。
 */
async function deleteWithRetry(pid: string, fids: string[]): Promise<boolean> {
  const first = await drive115.deleteFiles(pid, fids)
  if (first) {
    return true
  }
  await new Promise(resolve => setTimeout(resolve, 500))
  return drive115.deleteFiles(pid, fids)
}

/** 严格执行已经确认的快照计划。 */
export async function executeDissolvePlan(
  plan: DissolvePlan,
  options: ExecuteDissolveOptions = {},
): Promise<DissolveResult> {
  const movedFiles: DissolvePlanFile[] = []
  const deletedDirectories: DissolvePlanDirectory[] = []
  const failures: DissolveFailure[] = []
  const blockedIds = new Set<string>()
  const primaryFailureIds = new Set<string>()
  const directoryById = new Map(plan.directories.map(dir => [dir.id, dir]))
  const filesBySource = new Map<string, DissolvePlanFile[]>()
  plan.files.forEach((file) => {
    const group = filesBySource.get(file.sourceCid) ?? []
    group.push(file)
    filesBySource.set(file.sourceCid, group)
  })
  const moveGroups = [...filesBySource.entries()].sort((a, b) => {
    return b[1][0]!.sourcePath.split('/').length - a[1][0]!.sourcePath.split('/').length
  })
  const moveBatchSize = 1150
  const moveBatchCount = moveGroups.reduce((count, [, files]) => {
    return count + Math.ceil(files.length / moveBatchSize)
  }, 0)
  const total = moveBatchCount + plan.directories.length
  let completed = 0
  options.onProgress?.({
    completed,
    total,
    stage: 'move',
    path: '正在准备执行计划…',
  })

  const blockDirectoryAndAncestors = (directoryId: string) => {
    let current = directoryById.get(directoryId)
    while (current) {
      blockedIds.add(current.id)
      current = directoryById.get(current.parentCid)
    }
  }
  const reportProgress = (
    stage: DissolveExecutionProgress['stage'],
    path: string,
  ) => {
    completed += 1
    options.onProgress?.({ completed, total, stage, path })
  }

  for (const [sourceCid, group] of moveGroups) {
    const directory = directoryById.get(sourceCid)
    const path = directory?.path ?? group[0]!.sourcePath.split('/').slice(0, -1).join('/')
    let failedFileCount = 0
    for (let offset = 0; offset < group.length; offset += moveBatchSize) {
      const batch = group.slice(offset, offset + moveBatchSize)
      const ok = await drive115.moveFiles(
        batch[0]!.targetCid,
        batch.map(file => file.id),
      )
      if (ok) {
        movedFiles.push(...batch)
      }
      else {
        failedFileCount += batch.length
      }
      reportProgress('move', path)
    }
    if (failedFileCount > 0) {
      primaryFailureIds.add(sourceCid)
      blockDirectoryAndAncestors(sourceCid)
      const movedFileCount = group.length - failedFileCount
      failures.push({
        directoryId: sourceCid,
        directoryName: directory?.name ?? path.split('/').slice(-1)[0] ?? path,
        path,
        stage: 'move',
        reason: `${failedFileCount} 个文件移动到“${group[0]!.targetLabel}”失败${movedFileCount > 0 ? `，另有 ${movedFileCount} 个已移动` : ''}，已保留原目录`,
        retryable: true,
      })
    }
  }

  for (const directory of plan.directories) {
    if (blockedIds.has(directory.id)) {
      if (!primaryFailureIds.has(directory.id)) {
        failures.push({
          directoryId: directory.id,
          directoryName: directory.name,
          path: directory.path,
          stage: 'blocked',
          reason: '下层项目处理失败，为避免数据丢失而保留此目录',
          retryable: true,
        })
      }
      reportProgress('blocked', directory.path)
      continue
    }

    const ok = await deleteWithRetry(directory.parentCid, [directory.id])
    if (ok) {
      deletedDirectories.push(directory)
    }
    else {
      primaryFailureIds.add(directory.id)
      blockDirectoryAndAncestors(directory.parentCid)
      failures.push({
        directoryId: directory.id,
        directoryName: directory.name,
        path: directory.path,
        stage: 'delete',
        reason: '目录删除失败（已自动重试一次），目录及其中未处理项目保持不变',
        retryable: true,
      })
    }
    reportProgress('delete', directory.path)
  }

  return {
    moved: movedFiles.length,
    deletedDirs: deletedDirectories.length,
    failedDirs: [...new Set(failures.map(failure => failure.directoryName))],
    failures,
    movedFiles,
    deletedDirectories,
    keptDirectories: [...plan.keptDirectories],
    ignoredFiles: [...plan.ignoredFiles],
  }
}

/**
 * 解散子目录选项（保留旧入口兼容）。
 */
export interface DissolveOptions {
  selectedDirs?: DissolveDirectoryRef[]
  target?: DissolveTarget
}

/** 扫描并执行解散；新对话框直接调用 scanDissolvePlan + executeDissolvePlan。 */
export async function dissolveSubfolders(
  cid: string,
  onProgress?: (message: string) => void,
  opts?: DissolveOptions,
): Promise<DissolveResult> {
  const plan = await scanDissolvePlan(cid, {
    selectedDirs: opts?.selectedDirs,
    target: opts?.target,
    onProgress: progress => onProgress?.(
      `正在扫描「${progress.currentPath}」：已发现 ${progress.discoveredFiles} 个待移动文件`,
    ),
  })
  return executeDissolvePlan(plan, {
    onProgress: (progress) => {
      const action = progress.stage === 'move'
        ? '移动文件'
        : progress.stage === 'delete'
          ? '删除目录'
          : '保留目录'
      onProgress?.(`[${progress.completed}/${progress.total}] ${action}「${progress.path}」...`)
    },
  })
}
