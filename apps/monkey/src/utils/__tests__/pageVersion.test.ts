import { describe, expect, it } from 'vitest'
import {
  getPlayersVideoName,
  getPlayersVideoPickCode,
  getStorageCid,
  isNewPage,
} from '@/utils/pageVersion'

describe('pageVersion', () => {
  it('isNewPage 判断新旧版页面', () => {
    // 新版页面
    expect(
      isNewPage('https://115.com/storage/allfiles?cid=0&mode=wangpan'),
    ).toBe(true)
    expect(
      isNewPage('https://115.com/storage/clouddownload'),
    ).toBe(true)
    expect(
      isNewPage('https://115.com/players/video/abc123?name=x.mp4'),
    ).toBe(true)
    // 旧版页面
    expect(
      isNewPage('https://115.com/?cid=0&offset=0&tab=&mode=wangpan'),
    ).toBe(false)
    expect(
      isNewPage('https://115.com/?ct=file&ac=userfile&tpl=view_large'),
    ).toBe(false)
    expect(isNewPage('https://115.com/')).toBe(false)
    // 非法地址
    expect(isNewPage('not a url')).toBe(false)
  })

  it('getStorageCid 解析目录 id', () => {
    expect(
      getStorageCid('https://115.com/storage/allfiles?cid=123456&mode=wangpan'),
    ).toBe('123456')
    // 缺省返回根目录
    expect(
      getStorageCid('https://115.com/storage/allfiles?mode=wangpan'),
    ).toBe('0')
    // 非 allfiles 页面返回根目录
    expect(getStorageCid('https://115.com/storage/clouddownload')).toBe('0')
    // 旧版页面返回根目录
    expect(getStorageCid('https://115.com/?cid=999&mode=wangpan')).toBe('0')
  })

  it('getPlayersVideoPickCode 解析原生播放页提取码', () => {
    expect(
      getPlayersVideoPickCode(
        'https://115.com/players/video/dcrtjqe9jahq9x241?name=test.mp4',
      ),
    ).toBe('dcrtjqe9jahq9x241')
    expect(
      getPlayersVideoPickCode('https://115.com/players/video/abc123'),
    ).toBe('abc123')
    // 非播放页
    expect(
      getPlayersVideoPickCode('https://115.com/storage/allfiles?cid=0'),
    ).toBeNull()
  })

  it('getPlayersVideoName 解析原生播放页文件名', () => {
    expect(
      getPlayersVideoName(
        'https://115.com/players/video/abc123?name=%E4%B8%8D%E8%89%AF%E4%BA%BA6.mp4',
      ),
    ).toBe('不良人6.mp4')
    expect(
      getPlayersVideoName('https://115.com/players/video/abc123'),
    ).toBeNull()
  })
})
