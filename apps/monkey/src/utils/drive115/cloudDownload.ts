import type {
  StorageFileItem,
  StoragePathItem,
} from '@/types/storage'
import { unsafeWindow } from '$'
import { fetchRequest } from '@/utils/request/fetchRequest'
import {
  buildBtTaskForm,
  buildCloudDownloadTaskForm,
  normalizeCloudDownloadLink,
} from './cloudDownload.utils'
import { get115UserId } from './userId'

const CLOUD_DOWNLOAD_BASE_URL = 'https://clouddownload.115.com/web/'
const SIGN_CACHE_TTL = 30_000
const REQUEST_TIMEOUT = 10_000

/** 云下载目录 */
export interface CloudDownloadDirectory {
  cid: string
  name: string
  fullPath: string
}

/** 最近使用的云下载目录 */
export interface CloudDownloadRecentDirectoryItem {
  file_id: string
  file_name: string
  update_time: string
  is_selected?: string
}

/** 云下载任务结果 */
export interface CloudDownloadTaskResult {
  state: boolean
  url?: string
  name?: string
  info_hash?: string
  errcode?: number
  error_msg?: string
  errtype?: string
}

/** 批量添加任务响应 */
export interface AddCloudDownloadTasksResponse {
  state: boolean
  errno?: number
  errcode?: number
  error_msg?: string
  result?: CloudDownloadTaskResult[]
}

/** 配额包 */
export interface CloudDownloadQuotaPackage {
  name: string
  count: number
  used: number
  surplus: number
}

/** 云下载配额 */
export interface CloudDownloadQuotaInfo {
  count?: number
  used?: number
  package?: Record<string, CloudDownloadQuotaPackage>
}

/** BT 文件项 */
export interface TorrentFileItem {
  path: string
  size: number
  /** 1 默认选中，-1 不可选 */
  wanted: number
}

/** BT 解析响应 */
export interface TorrentParseResponse {
  state: boolean
  errcode?: number
  error_msg?: string
  errtype?: string
  info_hash: string
  torrent_name: string
  file_size: number
  torrent_filelist_web: TorrentFileItem[]
}

/** BT 添加响应 */
export interface AddBtTaskResponse {
  state: boolean
  name?: string
  errcode?: number
  error_msg?: string
  errtype?: string
}

/** 目录列表结果 */
export interface CloudDirectoryListResult {
  directory: CloudDownloadDirectory
  path: CloudDownloadDirectory[]
  folders: CloudDownloadDirectory[]
}

/** 签名响应 */
interface CloudDownloadSignResponse {
  state: boolean
  sign?: string
  time?: string | number
  error_msg?: string
}

/** 最近目录响应 */
interface CloudDownloadRecentDirectoriesResponse {
  state: boolean
  error?: string | null
  data?: CloudDownloadRecentDirectoryItem[]
}

/** 默认目录响应 */
interface CloudDownloadDefaultDirectoryResponse {
  cid?: string | number
}

/** 新建文件夹结果 */
export interface CreatedCloudDownloadDirectory {
  cid: string
  name: string
}

/** 新建文件夹响应 */
interface CreateCloudDownloadDirectoryResponse {
  state: boolean
  cid?: string | number
  file_name?: string
  error?: string
  error_msg?: string
}

/** 文件夹分页响应 */
interface CloudDownloadDirectoryPageResponse {
  state: boolean
  data?: StorageFileItem[]
  path?: StoragePathItem[]
  count?: number
  error?: string
  error_msg?: string
}

/** 短时签名缓存 */
let signCache: {
  sign: string
  time: string
  uid: string
  expiresAt: number
} | null = null

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  if (!response.ok) {
    throw new Error(`${fallback}（HTTP ${response.status}）`)
  }
  try {
    return await response.json() as T
  }
  catch {
    throw new Error(`${fallback}：响应格式错误`)
  }
}

async function requestJson<T>(
  request: (signal: AbortSignal) => Promise<Response>,
  fallback: string,
  externalSignal?: AbortSignal,
): Promise<T> {
  const controller = new AbortController()
  let timedOut = false
  const abort = () => controller.abort()
  if (externalSignal?.aborted) {
    controller.abort()
  }
  else {
    externalSignal?.addEventListener('abort', abort, { once: true })
  }
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, REQUEST_TIMEOUT)

  try {
    return await readJson<T>(await request(controller.signal), fallback)
  }
  catch (error) {
    if (timedOut) {
      throw new Error(`${fallback}：请求超时`)
    }
    if (externalSignal?.aborted) {
      throw new Error(`${fallback}：请求已取消`)
    }
    throw error
  }
  finally {
    clearTimeout(timer)
    externalSignal?.removeEventListener('abort', abort)
  }
}

async function postCloudForm<T>(
  action: string,
  body: URLSearchParams,
  signal?: AbortSignal,
): Promise<T> {
  return requestJson<T>(
    requestSignal => fetchRequest.post(
      `${CLOUD_DOWNLOAD_BASE_URL}?ac=${encodeURIComponent(action)}`,
      { body, signal: requestSignal },
    ),
    '云下载请求失败',
    signal,
  )
}

