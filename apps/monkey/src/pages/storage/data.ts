import type {
  StorageFileItem,
  StorageFileListData,
  StoragePathItem,
} from '@/types/storage'
import { drive115 } from '@/utils/drive115'
import { appLogger } from '@/utils/logger'

/** 日志 */
const logger = appLogger.sub('StorageData')

/**
 * 新版文件列表接口响应
 * @description webapi.115.com/files 响应中除 data/path 外还包含 count 等字段
 */
interface StorageFilesResponse {
  state: boolean
  data?: StorageFileItem[]
  path?: StoragePathItem[]
  count?: number
  folder_count?: number
  file_count?: number
}

/**
 * 获取新版页面文件列表
 * @param cid 目录 id
 * @returns 文件列表数据，失败返回 null
 */
export async function fetchStorageFileList(
  cid: string,
): Promise<StorageFileListData | null> {
  try {
    const res = await drive115.getFiles({
      aid: 1,
      cid,
      offset: 0,
      limit: 1150,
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
      o: 'user_ptime',
      asc: 0,
      cur: 1,
      natsort: 1,
    }) as unknown as StorageFilesResponse

    if (!res.state || !Array.isArray(res.data)) {
      return null
    }

    const items = res.data.filter(item => item && item.fid)
    return {
      items,
      path: res.path ?? [],
      count: res.count ?? items.length,
      folderCount: res.folder_count ?? 0,
      fileCount: res.file_count ?? 0,
    }
  }
  catch (error) {
    logger.error('获取文件列表失败', error)
    return null
  }
}

/**
 * 构建 fid → 文件项映射
 */
export function buildFileMap(items: StorageFileItem[]): Map<string, StorageFileItem> {
  const map = new Map<string, StorageFileItem>()
  items.forEach((item) => {
    if (item.fid) {
      map.set(item.fid, item)
    }
  })
  return map
}

/**
 * 是否视频文件
 */
export function isStorageVideo(file: StorageFileItem | null): boolean {
  return file?.iv === 1
}
