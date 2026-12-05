# 115Master

适用于 115 网盘的用户脚本，增强文件管理、离线任务和视频播放体验。

## 功能

**播放器:**

- Ultra 画质
- 视频缩略图
- 在线字幕
- [IINA](https://iina.io/) 播放
- 画中画
- 播放列表
- 自定义快捷键
- 视频色彩调整

**文件列表:**

- 视频封面
- 标题显示路径
- 返回目录按钮
- 记忆滚动位置
- 离线任务免刷新重定向
- 文件下载（仅支持单文件）
- 文件夹鼠标中键新标签页打开
- 视频悬浮操作栏使用 PotPlayer 播放原始文件（Windows）
- 默认播放器可选 PotPlayer、115 原生或 115Master

**Magnet:**

支持从网页上的 Magnet 链接唤起离线任务。

## 安装

1. 使用 `Chrome 130+` 或 `115Browser 35+` 浏览器。

2. 安装 [Tampermonkey v5.3.3+](https://www.tampermonkey.net/)、[Violentmonkey](https://violentmonkey.github.io/) 或 [ScriptCat](https://github.com/scriptscat/scriptcat/blob/main/README_zh-CN.md#-%E5%AE%89%E8%A3%85%E6%89%A9%E5%B1%95)。

3. 开启 [浏览器扩展开发者模式](https://www.tampermonkey.net/faq.php#Q209)。

4. 从本仓库的 [Releases](../../releases) 下载 `115master.user.js`，在脚本管理器中导入。也可以按 [贡献指南](CONTRIBUTING.md) 本地构建后导入 `apps/monkey/dist/115master.user.js`。

### PotPlayer 播放（可选）

Windows 用户如需从文件列表调起 PotPlayer：

1. 从同一 [Release](../../releases) 下载并解压 `115master-potplayer-handler.zip`。
2. 运行其中的 `Install.cmd`；安装器支持自动探测和自定义 PotPlayer 安装路径，无需管理员权限。每次更新用户脚本后也请重新运行同一 Release 中的安装器，以同步 Windows helper。
3. 在 115 文件列表悬浮视频并点击 **PotPlayer**，或在顶部菜单将其设为默认播放器；若浏览器未自动调起协议，请在页面提示中再次点击 **打开 PotPlayer**。

handler 会启动一个仅监听 `127.0.0.1` 的临时 Range 代理，将浏览器 User-Agent 和 115 API 返回的可选 Cookie 安全地附加到 CDN 请求；代理空闲后自动退出。详细的安装、升级、网络边界、卸载和故障排查说明见 [`scripts/potplayer-handler/README.md`](scripts/potplayer-handler/README.md)。

## 开放功能

支持其他插件或应用通过 URL 唤起 115Master 的播放器

**示例:**

`https://115.com/web/lixian/master/video/?pick_code=${pick_code}`

**参数:**

| Query     | Required | Description |
| --------- | -------- | ----------- |
| pick_code | 是       | 文件提取码  |

## 问题反馈

请在本仓库的 [Issues](../../issues) 提交问题，并附上浏览器、脚本管理器、脚本版本和复现步骤。

## 贡献

欢迎贡献代码！请查阅 [CONTRIBUTING.md](CONTRIBUTING.md) 了解开发环境搭建和工作流程。

## 鸣谢

[@zhaohappy](https://github.com/zhaohappy) 提供了 [AvPlayer](https://zhaohappy.github.io/libmedia/docs/guide/player)

## 许可证

新增内容以 [ISC](LICENSE) 授权。沿用的上游代码继续适用 [MIT 许可证及原版权声明](LICENSES/MIT.txt)。随脚本打包的第三方组件适用各自的许可，源码来源和替换构建方法见 [第三方声明](LICENSES/third-party/NOTICE.txt)。

## 免责声明

使用者应遵守适用法律及所用服务的条款，并对自己的使用行为负责。许可范围和担保条款见上方许可证。