/**
 * 获取云下载签名参数
 */
export async function getCloudDownloadSign(signal?: AbortSignal): Promise<{
  sign: string
  time: string
  uid: string
}> {
  if (signCache && Date.now() < signCache.expiresAt) {
    return {
      sign: signCache.sign,
      time: signCache.time,
      uid: signCache.uid,
    }
  }

  const result = await requestJson<CloudDownloadSignResponse>(
    requestSignal => fetchRequest.get(
      'https://115.com/?ct=clouddownload&ac=space',
      { signal: requestSignal },
    ),
    '获取云下载签名失败',
    signal,
  )
  if (!result.state || !result.sign || result.time == null) {
    throw new Error(result.error_msg || '获取云下载签名失败')
  }

  const value = {
    sign: result.sign,
    time: String(result.time),
    uid: get115UserId(unsafeWindow ?? window),
    expiresAt: Date.now() + SIGN_CACHE_TTL,
  }
  signCache = value
  return { sign: value.sign, time: value.time, uid: value.uid }
}

/**
 * 批量创建 URL/磁力云下载任务
 */
export async function addCloudDownloadTasks(
  urls: string[],
  destinationCid: string,
  signal?: AbortSignal,
): Promise<AddCloudDownloadTasksResponse> {
  const normalized = urls.map(normalizeCloudDownloadLink)
  const sign = await getCloudDownloadSign(signal)
  return postCloudForm<AddCloudDownloadTasksResponse>(
    'add_task_urls',
    buildCloudDownloadTaskForm(normalized, sign, destinationCid),
    signal,
  )
}

/**
 * 获取云下载配额
 */
export async function getCloudDownloadQuota(
  signal?: AbortSignal,
): Promise<CloudDownloadQuotaInfo> {
  const uid = get115UserId(unsafeWindow ?? window)
  return requestJson<CloudDownloadQuotaInfo>(
    requestSignal => fetchRequest.post(
      `${CLOUD_DOWNLOAD_BASE_URL}?ac=get_quota_package_info&uid=${encodeURIComponent(uid)}`,
      { signal: requestSignal },
    ),
    '获取云下载配额失败',
    signal,
  )
}

/**
 * 获取 115 云下载默认目录 id
 */
export async function getCloudDownloadDefaultDirectoryId(
  signal?: AbortSignal,
): Promise<string> {
  const result = await requestJson<CloudDownloadDefaultDirectoryResponse>(
    requestSignal => fetchRequest.get(
      'https://115.com/?ct=lixian&ac=get_id',
      { signal: requestSignal },
    ),
    '获取云下载默认目录失败',
    signal,
  )
  return result.cid == null ? '0' : String(result.cid)
}

/**
 * 获取最近使用目录
 */
export async function getCloudDownloadRecentDirectories(
  limit = 5,
  signal?: AbortSignal,
): Promise<CloudDownloadRecentDirectoryItem[]> {
  const result = await requestJson<CloudDownloadRecentDirectoriesResponse>(
    requestSignal => fetchRequest.get(
      `https://webapi.115.com/offine/downpath?limit=${limit}&format=json`,
      { signal: requestSignal },
    ),
    '获取最近目录失败',
    signal,
  )
  if (!result.state) {
    throw new Error(result.error || '获取最近目录失败')
  }
  return result.data ?? []
}

/**
 * 记录最近使用目录
 */
export async function rememberCloudDownloadDirectory(
  cid: string,
  signal?: AbortSignal,
): Promise<void> {
  const body = new URLSearchParams({ file_id: cid, format: 'json' })
  const result = await requestJson<{ state: boolean, error?: string }>(
    requestSignal => fetchRequest.post(
      'https://webapi.115.com/offine/downpath',
      { body, signal: requestSignal },
    ),
    '保存最近目录失败',
    signal,
  )
  if (!result.state) {
    throw new Error(result.error || '保存最近目录失败')
  }
}

/**
 * 在指定目录下创建文件夹
 */
export async function createCloudDownloadDirectory(
  parentCid: string,
  name: string,
  signal?: AbortSignal,
): Promise<CreatedCloudDownloadDirectory> {
  const body = new URLSearchParams({ pid: parentCid, cname: name })
  const result = await requestJson<CreateCloudDownloadDirectoryResponse>(
    requestSignal => fetchRequest.post(
      'https://webapi.115.com/files/add',
      { body, signal: requestSignal },
    ),
    '新建文件夹失败',
    signal,
  )
  if (!result.state) {
    throw new Error(result.error_msg || result.error || '新建文件夹失败')
  }
  if (result.cid == null || String(result.cid).trim() === '') {
    throw new Error('新建文件夹失败：响应缺少目录 ID')
  }
  return {
    cid: String(result.cid),
    name: result.file_name?.trim() || name,
  }
}

