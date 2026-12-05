/**
 * 选中项提取工具（新旧版通用）
 * @description
 * - 新版页面：.file-list-item[data-file-id] + input[type=checkbox]:checked
 *   目录判定：行内含 img[src*="folder"]；id 即目录 cid / 文件 fid
 * - 旧版页面：.list-contents li.selected + input[type=checkbox]:checked（value 即 id）
 *   目录判定：行内含文件夹图标（img[src*="folder"] / .ico-dir 等）
 */

/** 选中项 */
export interface SelectedItem {
  /** 目录 cid 或文件 fid */
  id: string
  /** 名称 */
  name: string
  /** 是否目录 */
  isFolder: boolean
}

/** 是否新版页面（/storage/*） */
function isNewPage(): boolean {
  return location.pathname.startsWith('/storage/')
}

/** 新版页面选中项 */
function getNewPageSelected(): SelectedItem[] {
  const items: SelectedItem[] = []
  document
    .querySelectorAll<HTMLElement>('.file-list-item[data-file-id]')
    .forEach((el) => {
      const cb = el.querySelector<HTMLInputElement>('input[type=checkbox]')
      if (!cb?.checked) {
        return
      }
      const id = el.getAttribute('data-file-id')
      if (!id) {
        return
      }
      const nameEl = el.querySelector('[class*=name]')
      items.push({
        id,
        name: nameEl?.textContent?.trim() || el.textContent?.trim() || '',
        isFolder: !!el.querySelector('img[src*="folder"]'),
      })
    })
  return items
}

/** 旧版页面选中项 */
function getOldPageSelected(): SelectedItem[] {
  const items: SelectedItem[] = []
  document
    .querySelectorAll<HTMLElement>('.list-contents li.selected')
    .forEach((el) => {
      const cb = el.querySelector<HTMLInputElement>('input[type=checkbox]')
      const id = cb?.value
      if (!cb?.checked || !id) {
        return
      }
      items.push({
        id,
        name: el.textContent?.trim().replace(/\s+/g, ' ') || '',
        // 旧版目录行：i.file-type.tp-folder（含变体 tp-folder-offline/tp-folder-shared 等）；
        // 文件行为 tp-mp4/tp-jpg 等，不含 tp-folder
        isFolder: (el.querySelector('.file-type')?.className ?? '').includes('tp-folder')
          || !!el.querySelector('[class*="folder"]'),
      })
    })
  return items
}

/**
 * 获取当前页面选中的文件列表项
 */
export function getSelectedItems(): SelectedItem[] {
  if (isNewPage()) {
    return getNewPageSelected()
  }
  return getOldPageSelected()
}
