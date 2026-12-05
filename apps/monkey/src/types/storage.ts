/**
 * 新版 115 页面（Next.js 应用）文件项元数据
 * @description 新版页面 DOM 不包含 pick_code 等元数据，
 * 需通过 webapi.115.com/files 接口按 fid 关联获取
 */
export interface StorageFileItem {
  /**
   * 文件 id（对应 DOM 中 .file-list-item[data-file-id]）
   * @description 仅文件项（视频/图片/文档等）有 fid；文件夹项没有 fid（自己的 id 在 cid 字段）
   */
  fid?: string
  /** 文件名 */
  n: string
  /** 文件大小（字节） */
  s: number
  /** 提取码 pick_code */
  pc: string
  /** 是否视频：1 是（非视频文件无此字段） */
  iv?: number
  /** 创建/修改时间 */
  t: string
  /** sha1 */
  sha: string
  /** 播放时长（秒） */
  play_long: number
  /** 视频清晰度标识 */
  vdi: number
  /** 所属目录 id（文件夹项为自己的 id） */
  cid: string
  /** 是否星标 */
  m: number
  /** 是否置顶 */
  is_top: number
}

/**
 * 新版页面路径项（面包屑）
 */
export interface StoragePathItem {
  /** 目录 id */
  cid: string
  /** 目录名 */
  name: string
  /** 父目录 id */
  pid: string
}

/**
 * 新版文件列表数据
 */
export interface StorageFileListData {
  /** 文件/文件夹项 */
  items: StorageFileItem[]
  /** 路径（面包屑） */
  path: StoragePathItem[]
  /** 总数 */
  count: number
  /** 文件夹数量 */
  folderCount: number
  /** 文件数量 */
  fileCount: number
}

/**
 * 新版文件列表项上下文
 */
export interface StorageItemInfo {
  /** 项 DOM 节点 */
  itemNode: HTMLElement
  /** 文件元数据 */
  file: StorageFileItem | null
  /** 是否文件夹 */
  isFolder: boolean
  /** 是否视频 */
  isVideo: boolean
}

/**
 * 新版文件列表项功能
 */
export interface StorageItemFeature {
  /** 应用功能 */
  apply: (info: StorageItemInfo) => void
  /** 销毁功能 */
  destroy: (info: StorageItemInfo) => void
}
