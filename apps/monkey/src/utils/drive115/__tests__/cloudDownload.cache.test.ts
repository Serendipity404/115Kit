import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getCloudDownloadDefaultDirectoryId,
  getCloudDownloadQuota,
  getCloudDownloadRecentDirectories,
  resolveCloudDownloadDirectory,
} from '../cloudDownload'
import {
  CLOUD_DOWNLOAD_CACHE_TTL,
  getCachedCloudDownloadDefaultDirectoryId,
  getCachedCloudDownloadDirectory,
  getCachedCloudDownloadQuota,
  getCachedCloudDownloadRecentDirectories,
  invalidateCloudDownloadQuotaCache,
  resetCloudDownloadReadCache,
} from '../cloudDownload.cache'

vi.mock('../cloudDownload', () => ({
  getCloudDownloadDefaultDirectoryId: vi.fn(),
  getCloudDownloadQuota: vi.fn(),
  getCloudDownloadRecentDirectories: vi.fn(),
  resolveCloudDownloadDirectory: vi.fn(),
}))

const mockedDefaultDirectory = vi.mocked(getCloudDownloadDefaultDirectoryId)
const mockedQuota = vi.mocked(getCloudDownloadQuota)
const mockedRecentDirectories = vi.mocked(getCloudDownloadRecentDirectories)
const mockedResolveDirectory = vi.mocked(resolveCloudDownloadDirectory)

beforeEach(() => {
  resetCloudDownloadReadCache()
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

describe('云下载读取缓存', () => {
  it('复用同目录的进行中请求和 TTL 内结果', async () => {
    let resolveRequest: ((value: { cid: string, name: string, fullPath: string }) => void) | undefined
    mockedResolveDirectory.mockImplementation(() => new Promise((resolve) => {
      resolveRequest = resolve
    }))

    const first = getCachedCloudDownloadDirectory('9')
    const second = getCachedCloudDownloadDirectory('9')
    expect(mockedResolveDirectory).toHaveBeenCalledTimes(1)

    resolveRequest?.({ cid: '9', name: '目录 9', fullPath: '根目录 / 目录 9' })
    await expect(first).resolves.toMatchObject({ cid: '9' })
    await expect(second).resolves.toMatchObject({ cid: '9' })
    await expect(getCachedCloudDownloadDirectory('9')).resolves.toMatchObject({ cid: '9' })
    expect(mockedResolveDirectory).toHaveBeenCalledTimes(1)
  })

  it('按最近目录 limit 分开缓存，并缓存默认目录', async () => {
    mockedRecentDirectories.mockResolvedValue([])
    mockedDefaultDirectory.mockResolvedValue('88')

    await Promise.all([
      getCachedCloudDownloadRecentDirectories(3),
      getCachedCloudDownloadRecentDirectories(5),
      getCachedCloudDownloadRecentDirectories(5),
      getCachedCloudDownloadDefaultDirectoryId(),
      getCachedCloudDownloadDefaultDirectoryId(),
    ])

    expect(mockedRecentDirectories).toHaveBeenCalledTimes(2)
    expect(mockedRecentDirectories).toHaveBeenCalledWith(3)
    expect(mockedRecentDirectories).toHaveBeenCalledWith(5)
    expect(mockedDefaultDirectory).toHaveBeenCalledTimes(1)
  })

  it('过期时立即返回旧配额并在后台刷新', async () => {
    let now = 1_000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    mockedQuota
      .mockResolvedValueOnce({ used: 1, count: 10 })
      .mockResolvedValueOnce({ used: 2, count: 10 })

    await expect(getCachedCloudDownloadQuota()).resolves.toEqual({ used: 1, count: 10 })
    now += CLOUD_DOWNLOAD_CACHE_TTL.quota + 1
    await expect(getCachedCloudDownloadQuota()).resolves.toEqual({ used: 1, count: 10 })
    expect(mockedQuota).toHaveBeenCalledTimes(2)
    await vi.waitFor(async () => {
      await expect(getCachedCloudDownloadQuota()).resolves.toEqual({ used: 2, count: 10 })
    })
  })

  it('配额失效后强制读取最新值', async () => {
    mockedQuota
      .mockResolvedValueOnce({ used: 1, count: 10 })
      .mockResolvedValueOnce({ used: 3, count: 10 })

    await getCachedCloudDownloadQuota()
    invalidateCloudDownloadQuotaCache()

    await expect(getCachedCloudDownloadQuota(true)).resolves.toEqual({ used: 3, count: 10 })
    expect(mockedQuota).toHaveBeenCalledTimes(2)
  })
})
