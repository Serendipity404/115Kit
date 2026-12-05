# @115master/monkey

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
