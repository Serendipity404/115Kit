import { describe, expect, it } from 'vitest'
import {
  buildBtTaskForm,
  buildCloudDownloadTaskForm,
  normalizeCloudDownloadLink,
  parseCloudDownloadInput,
} from '../cloudDownload.utils'

describe('normalizeCloudDownloadLink', () => {
  it('支持新版允许的 URL、磁力和 ed2k 协议', () => {
    expect(normalizeCloudDownloadLink('https://example.com/a.zip'))
      .toBe('https://example.com/a.zip')
    expect(normalizeCloudDownloadLink('ftp://example.com/a.zip'))
      .toBe('ftp://example.com/a.zip')
    expect(normalizeCloudDownloadLink('magnet:?xt=urn:btih:abc'))
      .toBe('magnet:?xt=urn:btih:abc')
    expect(normalizeCloudDownloadLink('ed2k://|file|a.zip|1|0123456789abcdef0123456789abcdef|/'))
      .toContain('ed2k://')
  })

  it('拒绝缺少 xt 的磁力链接和不支持协议', () => {
    expect(() => normalizeCloudDownloadLink('magnet:?dn=test'))
      .toThrow('无效的磁力链接格式')
    expect(() => normalizeCloudDownloadLink('javascript:alert(1)'))
      .toThrow('不支持的协议类型')
  })
})

describe('parseCloudDownloadInput', () => {
  it('按行解析并分别返回合法与非法链接', () => {
    expect(parseCloudDownloadInput([
      'https://example.com/a',
      '',
      'bad url',
      'magnet:?xt=urn:btih:abc',
    ].join('\n'))).toEqual({
      urls: ['https://example.com/a', 'magnet:?xt=urn:btih:abc'],
      rejected: ['bad url'],
    })
  })
})

describe('云下载表单', () => {
  it('构建带索引链接和保存目录的批量表单', () => {
    const body = buildCloudDownloadTaskForm(
      ['https://a.test', 'https://b.test'],
      { sign: 'sign', time: '1', uid: '2' },
      '99',
    )
    expect(Object.fromEntries(body)).toEqual({
      'sign': 'sign',
      'time': '1',
      'uid': '2',
      'url[0]': 'https://a.test',
      'url[1]': 'https://b.test',
      'savepath': '',
      'wp_path_id': '99',
    })
  })

  it('按原始索引构建 BT wanted 字段', () => {
    const body = buildBtTaskForm({
      infoHash: 'hash',
      wanted: [0, 3, 5],
      destinationCid: '88',
      savePath: 'folder',
      sha1: 'sha1',
    })
    expect(Object.fromEntries(body)).toEqual({
      info_hash: 'hash',
      wanted: '0,3,5',
      savepath: 'folder',
      wp_path_id: '88',
      sha1: 'sha1',
    })
  })
})
