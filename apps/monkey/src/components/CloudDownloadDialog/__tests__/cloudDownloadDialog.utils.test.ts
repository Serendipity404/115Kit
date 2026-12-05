import type { CloudDownloadDirectory } from '@/utils/drive115/cloudDownload'
import { describe, expect, it } from 'vitest'
import {
  buildCloudDownloadInputSummary,
  cloudDownloadResultName,
  filterCloudDownloadResults,
  getLegacyCurrentDirectoryId,
  insertCloudDownloadPastedText,
  normalizeRecentDirectories,
  resolveCloudDownloadCurrentDirectoryId,
  selectInitialDirectory,
  selectVerifiedInitialDirectory,
  summarizeCloudDownloadResults,
  touchRecentDirectory,
  validateCloudDownloadFolderName,
} from '../cloudDownloadDialog.utils'

function directory(cid: string): CloudDownloadDirectory {
  return { cid, name: `目录${cid}`, fullPath: `根目录 / 目录${cid}` }
}

describe('云下载链接粘贴', () => {
  it('为单个链接补一个换行', () => {
    const result = insertCloudDownloadPastedText('', 'magnet:?xt=urn:btih:abc', 0, 0)

    expect(result.value).toBe('magnet:?xt=urn:btih:abc\n')
    expect(result.caretPosition).toBe(result.value.length)
  })

  it('将粘贴内容末尾已有的一个或多个换行规范为一个', () => {
    expect(insertCloudDownloadPastedText('', 'https://example.com/a\n', 0, 0).value)
      .toBe('https://example.com/a\n')
    expect(insertCloudDownloadPastedText('', 'https://example.com/a\n\n', 0, 0).value)
      .toBe('https://example.com/a\n')
    expect(insertCloudDownloadPastedText('', 'https://example.com/a\nhttps://example.com/b\n\n', 0, 0).value)
      .toBe('https://example.com/a\nhttps://example.com/b\n')
  })

  it('支持在自动补入的换行后连续粘贴', () => {
    const first = insertCloudDownloadPastedText('', 'magnet:?xt=urn:btih:abc', 0, 0)
    const second = insertCloudDownloadPastedText(
      first.value,
      'https://example.com/a',
      first.caretPosition,
      first.caretPosition,
    )

    expect(second.value)
      .toBe('magnet:?xt=urn:btih:abc\nhttps://example.com/a\n')
    expect(second.caretPosition).toBe(second.value.length)
  })

  it('在光标处插入，并按原生语义替换选区', () => {
    expect(insertCloudDownloadPastedText('first\nthird\n', 'second', 6, 6))
      .toEqual({ value: 'first\nsecond\nthird\n', caretPosition: 13 })
    expect(insertCloudDownloadPastedText('first\nold\nthird\n', 'second', 6, 10))
      .toEqual({ value: 'first\nsecond\nthird\n', caretPosition: 13 })
  })
})

describe('云下载目录历史', () => {
  it('按最早到最新排序、去重并保留最后五项', () => {
    const resolved = new Map(
      ['1', '2', '3', '4', '5', '6'].map(cid => [cid, directory(cid)]),
    )
    const result = normalizeRecentDirectories([
      { file_id: '6', file_name: '6', update_time: '60' },
      { file_id: '2', file_name: '2', update_time: '20' },
      { file_id: '1', file_name: '1', update_time: '10' },
      { file_id: '3', file_name: '3', update_time: '30' },
      { file_id: '4', file_name: '4', update_time: '40' },
      { file_id: '5', file_name: '5', update_time: '50' },
      { file_id: '2', file_name: '2', update_time: '70' },
    ], resolved)

    expect(result.map(item => item.cid)).toEqual(['3', '4', '5', '6', '2'])
  })

  it('重复目录移到队尾，第六项淘汰最早目录', () => {
    const history = ['1', '2', '3', '4', '5'].map(directory)
    expect(touchRecentDirectory(history, directory('3')).map(item => item.cid))
      .toEqual(['1', '2', '4', '5', '3'])
    expect(touchRecentDirectory(history, directory('6')).map(item => item.cid))
      .toEqual(['2', '3', '4', '5', '6'])
  })
})

