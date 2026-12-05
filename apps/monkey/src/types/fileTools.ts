/**
 * 清理文件规则类型（对话框、userSettings、fileTools 共用）
 */

/**
 * 清理规则项（后缀或关键词，可带单独大小上限）
 */
export interface CleanRuleItem {
  /** 后缀或关键词文本 */
  value: string
  /** 该规则项单独的大小上限（MB）；不填则不限 */
  maxSizeMB?: number
}

/**
 * 清理文件规则
 */
export interface CleanRules {
  /** 文件夹名称关键词；命中后整夹移入回收站 */
  folderKeywords?: string[]
  /** 文件后缀列表（列表内任一匹配，可带各自大小上限） */
  suffixes?: CleanRuleItem[]
  /** 文件名关键词列表（列表内任一包含，可带各自大小上限） */
  keywords?: CleanRuleItem[]
}
