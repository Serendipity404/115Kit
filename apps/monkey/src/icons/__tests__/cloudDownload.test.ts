import { describe, expect, it } from 'vitest'
import {
  ICON_CLOUD_DOWNLOAD,
  ICON_CONFLICT,
  ICON_ERROR,
  ICON_FOLDER,
  ICON_LINK,
  ICON_NEW_FOLDER,
  ICON_QUOTA,
  ICON_SCAN_FOLDER,
  ICON_SEARCH,
  ICON_SUCCESS,
  ICON_TORRENT,
} from '../cloudDownload'

const icons = [
  ICON_CLOUD_DOWNLOAD,
  ICON_CONFLICT,
  ICON_ERROR,
  ICON_FOLDER,
  ICON_LINK,
  ICON_NEW_FOLDER,
  ICON_QUOTA,
  ICON_SCAN_FOLDER,
  ICON_SEARCH,
  ICON_SUCCESS,
  ICON_TORRENT,
]

describe('云下载本地图标', () => {
  it('全部包含可离线渲染的 SVG 数据', () => {
    expect(icons).toHaveLength(11)
    icons.forEach((icon) => {
      expect(icon).toMatchObject({ width: 24, height: 24 })
      expect(icon.body).toContain('<path')
      expect(icon.body).toContain('currentColor')
    })
  })

  it('不使用需要 Iconify API 加载的字符串名称', () => {
    icons.forEach(icon => expect(typeof icon).toBe('object'))
  })
})
