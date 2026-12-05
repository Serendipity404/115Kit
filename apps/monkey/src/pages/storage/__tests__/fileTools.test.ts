import type { StorageFileItem } from '@/types/storage'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { drive115 } from '@/utils/drive115'
import { cleanFiles, dissolveSubfolders, getDirectFiles, isFolderItem, matchesCleanRules, matchesFolderRules } from '../features/fileTools'

// drive115 依赖 GM 运行时环境，测试中 mock 掉
vi.mock('@/utils/drive115', () => ({
  drive115: {
    getFiles: vi.fn(),
    moveFiles: vi.fn(),
    deleteFiles: vi.fn(),
  },
}))

const mockedGetFiles = vi.mocked(drive115.getFiles)

beforeEach(() => {
  vi.resetAllMocks()
})

describe('fileTools', () => {
  it('matchesCleanRules 后缀列表内 OR 匹配（无大小限制）', () => {
    const rules = { suffixes: [{ value: 'mp4' }, { value: 'avi' }] }
    expect(matchesCleanRules('a.mp4', 100, rules)).toBe(true)
    expect(matchesCleanRules('b.AVI', 100, rules)).toBe(true)
    expect(matchesCleanRules('c.mkv', 100, rules)).toBe(false)
    expect(matchesCleanRules('a.mp4.bak', 100, rules)).toBe(false)
  })

  it('matchesCleanRules 关键词列表内 OR 包含匹配（无大小限制）', () => {
    const rules = { keywords: [{ value: '广告' }, { value: '测试' }] }
    expect(matchesCleanRules('广告视频.mp4', 100, rules)).toBe(true)
    expect(matchesCleanRules('测试文件.mkv', 100, rules)).toBe(true)
    expect(matchesCleanRules('正常视频.mp4', 100, rules)).toBe(false)
  })

  it('matchesCleanRules 后缀带单独大小上限（名称 AND 大小）', () => {
    const rules = { suffixes: [{ value: 'mp4', maxSizeMB: 100 }] }
    expect(matchesCleanRules('a.mp4', 50 * 1024 * 1024, rules)).toBe(true)
    expect(matchesCleanRules('a.mp4', 150 * 1024 * 1024, rules)).toBe(false)
    expect(matchesCleanRules('b.mkv', 50 * 1024 * 1024, rules)).toBe(false)
  })

  it('matchesCleanRules 关键词带单独大小上限（名称 AND 大小）', () => {
    const rules = { keywords: [{ value: '广告', maxSizeMB: 100 }] }
    expect(matchesCleanRules('广告片.mp4', 50 * 1024 * 1024, rules)).toBe(true)
    expect(matchesCleanRules('广告片.mp4', 150 * 1024 * 1024, rules)).toBe(false)
    expect(matchesCleanRules('正常片.mp4', 50 * 1024 * 1024, rules)).toBe(false)
  })

  it('matchesCleanRules 大小上限无效值视为不限', () => {
    expect(matchesCleanRules('a.mp4', 1024 * 1024 * 1024, { suffixes: [{ value: 'mp4', maxSizeMB: 0 }] })).toBe(true)
    expect(matchesCleanRules('a.mp4', 1024 * 1024 * 1024, { suffixes: [{ value: 'mp4', maxSizeMB: Number.NaN }] })).toBe(true)
  })

  it('matchesCleanRules 后缀/关键词独立 OR（任一命中即匹配）', () => {
    // 后缀命中（关键词不中）
    expect(matchesCleanRules('正常片.bak', 200 * 1024 * 1024, {
      suffixes: [{ value: 'bak' }],
      keywords: [{ value: '广告', maxSizeMB: 100 }],
    })).toBe(true)
    // 关键词命中（后缀不中，但关键词大小满足）
    expect(matchesCleanRules('广告片.mp4', 50 * 1024 * 1024, {
      suffixes: [{ value: 'bak' }],
      keywords: [{ value: '广告', maxSizeMB: 100 }],
    })).toBe(true)
    // 全部不中
    expect(matchesCleanRules('正常片.mp4', 200 * 1024 * 1024, {
      suffixes: [{ value: 'bak' }],
      keywords: [{ value: '广告', maxSizeMB: 100 }],
    })).toBe(false)
  })

  it('matchesCleanRules 无条件返回 false', () => {
    expect(matchesCleanRules('a.mp4', 100, {})).toBe(false)
    expect(matchesCleanRules('a.mp4', 100, { suffixes: [{ value: '  ' }] })).toBe(false)
    expect(matchesCleanRules('a.mp4', 100, { keywords: [] })).toBe(false)
  })

  it('isFolderItem 文件夹判定（文件夹无 fid，id 在 cid）', () => {
    const folder: StorageFileItem = {
      fid: undefined,
      n: 'dir',
      s: 0,
      pc: '',
      iv: undefined,
      t: '',
      sha: '',
      play_long: 0,
      vdi: 0,
      cid: '0',
      m: 0,
      is_top: 0,
    }
    const videoFile: StorageFileItem = {
      fid: '2',
      n: 'a.mp4',
      s: 100,
      pc: 'pc',
      iv: 1,
      t: '',
      sha: '',
      play_long: 100,
      vdi: 5,
      cid: '0',
      m: 0,
      is_top: 0,
    }
    /** 非视频文件（如 png）无 iv 字段但必须有 fid，不应误判为文件夹 */
    const imageFile: StorageFileItem = {
      fid: '3',
      n: '广告合作.png',
      s: 24528,
      pc: 'pc',
      iv: undefined,
      t: '',
      sha: '',
      play_long: 0,
      vdi: 0,
      cid: '0',
      m: 0,
      is_top: 0,
    }
    expect(isFolderItem(folder)).toBe(true)
    expect(isFolderItem(videoFile)).toBe(false)
    expect(isFolderItem(imageFile)).toBe(false)
  })

  it('getDirectFiles 保留文件夹项（文件夹无 fid，id 在 cid）', async () => {
    const dirItem = {
      cid: '3139577201922408160',
      aid: '1',
      pid: '0',
      n: '最近接收',
      m: 0,
      pc: 'feurk1l87e8qaj360d',
      t: '1787138760',
    }
    const fileItem: StorageFileItem = {
      fid: '2',
      n: 'a.mp4',
      s: 100,
      pc: 'pc',
      iv: 1,
      t: '',
      sha: '',
      play_long: 100,
      vdi: 5,
      cid: '0',
      m: 0,
      is_top: 0,
    }
    mockedGetFiles.mockResolvedValue({
      state: true,
      data: [dirItem, fileItem],
    } as never)

    const items = await getDirectFiles('0')
    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({ n: '最近接收', cid: '3139577201922408160' })
    expect(isFolderItem(items[0])).toBe(true)
    expect(isFolderItem(items[1])).toBe(false)
  })

  it('getDirectFiles 按 1150 条分页读取全部直接子项', async () => {
    const firstPage = Array.from({ length: 1150 }, (_, index) => ({
      fid: String(index + 1),
      cid: '0',
      n: `${index + 1}.txt`,
    }))
    mockedGetFiles
      .mockResolvedValueOnce({ state: true, data: firstPage } as never)
      .mockResolvedValueOnce({
        state: true,
        data: [{ fid: '1151', cid: '0', n: '1151.txt' }],
      } as never)

    const items = await getDirectFiles('0')

    expect(items).toHaveLength(1151)
    expect(mockedGetFiles).toHaveBeenNthCalledWith(2, expect.objectContaining({
      offset: 1150,
      cur: 2,
    }))
  })

  it('cleanFiles 递归清理子目录文件（包含子目录，默认开启）', async () => {
    const rootMp4: StorageFileItem = {
      fid: '1',
      n: 'root.mp4',
      s: 100,
      pc: '',
      iv: 1,
      t: '',
      sha: '',
      play_long: 1,
      vdi: 1,
      cid: '0',
      m: 0,
      is_top: 0,
    }
    const rootTxt: StorageFileItem = {
      fid: '2',
      n: 'note.txt',
      s: 10,
      pc: '',
      t: '',
      sha: '',
      play_long: 0,
      vdi: 0,
      cid: '0',
      m: 0,
      is_top: 0,
    }
    const subDir = {
      cid: '100',
      n: 'sub',
      m: 0,
      pc: 'p',
      t: '',
    }
    const subMp4: StorageFileItem = {
      fid: '3',
      n: 'deep.mp4',
      s: 200,
      pc: '',
      iv: 1,
      t: '',
      sha: '',
      play_long: 1,
      vdi: 1,
      cid: '100',
      m: 0,
      is_top: 0,
    }
    const subTxt: StorageFileItem = {
      fid: '4',
      n: 'deep.txt',
      s: 20,
      pc: '',
      t: '',
      sha: '',
      play_long: 0,
      vdi: 0,
      cid: '100',
      m: 0,
      is_top: 0,
    }
    const nestedDir = {
      cid: '200',
      n: 'nested',
      m: 0,
      pc: 'p',
      t: '',
    }
    const nestedMp4: StorageFileItem = {
      fid: '5',
      n: 'nested.mp4',
      s: 300,
      pc: '',
      iv: 1,
      t: '',
      sha: '',
      play_long: 1,
      vdi: 1,
      cid: '200',
      m: 0,
      is_top: 0,
    }
    // 目录结构：根(0) -> sub(100) -> nested(200)
    mockedGetFiles.mockImplementation((params: { cid?: string }) => {
      const cid = params?.cid ?? '0'
      if (cid === '0') {
        return Promise.resolve({ state: true, data: [rootMp4, rootTxt, subDir] } as never)
      }
      if (cid === '100') {
        return Promise.resolve({ state: true, data: [subMp4, subTxt, nestedDir] } as never)
      }
      if (cid === '200') {
        return Promise.resolve({ state: true, data: [nestedMp4] } as never)
      }
      return Promise.resolve({ state: true, data: [] } as never)
    })
    const mockedDelete = vi.mocked(drive115.deleteFiles)
    mockedDelete.mockResolvedValue(true)

    /** 查询模式（不删除）：应匹配根目录 + 两层子目录的 mp4 */
    const queryResult = await cleanFiles('0', { suffixes: [{ value: 'mp4' }] }, undefined, true)
    expect(queryResult.matched).toBe(3)
    expect(queryResult.deleted).toBe(0)
    expect(queryResult.matchedNames).toContain('root.mp4')
    expect(queryResult.matchedNames).toContain('sub/deep.mp4')
    expect(queryResult.matchedNames).toContain('sub/nested/nested.mp4')
    expect(mockedDelete).not.toHaveBeenCalled()

    /** 删除模式：按所属目录分组删除 */
    const deleteResult = await cleanFiles('0', { suffixes: [{ value: 'mp4' }] })
    expect(deleteResult.deleted).toBe(3)
    expect(mockedDelete).toHaveBeenCalledTimes(3)
    // 各组调用：根目录删 [1]、sub 删 [3]、nested 删 [5]
    expect(mockedDelete).toHaveBeenCalledWith('0', ['1'])
    expect(mockedDelete).toHaveBeenCalledWith('100', ['3'])
    expect(mockedDelete).toHaveBeenCalledWith('200', ['5'])
  })

  it('cleanFiles 不包含子目录时仅清理当前目录', async () => {
    const rootMp4: StorageFileItem = {
      fid: '1',
      n: 'root.mp4',
      s: 100,
      pc: '',
      iv: 1,
      t: '',
      sha: '',
      play_long: 1,
      vdi: 1,
      cid: '0',
      m: 0,
      is_top: 0,
    }
    const subDir = {
      cid: '100',
      n: 'sub',
      m: 0,
      pc: 'p',
      t: '',
    }
    const subMp4: StorageFileItem = {
      fid: '3',
      n: 'deep.mp4',
      s: 200,
      pc: '',
      iv: 1,
      t: '',
      sha: '',
      play_long: 1,
      vdi: 1,
      cid: '100',
      m: 0,
      is_top: 0,
    }
    mockedGetFiles.mockImplementation((params: { cid?: string }) => {
      const cid = params?.cid ?? '0'
      if (cid === '0') {
        return Promise.resolve({ state: true, data: [rootMp4, subDir] } as never)
      }
      return Promise.resolve({ state: true, data: [subMp4] } as never)
    })
    const queryResult = await cleanFiles('0', { suffixes: [{ value: 'mp4' }] }, undefined, true, false)
    expect(queryResult.matched).toBe(1)
    expect(queryResult.matchedNames).toEqual(['root.mp4'])
  })

  it('dissolveSubfolders 递归解散嵌套子目录并移动文件到最外层', async () => {
    /** 结构：根(0) -> outer(100) -> inner(200)，inner 里有文件 */
    const outerDir = { cid: '100', n: 'outer', m: 0, pc: 'p', t: '' }
    const innerDir = { cid: '200', n: 'inner', m: 0, pc: 'p', t: '' }
    const fileInInner: StorageFileItem = {
      fid: '1',
      n: 'a.mp4',
      s: 100,
      pc: '',
      iv: 1,
      t: '',
      sha: '',
      play_long: 1,
      vdi: 1,
      cid: '200',
      m: 0,
      is_top: 0,
    }
    mockedGetFiles.mockImplementation((params: { cid?: string }) => {
      const cid = params?.cid ?? '0'
      if (cid === '0') {
        return Promise.resolve({ state: true, data: [outerDir] } as never)
      }
      if (cid === '100') {
        return Promise.resolve({ state: true, data: [innerDir] } as never)
      }
      return Promise.resolve({ state: true, data: [fileInInner] } as never)
    })
    const mockedMove = vi.mocked(drive115.moveFiles)
    const mockedDelete = vi.mocked(drive115.deleteFiles)
    mockedMove.mockResolvedValue(true)
    mockedDelete.mockResolvedValue(true)

    const result = await dissolveSubfolders('0')

    expect(result.moved).toBe(1)
    expect(result.deletedDirs).toBe(2)
    expect(result.failedDirs).toEqual([])
    // 文件从内层移到根目录
    expect(mockedMove).toHaveBeenCalledWith('0', ['1'])
    /** 先删内层（父为 outer），后删外层（父为根） */
    const deleteCalls = mockedDelete.mock.calls.map(call => call[1]?.[0])
    expect(deleteCalls).toContain('200')
    expect(deleteCalls).toContain('100')
  })

  it('dissolveSubfolders 删除失败重试一次后成功', async () => {
    const outerDir = { cid: '100', n: 'outer', m: 0, pc: 'p', t: '' }
    mockedGetFiles.mockImplementation((params: { cid?: string }) => {
      const cid = params?.cid ?? '0'
      if (cid === '0') {
        return Promise.resolve({ state: true, data: [outerDir] } as never)
      }
      return Promise.resolve({ state: true, data: [] } as never)
    })
    const mockedDelete = vi.mocked(drive115.deleteFiles)
    // 第一次失败、第二次成功
    mockedDelete
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true)

    const result = await dissolveSubfolders('0')
    expect(result.deletedDirs).toBe(1)
    expect(result.failedDirs).toEqual([])
    expect(mockedDelete).toHaveBeenCalledTimes(2)
  })

  it('dissolveSubfolders 删除持续失败则上报失败目录', async () => {
    const outerDir = { cid: '100', n: 'outer', m: 0, pc: 'p', t: '' }
    mockedGetFiles.mockImplementation((params: { cid?: string }) => {
      const cid = params?.cid ?? '0'
      if (cid === '0') {
        return Promise.resolve({ state: true, data: [outerDir] } as never)
      }
      return Promise.resolve({ state: true, data: [] } as never)
    })
    const mockedDelete = vi.mocked(drive115.deleteFiles)
    mockedDelete.mockResolvedValue(false)

    const result = await dissolveSubfolders('0')
    expect(result.deletedDirs).toBe(0)
    expect(result.failedDirs).toEqual(['outer'])
  })

  it('dissolveSubfolders 移动失败则该目录进失败列表且不删除', async () => {
    const outerDir = { cid: '100', n: 'outer', m: 0, pc: 'p', t: '' }
    const fileInOuter: StorageFileItem = {
      fid: '1',
      n: 'a.mp4',
      s: 100,
      pc: '',
      iv: 1,
      t: '',
      sha: '',
      play_long: 1,
      vdi: 1,
      cid: '100',
      m: 0,
      is_top: 0,
    }
    mockedGetFiles.mockImplementation((params: { cid?: string }) => {
      const cid = params?.cid ?? '0'
      if (cid === '0') {
        return Promise.resolve({ state: true, data: [outerDir] } as never)
      }
      return Promise.resolve({ state: true, data: [fileInOuter] } as never)
    })
    const mockedMove = vi.mocked(drive115.moveFiles)
    const mockedDelete = vi.mocked(drive115.deleteFiles)
    mockedMove.mockResolvedValue(false)
    mockedDelete.mockResolvedValue(true)

    const result = await dissolveSubfolders('0')
    expect(result.moved).toBe(0)
    expect(result.deletedDirs).toBe(0)
    expect(result.failedDirs).toEqual(['outer'])
    expect(mockedDelete).not.toHaveBeenCalled()
  })

  it('dissolveSubfolders 选中目录模式 target=self：文件移到选中目录，选中目录保留', async () => {
    /** 结构：根(0) -> selDir(100) -> sub(200)，sub 里有文件 */
    const subDir = { cid: '200', n: 'sub', m: 0, pc: 'p', t: '' }
    const fileInSub: StorageFileItem = {
      fid: '1',
      n: 'a.mp4',
      s: 100,
      pc: '',
      iv: 1,
      t: '',
      sha: '',
      play_long: 1,
      vdi: 1,
      cid: '200',
      m: 0,
      is_top: 0,
    }
    mockedGetFiles.mockImplementation((params: { cid?: string }) => {
      const cid = params?.cid ?? '0'
      if (cid === '100') {
        return Promise.resolve({ state: true, data: [subDir] } as never)
      }
      if (cid === '200') {
        return Promise.resolve({ state: true, data: [fileInSub] } as never)
      }
      return Promise.resolve({ state: true, data: [] } as never)
    })
    const mockedMove = vi.mocked(drive115.moveFiles)
    const mockedDelete = vi.mocked(drive115.deleteFiles)
    mockedMove.mockResolvedValue(true)
    mockedDelete.mockResolvedValue(true)

    const result = await dissolveSubfolders('0', undefined, {
      selectedDirs: [{ id: '100', name: 'selDir' }],
      target: 'self',
    })
    expect(result.moved).toBe(1)
    expect(result.deletedDirs).toBe(1) // 只删 sub，选中目录保留
    expect(result.failedDirs).toEqual([])
    // 文件移到选中目录 100
    expect(mockedMove).toHaveBeenCalledWith('100', ['1'])
    // 删除 sub（父为选中目录 100）
    expect(mockedDelete).toHaveBeenCalledWith('100', ['200'])
  })

  it('dissolveSubfolders 选中目录模式 target=parent：文件移到当前目录，选中目录及其子目录全删', async () => {
    /** 结构：根(0) -> selDir(100) -> sub(200)，sub 里有文件 */
    const subDir = { cid: '200', n: 'sub', m: 0, pc: 'p', t: '' }
    const fileInSub: StorageFileItem = {
      fid: '1',
      n: 'a.mp4',
      s: 100,
      pc: '',
      iv: 1,
      t: '',
      sha: '',
      play_long: 1,
      vdi: 1,
      cid: '200',
      m: 0,
      is_top: 0,
    }
    mockedGetFiles.mockImplementation((params: { cid?: string }) => {
      const cid = params?.cid ?? '0'
      if (cid === '100') {
        return Promise.resolve({ state: true, data: [subDir] } as never)
      }
      if (cid === '200') {
        return Promise.resolve({ state: true, data: [fileInSub] } as never)
      }
      return Promise.resolve({ state: true, data: [] } as never)
    })
    const mockedMove = vi.mocked(drive115.moveFiles)
    const mockedDelete = vi.mocked(drive115.deleteFiles)
    mockedMove.mockResolvedValue(true)
    mockedDelete.mockResolvedValue(true)

    const result = await dissolveSubfolders('0', undefined, {
      selectedDirs: [{ id: '100', name: 'selDir' }],
      target: 'parent',
    })
    expect(result.moved).toBe(1)
    expect(result.deletedDirs).toBe(2) // 选中目录 + sub 都删
    expect(result.failedDirs).toEqual([])
    // 文件移到当前目录 0
    expect(mockedMove).toHaveBeenCalledWith('0', ['1'])
    const deleteCalls = mockedDelete.mock.calls.map(call => call[1]?.[0])
    expect(deleteCalls).toContain('200')
    expect(deleteCalls).toContain('100')
  })

  it('cleanFiles 选中文件模式：只处理选中的文件', async () => {
    const f1: StorageFileItem = {
      fid: '1',
      n: 'a.mp4',
      s: 100,
      pc: '',
      iv: 1,
      t: '',
      sha: '',
      play_long: 1,
      vdi: 1,
      cid: '0',
      m: 0,
      is_top: 0,
    }
    const f2: StorageFileItem = {
      fid: '2',
      n: 'b.mp4',
      s: 100,
      pc: '',
      iv: 1,
      t: '',
      sha: '',
      play_long: 1,
      vdi: 1,
      cid: '0',
      m: 0,
      is_top: 0,
    }
    mockedGetFiles.mockResolvedValue({ state: true, data: [f1, f2] } as never)

    const result = await cleanFiles('0', { suffixes: [{ value: 'mp4' }] }, undefined, true, true, {
      selectedFiles: ['1'],
    })
    expect(result.matched).toBe(1)
    expect(result.matchedNames).toEqual(['a.mp4'])
  })

  it('cleanFiles 删除阶段复用查询快照，不会包含查询后新增文件', async () => {
    const previewFile: StorageFileItem = {
      fid: '1',
      n: 'preview.mp4',
      s: 100,
      pc: '',
      iv: 1,
      t: '',
      sha: '',
      play_long: 1,
      vdi: 1,
      cid: '0',
      m: 0,
      is_top: 0,
    }
    const addedLater: StorageFileItem = {
      ...previewFile,
      fid: '2',
      n: 'added-later.mp4',
    }
    const mockedDelete = vi.mocked(drive115.deleteFiles)
    mockedDelete.mockResolvedValue(true)
    mockedGetFiles.mockResolvedValueOnce({ state: true, data: [previewFile] } as never)

    const preview = await cleanFiles(
      '0',
      { suffixes: [{ value: 'mp4' }] },
      undefined,
      true,
    )
    mockedGetFiles.mockResolvedValue({
      state: true,
      data: [previewFile, addedLater],
    } as never)

    const result = await cleanFiles(
      '0',
      { suffixes: [{ value: 'mp4' }] },
      undefined,
      false,
      true,
      { confirmedMatches: preview.matchedFiles },
    )

    expect(mockedGetFiles).toHaveBeenCalledTimes(1)
    expect(result.matchedNames).toEqual(['preview.mp4'])
    expect(mockedDelete).toHaveBeenCalledWith('0', ['1'])
  })

  it('cleanFiles 选中目录模式：递归处理选中目录树内文件', async () => {
    const dirFile: StorageFileItem = {
      fid: '5',
      n: 'deep.mp4',
      s: 100,
      pc: '',
      iv: 1,
      t: '',
      sha: '',
      play_long: 1,
      vdi: 1,
      cid: '100',
      m: 0,
      is_top: 0,
    }
    mockedGetFiles.mockImplementation((params: { cid?: string }) => {
      const cid = params?.cid ?? '0'
      if (cid === '100') {
        return Promise.resolve({ state: true, data: [dirFile] } as never)
      }
      return Promise.resolve({ state: true, data: [] } as never)
    })

    const result = await cleanFiles('0', { suffixes: [{ value: 'mp4' }] }, undefined, true, false, {
      selectedDirs: [{ id: '100', name: 'selDir' }],
    })
    expect(result.matched).toBe(1)
    expect(result.matchedNames).toEqual(['selDir/deep.mp4'])
  })
})

