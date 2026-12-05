import type { StorageFileItem } from '@/types/storage'
import { describe, expect, it, vi } from 'vitest'
import { buildFileMap, isStorageVideo } from '../data'

// drive115 依赖 GM 运行时环境，测试中 mock 掉（vi.mock 会被提升到导入之前）
vi.mock('@/utils/drive115', () => ({
  drive115: {
    getFiles: vi.fn(),
  },
}))

describe('storage data', () => {
  it('buildFileMap 按 fid 建立映射', () => {
    const items: StorageFileItem[] = [
      {
        fid: '1',
        n: 'a.mp4',
        s: 100,
        pc: 'pc1',
        iv: 1,
        t: '2025-01-01',
        sha: 'SHA1',
        play_long: 100,
        vdi: 5,
        cid: '0',
        m: 0,
        is_top: 0,
      },
      {
        fid: '2',
        n: 'b.mp4',
        s: 200,
        pc: 'pc2',
        iv: 1,
        t: '2025-01-02',
        sha: 'SHA2',
        play_long: 200,
        vdi: 5,
        cid: '0',
        m: 0,
        is_top: 0,
      },
    ]
    const map = buildFileMap(items)
    expect(map.size).toBe(2)
    expect(map.get('1')?.pc).toBe('pc1')
    expect(map.get('2')?.n).toBe('b.mp4')
    expect(map.get('missing')).toBeUndefined()
  })

  it('isStorageVideo 判断视频文件', () => {
    const video: StorageFileItem = {
      fid: '1',
      n: 'a.mp4',
      s: 100,
      pc: 'pc1',
      iv: 1,
      t: '',
      sha: '',
      play_long: 100,
      vdi: 5,
      cid: '0',
      m: 0,
      is_top: 0,
    }
    const folder: StorageFileItem = {
      fid: '2',
      n: 'dir',
      s: 0,
      pc: '',
      iv: 0,
      t: '',
      sha: '',
      play_long: 0,
      vdi: 0,
      cid: '0',
      m: 0,
      is_top: 0,
    }
    expect(isStorageVideo(video)).toBe(true)
    expect(isStorageVideo(folder)).toBe(false)
    expect(isStorageVideo(null)).toBe(false)
  })
})
