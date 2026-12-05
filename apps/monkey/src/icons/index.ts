import type { IconifyIcon } from 'iconify-icon'

// 收藏
export const ICON_STAR_FILL = 'material-symbols:favorite'
// 未收藏
export const ICON_STAR = 'material-symbols:favorite-outline'
// 复制
export const ICON_COPY = 'solar:copy-bold-duotone'
// error
export const ICON_ERROR = 'line-md:alert-circle-twotone-loop'
// 空状态
export const ICON_EMPTY = 'heroicons:inbox'
// 播放列表
export const ICON_PLAYLIST = 'material-symbols:playlist-play-rounded'
// 关闭/收起
export const ICON_CLOSE = 'material-symbols:close-rounded'
// right
export const ICON_RIGHT = 'bytesize:chevron-right'
// left
export const ICON_LEFT = 'bytesize:chevron-left'
// 移动文件
export const ICON_DRIVE_FILE_MOVE = 'material-symbols:drive-file-move-outline'
// 刷新文件列表
export const ICON_REFRESH = 'material-symbols:refresh-rounded'
// 批量重命名
export const ICON_BATCH_RENAME = 'material-symbols:drive-file-rename-outline-rounded'
// 文件夹
export const ICON_FOLDER = 'material-symbols:folder-rounded'
// 文件
export const ICON_FILE = 'material-symbols:insert-drive-file-outline-rounded'
// 解散子目录
export const ICON_DISSOLVE = 'material-symbols:folder-open-outline-rounded'
// 保留
export const ICON_KEEP = 'material-symbols:inventory-2-outline-rounded'
// 删除目录
export const ICON_DELETE_FOLDER = 'material-symbols:folder-delete-outline-rounded'
// 冲突警告
export const ICON_CONFLICT = 'material-symbols:warning-outline-rounded'
// 成功状态
export const ICON_SUCCESS = 'material-symbols:check-circle-outline-rounded'
// 扫描目录
export const ICON_SCAN_FOLDER = 'material-symbols:folder-search-outline-rounded'
// 规则设置
export const ICON_RULES = 'material-symbols:tune-rounded'
// 重命名预览
export const ICON_PREVIEW = 'material-symbols:preview-outline-rounded'
// 搜索
export const ICON_SEARCH = 'material-symbols:search-rounded'
// 云下载
export const ICON_CLOUD_DOWNLOAD = 'material-symbols:cloud-download-outline-rounded'
// 下载链接
export const ICON_LINK = 'material-symbols:link-rounded'
// BT 种子
export const ICON_TORRENT = 'material-symbols:upload-file-outline-rounded'
// 配额
export const ICON_QUOTA = 'material-symbols:data-usage-rounded'
/** 本地注册，避免 Iconify API 在页面环境中不可用时图标留白 */
export const ICON_REFRESH_DATA = {
  width: 24,
  height: 24,
  body: '<path fill="currentColor" d="M12 20q-3.35 0-5.675-2.325T4 12t2.325-5.675T12 4q1.725 0 3.3.712T18 6.75V5q0-.425.288-.712T19 4t.713.288T20 5v5q0 .425-.288.713T19 11h-5q-.425 0-.712-.288T13 10t.288-.712T14 9h3.2q-.8-1.4-2.187-2.2T12 6Q9.5 6 7.75 7.75T6 12t1.75 4.25T12 18q1.7 0 3.113-.862t2.187-2.313q.2-.35.563-.487t.737-.013q.4.125.575.525t-.025.75q-1.025 2-2.925 3.2T12 20"/>',
} satisfies IconifyIcon
