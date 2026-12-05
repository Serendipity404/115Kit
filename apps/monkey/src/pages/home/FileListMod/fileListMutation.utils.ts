/** 旧版文件列表单次 DOM 变更摘要 */
export interface LegacyFileListMutationSummary {
  /** 变更目标本身是文件列表容器 */
  targetIsListContainer: boolean
  /** 新增或移除的节点中包含文件项/列表容器 */
  containsFileItems: boolean
  /** 新增节点数量 */
  addedNodeCount: number
  /** 移除节点数量 */
  removedNodeCount: number
}

/**
 * 判断一批 DOM 变更是否需要重新同步旧版文件项
 * @description 忽略封面、菜单等在单个 li 内部产生的无关变更。
 */
export function shouldRefreshLegacyFileList(
  mutations: readonly LegacyFileListMutationSummary[],
): boolean {
  return mutations.some(mutation => (
    mutation.addedNodeCount + mutation.removedNodeCount > 0
    && (mutation.targetIsListContainer || mutation.containsFileItems)
  ))
}
