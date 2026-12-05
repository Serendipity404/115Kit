import type {
  CloudDownloadDirectory,
  CloudDownloadQuotaInfo,
  CloudDownloadRecentDirectoryItem,
} from './cloudDownload'
import {
  getCloudDownloadDefaultDirectoryId,
  getCloudDownloadQuota,
  getCloudDownloadRecentDirectories,
  resolveCloudDownloadDirectory,
} from './cloudDownload'

export const CLOUD_DOWNLOAD_CACHE_TTL = {
  directory: 5 * 60_000,
  defaultDirectory: 5 * 60_000,
  recentDirectories: 60_000,
  quota: 30_000,
} as const

interface CacheEntry<T> {
  value?: T
  expiresAt: number
  pending?: Promise<T>
}

const directoryCache = new Map<string, CacheEntry<CloudDownloadDirectory | null>>()
let defaultDirectoryCache: CacheEntry<string> = { expiresAt: 0 }
const recentDirectoriesCache = new Map<number, CacheEntry<CloudDownloadRecentDirectoryItem[]>>()
let quotaCache: CacheEntry<CloudDownloadQuotaInfo> = { expiresAt: 0 }

function startLoad<T>(
  entry: CacheEntry<T>,
  ttl: number,
  loader: () => Promise<T>,
): Promise<T> {
  if (entry.pending) {
    return entry.pending
  }
  const pending = loader()
    .then((value) => {
      entry.value = value
      entry.expiresAt = Date.now() + ttl
      return value
    })
    .finally(() => {
      entry.pending = undefined
    })
  entry.pending = pending
  return pending
}

function loadCached<T>(
  entry: CacheEntry<T>,
  ttl: number,
  loader: () => Promise<T>,
  force = false,
): Promise<T> {
  const hasValue = entry.value !== undefined
  if (!force && hasValue && Date.now() < entry.expiresAt) {
    return Promise.resolve(entry.value as T)
  }
  if (!force && hasValue) {
    void startLoad(entry, ttl, loader).catch(() => undefined)
    return Promise.resolve(entry.value as T)
  }
  return startLoad(entry, ttl, loader)
}

export function getCachedCloudDownloadDirectory(
  cid: string,
  force = false,
): Promise<CloudDownloadDirectory | null> {
  let entry = directoryCache.get(cid)
  if (!entry) {
    entry = { expiresAt: 0 }
    directoryCache.set(cid, entry)
  }
  return loadCached(
    entry,
    CLOUD_DOWNLOAD_CACHE_TTL.directory,
    () => resolveCloudDownloadDirectory(cid),
    force,
  )
}

export function getCachedCloudDownloadDefaultDirectoryId(
  force = false,
): Promise<string> {
  return loadCached(
    defaultDirectoryCache,
    CLOUD_DOWNLOAD_CACHE_TTL.defaultDirectory,
    () => getCloudDownloadDefaultDirectoryId(),
    force,
  )
}

export function getCachedCloudDownloadRecentDirectories(
  limit = 5,
  force = false,
): Promise<CloudDownloadRecentDirectoryItem[]> {
  let entry = recentDirectoriesCache.get(limit)
  if (!entry) {
    entry = { expiresAt: 0 }
    recentDirectoriesCache.set(limit, entry)
  }
  return loadCached(
    entry,
    CLOUD_DOWNLOAD_CACHE_TTL.recentDirectories,
    () => getCloudDownloadRecentDirectories(limit),
    force,
  )
}

export function getCachedCloudDownloadQuota(
  force = false,
): Promise<CloudDownloadQuotaInfo> {
  return loadCached(
    quotaCache,
    CLOUD_DOWNLOAD_CACHE_TTL.quota,
    () => getCloudDownloadQuota(),
    force,
  )
}

export function invalidateCloudDownloadQuotaCache(): void {
  quotaCache = { expiresAt: 0 }
}

export function invalidateCloudDownloadRecentDirectoriesCache(): void {
  recentDirectoriesCache.clear()
}

/** 仅供测试与页面账号切换后清空会话内读取缓存。 */
export function resetCloudDownloadReadCache(): void {
  directoryCache.clear()
  defaultDirectoryCache = { expiresAt: 0 }
  recentDirectoriesCache.clear()
  quotaCache = { expiresAt: 0 }
}
