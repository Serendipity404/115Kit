import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const potPlayerFeatureSource = readFileSync(
  new URL('../features/potPlayer.ts', import.meta.url),
  'utf8',
)
const adapterSource = readFileSync(
  new URL('../FileListAdapter.ts', import.meta.url),
  'utf8',
)
const legacyMenuSource = readFileSync(
  new URL('../../home/FileListMod/FileItemMod/extMenu.ts', import.meta.url),
  'utf8',
)
const legacyClickSource = readFileSync(
  new URL('../../home/FileListMod/FileItemMod/clickPlay.ts', import.meta.url),
  'utf8',
)

describe('potPlayer 文件列表接入', () => {
  it('新版功能仅处理 Windows 视频并注册悬浮入口', () => {
    expect(potPlayerFeatureSource).toContain('!isWindows')
    expect(potPlayerFeatureSource).toContain('!info.isVideo')
    expect(potPlayerFeatureSource).toContain(`wrapper.dataset.menuAction = 'potplayer_play'`)
    expect(potPlayerFeatureSource).toContain(`player: 'potplayer'`)
  })

  it('新版适配器注册 PotPlayer 功能并监听虚拟行复用', () => {
    expect(adapterSource).toContain('new PotPlayerFeature()')
    expect(adapterSource).toContain(`attributeFilter: ['data-file-id']`)
    expect(adapterSource).toContain('this.reapplyItem(item)')
  })

  it('旧版悬浮菜单与默认点击均接入统一播放器分发', () => {
    expect(legacyMenuSource).toContain(`class: 'potplayer-player'`)
    expect(legacyMenuSource).toContain(`player: 'potplayer'`)
    expect(legacyClickSource).toContain('getDefaultVideoPlayer()')
    expect(legacyClickSource).toContain('handleDoubleClick')
    expect(legacyClickSource).not.toContain('.bind(this)')
  })
})
