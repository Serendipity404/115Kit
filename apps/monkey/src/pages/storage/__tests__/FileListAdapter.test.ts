import type { StorageFileItem, StorageFileListData } from '@/types/storage'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FileListAdapter } from '../FileListAdapter'
import { StorageScrollHistory } from '../scrollHistory'

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  wait: vi.fn(),
  applyCover: vi.fn(),
  destroyCover: vi.fn(),
  retry: vi.fn(() => 0),
}))

vi.mock('../data', () => ({
  fetchStorageFileList: mocks.fetch,
  buildFileMap: (items: StorageFileItem[]) => new Map(items.map(file => [file.fid, file])),
  isStorageVideo: (file: StorageFileItem | null) => file?.iv === 1,
}))
vi.mock('../dom', () => ({ waitForSelector: mocks.wait }))
vi.mock('../scrollHistory', () => ({
  StorageScrollHistory: class {
    setContainer() {}
    destroy() {}
  },
}))
vi.mock('@/utils/userSettings', () => ({
  userSettings: { value: { enableFilelistPreview: true }, watch: () => () => {} },
}))
vi.mock('@/utils/fileListAutoPagination', () => ({
  FileListAutoPagination: class {
    setContainer() {}
    setEnabled() {}
    refreshControls() {}
    destroy() {}
  },
}))
vi.mock('../features/folderLink', () => ({ FolderLinkFeature: class { apply() {} destroy() {} } }))
vi.mock('../features/clickPlay', () => ({ ClickPlayFeature: class { apply() {} destroy() {} } }))
vi.mock('../features/potPlayer', () => ({ PotPlayerFeature: class { apply() {} destroy() {} } }))
vi.mock('../features/masterPlay', () => ({ MasterPlayFeature: class { apply() {} destroy() {} } }))
vi.mock('../features/download', () => ({ DownloadFeature: class { apply() {} destroy() {} } }))
vi.mock('../features/videoCover', () => ({
  VideoCoverFeature: class {
    apply = mocks.applyCover
    destroy = mocks.destroyCover
    retryFailed = mocks.retry
  },
}))

const video: StorageFileItem = {
  fid: 'new-video',
  n: 'new.mp4',
  s: 100,
  pc: 'pick-code',
  iv: 1,
  t: '',
  sha: 'sha1',
  play_long: 100,
  vdi: 5,
  cid: '0',
  m: 0,
  is_top: 0,
}

function list(items: StorageFileItem[]): StorageFileListData {
  return { items, path: [], count: items.length, folderCount: 0, fileCount: items.length }
}

function row(fid: string): HTMLElement {
  return Object.assign(Object.create(null) as HTMLElement, {
    isConnected: true,
    hasAttribute: (name: string) => name === 'data-file-id',
    getAttribute: () => fid,
    querySelector: () => null,
  })
}

describe('文件列表刷新后的元数据关联', () => {
  let adapter: FileListAdapter
  let items: HTMLElement[]

  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('MutationObserver', class {
      observe() {}
      disconnect() {}
    })
    items = [row(video.fid!)]
    const container = Object.assign(Object.create(null) as HTMLElement, {
      querySelectorAll: () => items,
    })
    mocks.wait.mockResolvedValue(container)
    adapter = new FileListAdapter({
      cid: '0',
      getScrollContainer: () => container,
      onPath: vi.fn(),
      scrollHistory: new StorageScrollHistory(),
    })
  })

  afterEach(() => {
    adapter.destroy()
    vi.unstubAllGlobals()
  })

  it('补齐先渲染、后取得元数据的新视频行', async () => {
    mocks.fetch.mockResolvedValueOnce(list([])).mockResolvedValueOnce(list([video]))
    await adapter.init()
    expect(mocks.applyCover).toHaveBeenLastCalledWith(expect.objectContaining({ file: null, isVideo: false }))

    await adapter.refresh()
    expect(mocks.destroyCover).toHaveBeenCalledTimes(1)
    expect(mocks.applyCover).toHaveBeenLastCalledWith(expect.objectContaining({ file: video, isVideo: true }))
    expect(adapter.retryFailedVideoCovers()).toBe(0)
  })

  it('保留元数据未变化的现有预览，重复刷新不重复挂载', async () => {
    mocks.fetch.mockResolvedValue(list([{ ...video }]))
    await adapter.init()
    await adapter.refresh()
    await adapter.refresh()
    expect(mocks.applyCover).toHaveBeenCalledTimes(1)
    expect(mocks.destroyCover).not.toHaveBeenCalled()
  })

  it('视频元数据更新后重新绑定最新参数', async () => {
    const updated = { ...video, pc: 'updated-code', play_long: 200 }
    mocks.fetch.mockResolvedValueOnce(list([video])).mockResolvedValueOnce(list([updated]))
    await adapter.init()
    await adapter.refresh()
    expect(mocks.destroyCover).toHaveBeenCalledTimes(1)
    expect(mocks.applyCover).toHaveBeenLastCalledWith(expect.objectContaining({ file: updated }))
  })

  it('刷新时为新出现的行挂载预览', async () => {
    items = []
    mocks.fetch.mockResolvedValueOnce(list([])).mockResolvedValueOnce(list([video]))
    await adapter.init()
    items.push(row(video.fid!))
    await adapter.refresh()
    expect(mocks.applyCover).toHaveBeenCalledTimes(1)
    expect(mocks.applyCover).toHaveBeenLastCalledWith(expect.objectContaining({ file: video, isVideo: true }))
  })

  it('拉取失败时保留现有数据与预览', async () => {
    mocks.fetch.mockResolvedValueOnce(list([video])).mockResolvedValueOnce(null)
    await adapter.init()
    await adapter.refresh()
    expect(mocks.applyCover).toHaveBeenCalledTimes(1)
    expect(mocks.destroyCover).not.toHaveBeenCalled()
  })
})