describe('文件夹关键词清理', () => {
  it('独立关键词按名称包含匹配，忽略空白，区分大小写', () => {
    expect(matchesFolderRules('广告目录', { folderKeywords: ['  ', ' 广告 '] })).toBe(true)
    expect(matchesFolderRules('AD', { folderKeywords: ['ad'] })).toBe(false)
    expect(matchesFolderRules('广告.mp4', { keywords: [{ value: '广告' }], suffixes: [{ value: 'mp4' }] })).toBe(false)
    expect(matchesFolderRules('广告', {})).toBe(false)
  })

  it('关闭递归仍匹配直接目录，快照使用父目录和目录 ID 删除', async () => {
    mockedGetFiles.mockResolvedValue({ state: true, data: [
      { cid: '100', n: '广告目录' },
      { cid: '200', n: '正常目录' },
    ] } as never)
    const rules = { folderKeywords: ['广告'] }
    const preview = await cleanFiles('0', rules, undefined, true, false)
    expect(preview.matchedFiles).toEqual([
      { fid: '100', dirCid: '0', displayName: '广告目录', isFolder: true },
    ])
    expect(mockedGetFiles).toHaveBeenCalledTimes(1)
    expect(drive115.deleteFiles).not.toHaveBeenCalled()
    vi.mocked(drive115.deleteFiles).mockResolvedValue(true)
    const result = await cleanFiles('0', rules, undefined, false, false, { confirmedMatches: preview.matchedFiles })
    expect(result.deleted).toBe(1)
    expect(mockedGetFiles).toHaveBeenCalledTimes(1)
    expect(drive115.deleteFiles).toHaveBeenCalledWith('0', ['100'])
  })

  it('递归未命中目录，命中后不扫描后代', async () => {
    mockedGetFiles.mockImplementation(params => Promise.resolve({ state: true, data:
      params.cid === '0'
        ? [{ cid: '100', n: '正常目录' }]
        : [{ cid: '200', n: '广告目录' }] } as never))
    const result = await cleanFiles('0', { folderKeywords: ['广告'] }, undefined, true)
    expect(result.matchedNames).toEqual(['正常目录/广告目录'])
    expect(mockedGetFiles).toHaveBeenCalledTimes(2)
  })

  it('选中目录自身参与匹配，并保留选中文件的规则', async () => {
    mockedGetFiles.mockResolvedValue({ state: true, data: [
      { fid: '1', n: 'a.txt', s: 1 },
      { fid: '2', n: 'b.txt', s: 1 },
    ] } as never)
    const result = await cleanFiles('0', { folderKeywords: ['广告'], suffixes: [{ value: 'txt' }] }, undefined, true, false, {
      selectedDirs: [{ id: '100', name: '广告目录' }],
      selectedFiles: ['1'],
    })
    expect(result.matchedFiles).toEqual([
      { fid: '100', dirCid: '0', displayName: '广告目录', isFolder: true },
      { fid: '1', dirCid: '0', displayName: 'a.txt' },
    ])
    expect(mockedGetFiles).toHaveBeenCalledTimes(1)
  })
})