describe('云下载默认目录', () => {
  it('开关开启选择当前目录，关闭选择最新历史', () => {
    const current = directory('9')
    const recent = [directory('1'), directory('2')]
    const fallback = directory('8')

    expect(selectInitialDirectory({
      useCurrentDirectory: true,
      currentDirectory: current,
      recentDirectories: recent,
      defaultDirectory: fallback,
    }).cid).toBe('9')

    expect(selectInitialDirectory({
      useCurrentDirectory: false,
      currentDirectory: current,
      recentDirectories: recent,
      defaultDirectory: fallback,
    }).cid).toBe('2')
  })

  it('无历史时回退到 115 默认目录', () => {
    expect(selectInitialDirectory({
      useCurrentDirectory: false,
      currentDirectory: directory('9'),
      recentDirectories: [],
      defaultDirectory: directory('8'),
    }).cid).toBe('8')
  })

  it('只允许选择已解析目录，不把根目录占位符当作有效目标', () => {
    expect(selectVerifiedInitialDirectory({
      useCurrentDirectory: true,
      currentDirectory: null,
      recentDirectories: [directory('2')],
      defaultDirectory: directory('8'),
    })).toBeNull()
    expect(selectVerifiedInitialDirectory({
      useCurrentDirectory: false,
      currentDirectory: null,
      recentDirectories: [],
      defaultDirectory: null,
    })).toBeNull()
    expect(selectVerifiedInitialDirectory({
      useCurrentDirectory: false,
      currentDirectory: null,
      recentDirectories: [directory('2')],
      defaultDirectory: directory('8'),
    })?.cid).toBe('2')
  })
})

describe('云下载文件夹名称', () => {
  it('去除首尾空白并接受合法中英文名称', () => {
    expect(validateCloudDownloadFolderName('  新目录 Folder 01  ')).toEqual({
      name: '新目录 Folder 01',
      error: '',
    })
  })

  it('拒绝空白名称', () => {
    expect(validateCloudDownloadFolderName('   ')).toEqual({
      name: '',
      error: '请输入文件夹名称',
    })
  })

  it('允许 255 个字符并拒绝 256 个字符', () => {
    expect(validateCloudDownloadFolderName('a'.repeat(255)).error).toBe('')
    expect(validateCloudDownloadFolderName('a'.repeat(256)).error)
      .toBe('文件夹名称过长，请不超过 255 个字符')
  })

  it.each(['<', '>', ':', '"', '/', '\\', '|', '?', '*'])(
    '拒绝禁止字符 %s',
    (character) => {
      expect(validateCloudDownloadFolderName(`目录${character}名称`).error)
        .toContain('文件夹名称不能包含以下字符')
    },
  )

  it('拒绝当前目录中的精确同名文件夹', () => {
    expect(validateCloudDownloadFolderName('已有目录', ['已有目录', '其他目录']))
      .toEqual({ name: '已有目录', error: '当前目录已存在同名文件夹' })
    expect(validateCloudDownloadFolderName('已有目录', ['已有目录2']).error).toBe('')
  })
})

describe('云下载弹框工具', () => {
  it('从旧版 URL 解析当前 cid', () => {
    expect(getLegacyCurrentDirectoryId('https://115.com/?cid=123&mode=wangpan'))
      .toBe('123')
    expect(getLegacyCurrentDirectoryId('bad-url')).toBe('0')
  })

  it('显式目录优先，并分别支持新旧页面目录来源', () => {
    expect(resolveCloudDownloadCurrentDirectoryId({
      explicitCid: '88',
      newPage: true,
      storageCid: '99',
    })).toBe('88')
    expect(resolveCloudDownloadCurrentDirectoryId({
      newPage: true,
      storageCid: '99',
    })).toBe('99')
    expect(resolveCloudDownloadCurrentDirectoryId({
      newPage: false,
      legacyUrl: 'https://115.com/?cid=77',
    })).toBe('77')
  })

  it('实时汇总有效、无效和剩余链接数量', () => {
    const summary = buildCloudDownloadInputSummary([
      'https://example.com/a.zip',
      'magnet:?xt=urn:btih:abc',
      'not-a-link',
      '',
    ].join('\n'))

    expect(summary).toMatchObject({
      nonEmptyLines: 3,
      validCount: 2,
      invalidCount: 1,
      remainingCapacity: 98,
      overLinkLimit: false,
      overLengthLimit: false,
    })
    expect(summary.rejected).toEqual(['not-a-link'])
  })

  it('汇总、筛选并生成任务展示名称', () => {
    const results = [
      { state: true, name: '任务 A', url: 'a' },
      { state: false, url: 'b', error_msg: '失败' },
      { state: true, info_hash: 'hash-c' },
    ]
    const summary = summarizeCloudDownloadResults(results)

    expect(summary.succeeded).toHaveLength(2)
    expect(summary.failed).toHaveLength(1)
    expect(filterCloudDownloadResults(results, 'success')).toHaveLength(2)
    expect(filterCloudDownloadResults(results, 'failed')).toEqual([results[1]])
    expect(cloudDownloadResultName(results[0]!)).toBe('任务 A')
    expect(cloudDownloadResultName(results[2]!)).toBe('hash-c')
  })
})
