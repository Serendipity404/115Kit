import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const folderPickerSource = readFileSync(
  new URL('../components/FolderPicker.vue', import.meta.url),
  'utf8',
)
const dialogSource = readFileSync(new URL('../index.vue', import.meta.url), 'utf8')
const torrentSelectorSource = readFileSync(
  new URL('../components/TorrentSelector.vue', import.meta.url),
  'utf8',
)

describe('云下载目录选择器新建文件夹契约', () => {
  it('创建成功后使用服务端目录 ID 自动进入，但不自动确认', () => {
    expect(folderPickerSource).toContain('createCloudDownloadDirectory(')
    expect(folderPickerSource).toContain('await load(created.cid')
    expect(folderPickerSource).not.toContain('emit(\'confirm\', created')
  })

  it('提供内联输入、Enter 提交、Escape 取消与输入事件隔离', () => {
    expect(folderPickerSource).toContain('@submit.prevent="createFolder"')
    expect(folderPickerSource).toContain('@keydown="handleCreateKeydown"')
    expect(folderPickerSource).toContain('event.key === \'Escape\'')
    expect(folderPickerSource).toContain('event.isComposing')
    expect(folderPickerSource).toContain('@paste.stop')
  })

  it('创建期间锁定关闭、导航、取消和确认操作', () => {
    expect(folderPickerSource).toContain(':disabled="createSubmitting" @click="cancelPicker"')
    expect(folderPickerSource).toContain(':disabled="createSubmitting" @click="navigate(directory.cid)"')
    expect(folderPickerSource).toContain(':disabled="loading || createSubmitting || !!loadError || !current"')
  })

  it('普通链接与 BT 选择目录均复用 FolderPicker', () => {
    expect(dialogSource).toContain('<FolderPicker')
    expect(torrentSelectorSource).toContain('<FolderPicker')
  })
})
