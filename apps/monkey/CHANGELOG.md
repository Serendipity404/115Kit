# @115kit/monkey

## 1.14.1

### Patch Changes

- 5c45656: 将用户脚本的下载和更新地址指向 Greasy Fork，安装后统一从 Greasy Fork 获取新版本。

## 1.14.0

- 项目更名为 115Kit，使用独立的脚本名称和命名空间。安装前请停用原来的 115Master，避免重复执行。
- 适配新版 115 文件列表与播放页，支持批量重命名预览、解散子目录前确认，以及磁力链接和 BT 云下载。
- 新增 Windows PotPlayer 辅助程序安装包，保留现有外部播放链接和协议。
- 发布可读的用户脚本，支持从 Greasy Fork 或 GitHub Release 安装和更新。

## 1.13.0

### Minor Changes

- Thanks [@WzLYVg387U](https://github.com/WzLYVg387U)! - feat(monkey/subtitle): add UTF-8 conversion support for subtitle loading

### Patch Changes

- Thanks [@WzLYVg387U](https://github.com/WzLYVg387U)! - fix(monkey/subtitle): subtitles uploaded via 115 may lose the sid

## 1.12.0

### Minor Changes

- Thanks [@WzLYVg387U](https://github.com/WzLYVg387U)! - feat(monkey/subtitle): prioritize built-in subtitles in the list

## 1.11.1

### Patch Changes

- fix(monkey/xplayer): the player's HUD display cannot switch between play and pause

## 1.11.0

### Minor Changes

- Thanks [@WzLYVg387U](https://github.com/WzLYVg387U)! - feat(monkey/playlist): add middle click support for items in breadcrumb and playlist

## 1.10.2

### Patch Changes

- fix(monkey): The playlist was not updated after refreshing the playback page following the movement of the file (#315)

## 1.10.1

### Patch Changes

- update descrition in package.json

## 1.10.0

### Minor Changes

- feat: add file operations for video page

### Patch Changes

- chore: migrate to monorepo structure with pnpm workspaces and Turbo

- fix: upgrade hls.js to v1.6.15 to resolve audio distortion issue

- fix: file move not working in production build

- fix: restore missing folder link feature (#298)

- refactor: migrate to @/ alias imports for better code consistency

- refactor: reorganize XPlayer control layer with ControlButtonGroup component
