<div align="center">

<img src=".github/assets/115kit.svg" width="88" height="88" alt="">

# 115Kit

**115 网盘网页版增强脚本**

在文件列表里批量改名、清理目录，用磁力链接或 BT 种子创建云下载任务，播放原画视频时自动匹配字幕。

[**从 Greasy Fork 安装**](https://greasyfork.org/zh-CN/scripts/612470-115kit) · [下载用户脚本](https://github.com/Serendipity404/115Kit/releases/latest/download/115kit.user.js) · [安装指南](#快速安装) · [版本发布](https://github.com/Serendipity404/115Kit/releases) · [问题反馈](https://github.com/Serendipity404/115Kit/issues)

本版由 [@Serendipity404](https://github.com/Serendipity404) 维护，基于 [@cbingb666 的 115Master](https://github.com/cbingb666/115master) 开发。

</div>

## 快速安装

1. 使用 **Chrome 130+** 或 **115 浏览器 35+**，安装 [Tampermonkey 5.3.3+](https://www.tampermonkey.net/)、[Violentmonkey](https://violentmonkey.github.io/) 或 [ScriptCat](https://scriptcat.org/)，任选其一。
2. 在浏览器的扩展程序详情中开启「允许用户脚本」。如果没有这个选项，按[脚本管理器的说明](https://www.tampermonkey.net/faq.php#Q209)开启开发者模式。
3. 从 [Greasy Fork](https://greasyfork.org/zh-CN/scripts/612470-115kit) 或[下载 115kit.user.js](https://github.com/Serendipity404/115Kit/releases/latest/download/115kit.user.js)，在脚本管理器中确认安装。安装后通过 Greasy Fork 检查更新。
4. 登录 [115 网盘](https://115.com/)，刷新文件列表。看到 **云下载** 和 **默认：115Kit** 后，就可以开始使用了。

> 115Kit 与 115Master 是两个独立脚本。如果已安装 115Master，请先停用旧脚本，避免同一页面出现两套按钮。脚本管理器中的旧设置不会自动迁移。

## 文件整理

在新版文件列表中，可以直接使用顶部工具栏。只想处理部分文件时，先勾选目标，再展开 **工具** 菜单。

| 功能           | 用法                                                                                                       |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| **批量重命名** | 用文字或正则表达式替换文件名，添加前后缀或连续编号。预览新旧名称，检查重名冲突后再执行。                   |
| **清理文件**   | 按扩展名、关键词和大小上限筛选文件，也可以按关键词匹配文件夹。点击 **查询匹配** 查看清单，再决定是否删除。 |
| **解散子目录** | 将深层文件汇总到各个选中的文件夹，或全部移到当前目录。执行前可核对哪些文件会移动、哪些目录会在清空后删除。 |
| **目录导航**   | 在标签页标题查看当前路径，用鼠标中键在新标签页打开文件夹。点击 **返回目录** 回到上一级并恢复滚动位置。     |
| **预览与下载** | 开启 **缩略图** 查看视频封面。将鼠标移到文件上，点击 **下载** 即可下载单个文件。                           |

> [!TIP]
> 想给一季视频统一编号？先勾选视频，再点 **工具 → 批量重命名**。未勾选时，重命名范围包括当前目录下的全部文件和文件夹。

## 云下载

在新版或旧版文件列表点击 **云下载**，可以选择当前目录、最近使用的目录，或另选保存位置。

- **批量添加链接** 支持 HTTP、HTTPS、FTP、Magnet 和 ed2k。每行一条，单次最多 100 条。提交前可检查无效链接，提交后可单独重试失败项。
- 创建 **BT 任务** 时，选择 `.torrent` 文件，勾选要下载的内容，设置保存目录和子目录名称。
- 允许浏览器使用 115 处理 `magnet:` 链接后，点击网页上的 **磁力链接** 即可打开云下载窗口。

## 视频播放

点击文件列表顶部的 **默认：115Kit**，可在 **115Kit** 和 **115 原生** 之间切换。Windows 用户还可以将 **PotPlayer** 设为默认播放器。

- 选择 **Ultra** 播放原始文件，或切换到 115 提供的转码清晰度。可通过进度条缩略图定位画面，也可从上次的进度继续播放。
- **字幕** 列表优先显示 115 内置字幕，也提供已上传的字幕和在线匹配结果。播放器会记住每个视频的字幕选择。
- **播放控制** 支持播放列表、长按倍速、画中画、自定义快捷键、色彩调整和画面旋转。
- **macOS** 用户安装 [IINA](https://iina.io/) 后，可点击 115Kit 播放页右上角的 **IINA 播放** 按钮。

### 在 Windows 上使用 PotPlayer

1. 安装 PotPlayer，再下载并解压 [115kit-potplayer-handler.zip](https://github.com/Serendipity404/115Kit/releases/latest/download/115kit-potplayer-handler.zip)。
2. 打开 `scripts/potplayer-handler`，双击 `Install.cmd`，按提示确认 PotPlayer 路径。安装只对当前用户生效，无需管理员权限。
3. 将鼠标移到视频文件上，点击 **PotPlayer**，首次使用时允许浏览器打开外部应用。更新脚本后，请重新运行新版 `Install.cmd`。

播放时，辅助程序会启动仅监听 `127.0.0.1` 的临时代理，空闲后自动退出。详见 [PotPlayer 安装、卸载与故障排查](scripts/potplayer-handler/README.md)。

## 开发与反馈

其他应用可以用下方地址打开 115Kit 播放器。将 `PICK_CODE` 替换为当前登录账号有权访问的视频文件提取码。

```text
https://115.com/web/lixian/master/video/?pick_code=PICK_CODE
```

- [本地构建与贡献指南](CONTRIBUTING.md) · 构建产物为 `apps/monkey/dist/115kit.user.js`。
- [提交问题或功能建议](https://github.com/Serendipity404/115Kit/issues/new/choose) · 报告故障时请附上浏览器、脚本管理器和脚本版本，以及复现步骤。请隐去 Cookie、文件直链和个人信息。

## 作者与致谢

| 角色             | 作者与贡献                                                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 本版作者与维护者 | [@Serendipity404](https://github.com/Serendipity404) · 本仓库的开发、维护与版本发布                                                   |
| 上游原作者       | [@cbingb666](https://github.com/cbingb666) · [115Master 原项目](https://github.com/cbingb666/115master)                               |
| 功能贡献         | [@WzLYVg387U](https://github.com/WzLYVg387U) · 字幕编码转换、内置字幕排序和播放列表中键操作，详见[更新记录](apps/monkey/CHANGELOG.md) |
| 播放器组件       | [@zhaohappy](https://github.com/zhaohappy) · [libmedia AVPlayer](https://github.com/zhaohappy/libmedia)                               |

## 许可与使用说明

本版新增代码采用 [ISC 许可证](LICENSE)。沿用的上游代码保留 [MIT 许可证及原版权声明](LICENSES/MIT.txt)。随脚本分发的组件遵循各自的许可证，详见[第三方声明](LICENSES/third-party/NOTICE.txt)。

115Kit 是第三方用户脚本。在线字幕匹配可能向字幕服务发送文件名或搜索关键词。请遵守适用法律和相关服务条款，仅处理有权访问的内容。