function toDirectory(item: StoragePathItem): CloudDownloadDirectory {
  return {
    cid: String(item.cid),
    name: item.name || '根目录',
    fullPath: '',
  }
}

async function fetchDirectoryPage(
  cid: string,
  offset: number,
  limit: number,
  signal?: AbortSignal,
): Promise<CloudDownloadDirectoryPageResponse> {
  const url = new URL('https://webapi.115.com/files')
  const params = {
    aid: '1',
    cid,
    offset: String(offset),
    limit: String(limit),
    show_dir: '1',
    nf: '',
    qid: '0',
    type: '0',
    source: '',
    format: 'json',
    star: '',
    is_q: '',
    is_share: '',
    r_all: '1',
    o: 'file_name',
    asc: '1',
    cur: '1',
    natsort: '1',
  }
  Object.entries(params).forEach(([key, value]) => {
    url.searchParams.set(key, value)
  })
  const result = await requestJson<CloudDownloadDirectoryPageResponse>(
    requestSignal => fetchRequest.get(url.href, { signal: requestSignal }),
    '加载目录失败',
    signal,
  )
  if (!result.state) {
    throw new Error(result.error_msg || result.error || '加载目录失败')
  }
  return result
}

function buildDirectoryPath(
  items: StoragePathItem[],
  cid: string,
): {
  path: CloudDownloadDirectory[]
  current: CloudDownloadDirectory
} {
  const rawPath = items.map(toDirectory)
  const path = rawPath.length
    ? rawPath.map((item, index) => ({
        ...item,
        fullPath: rawPath.slice(0, index + 1).map(part => part.name).join(' / '),
      }))
    : [{ cid: '0', name: '根目录', fullPath: '根目录' }]
  const current = path[path.length - 1] ?? {
    cid,
    name: cid === '0' ? '根目录' : '当前目录',
    fullPath: cid === '0' ? '根目录' : '当前目录',
  }
  return { path, current }
}

/**
 * 获取指定目录的路径与全部直接子目录
 */
export async function listCloudDownloadDirectories(
  cid: string,
  signal?: AbortSignal,
): Promise<CloudDirectoryListResult> {
  const pageSize = 1150
  let offset = 0
  let rawPathItems: StoragePathItem[] = []
  const items: StorageFileItem[] = []

  for (let page = 0; page < 100; page += 1) {
    const result = await fetchDirectoryPage(cid, offset, pageSize, signal)
    const pageItems = Array.isArray(result.data) ? result.data : []
    if (!rawPathItems.length) {
      rawPathItems = result.path ?? []
    }
    items.push(...pageItems)
    offset += pageItems.length
    const total = result.count ?? offset
    if (!pageItems.length || offset >= total || pageItems.length < pageSize) {
      break
    }
  }

  const { path, current } = buildDirectoryPath(rawPathItems, cid)
  const folders = items
    .filter(item => !item.fid && item.cid)
    .map(item => ({
      cid: String(item.cid),
      name: item.n,
      fullPath: `${current.fullPath} / ${item.n}`,
    }))

  return {
    directory: current,
    path,
    folders,
  }
}

/**
 * 校验目录仍然存在并补全路径（仅拉取一项，避免扫描目录内容）
 */
export async function resolveCloudDownloadDirectory(
  cid: string,
  signal?: AbortSignal,
): Promise<CloudDownloadDirectory | null> {
  try {
    const result = await fetchDirectoryPage(cid, 0, 1, signal)
    return buildDirectoryPath(result.path ?? [], cid).current
  }
  catch {
    return null
  }
}

/**
 * 获取 BT 临时上传目录
 */
export async function getBtUploadDirectoryId(
  signal?: AbortSignal,
): Promise<string> {
  const result = await requestJson<CloudDownloadDefaultDirectoryResponse>(
    requestSignal => fetchRequest.get(
      'https://115.com/?ct=lixian&ac=get_id&torrent=1',
      { signal: requestSignal },
    ),
    '获取 BT 上传目录失败',
    signal,
  )
  if (result.cid == null) {
    throw new Error('获取 BT 上传目录失败')
  }
  return String(result.cid)
}

/**
 * 解析 BT 种子
 */
export async function parseTorrent(
  sha1: string,
  signal?: AbortSignal,
): Promise<TorrentParseResponse> {
  return postCloudForm<TorrentParseResponse>(
    'torrent',
    new URLSearchParams({ sha1 }),
    signal,
  )
}

/**
 * 创建 BT 云下载任务
 */
export async function addBtCloudDownloadTask(
  options: {
    infoHash: string
    wanted: number[]
    destinationCid: string
    savePath: string
    sha1?: string
  },
  signal?: AbortSignal,
): Promise<AddBtTaskResponse> {
  return postCloudForm<AddBtTaskResponse>(
    'add_task_bt',
    buildBtTaskForm(options),
    signal,
  )
}
