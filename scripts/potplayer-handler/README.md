# 115Master PotPlayer Handler

用于在 Windows 浏览器中处理 `master115-potplayer://` 链接，并将 115Master 获取到的原始视频交给 PotPlayer。

115 CDN 会校验下载链接请求使用的浏览器 User-Agent；直接把签名 URL 交给 PotPlayer 可能返回 HTTP 403，并显示“服务器已关闭或者地址错误”。新版 handler 会临时启动仅监听 `127.0.0.1` 的 HTTP Range 代理，由代理附加 115 API 返回的鉴权信息，再把本地地址交给 PotPlayer。

## 环境

- Windows 10/11
- Windows PowerShell 5.1 与 .NET Framework 4.8
- PotPlayer（64 位或 32 位）
- Chrome、115Browser 等 Chromium 浏览器

## 安装或升级

> 更新 115Master 用户脚本后必须重新运行最新版 handler 的 `Install.cmd`。旧版 handler 会忽略新增的 User-Agent 元数据，仍可能只能打开 PotPlayer 而无法播放。

1. 从 [最新发布页](https://github.com/Serendipity404/115Master/releases/latest) 下载并解压 `115master-potplayer-handler.zip`。如果发布页没有此附件（如 v1.13.0），请下载并解压 [master 分支源码](https://github.com/Serendipity404/115Master/archive/refs/heads/master.zip)。
2. 双击 `scripts\potplayer-handler\Install.cmd`。
3. 安装器会依次尝试：
   - Windows `App Paths` 注册信息；
   - PotPlayer 常见安装目录；
   - Scoop 常见目录。
4. 找到 PotPlayer 后输入 `Y` 确认；需要使用其他安装位置时输入 `N`，然后在文件选择器中选择 `PotPlayerMini64.exe` 或 `PotPlayerMini.exe`。

安装器会用 Windows PowerShell 5.1 将随包提供的 C# helper 编译为版本化 EXE，并写入：

```text
%LOCALAPPDATA%\115Master\PotPlayerHandler
```

协议和设置仅写入当前用户的 HKCU 注册表，不需要管理员权限。重复运行安装器会先编译新版本并原子切换协议注册；正在播放占用的旧 helper 会保留到下一次安装或手动清理。

## 指定自定义路径

可在命令提示符中直接传入 PotPlayer 路径：

```bat
Install.cmd "D:\Apps\PotPlayer\PotPlayerMini64.exe"
```

也可以强制打开文件选择器：

```bat
Install.cmd -Choose
```

重新运行安装器即可更新 handler 或修改 PotPlayer 路径。

## 使用

1. 安装或更新 115Master 用户脚本。
2. 按上方步骤安装或更新 PotPlayer handler。
3. 打开 115 新版或旧版文件列表。
4. 将鼠标悬浮在视频文件上，点击 **PotPlayer**。
5. 若浏览器没有自动调起外部协议，在页面提示中再次点击 **打开 PotPlayer**。
6. 浏览器首次调用外部协议时，选择允许打开 `115Master PotPlayer Handler`。
7. 也可通过页面顶部的 **默认播放器** 菜单把文件点击行为设为 PotPlayer、115 原生或 115Master。

每次播放使用一条有时效的 115 原始直链和一个随机本地 URL。代理支持 PotPlayer 的 GET、HEAD、单 Range 和并发拖动请求；没有活动请求 30 分钟或运行达到 12 小时后自动退出。PotPlayer 为单实例程序时，启动进程退出不代表播放结束，因此清理以代理活动时间为准。

## 网络与防火墙

- 代理仅绑定 `127.0.0.1` 的随机端口，不监听局域网或公网地址。
- 每次启动生成随机 128-bit 路径令牌，非该路径的请求会被拒绝。
- Windows 防火墙通常不会为仅回环监听弹出公网访问授权；若安全软件询问，请仅允许本机/专用网络，不需要开放入站公网端口。
- 上游仅允许 115 相关 HTTPS/CDN 域名，并拒绝解析到回环、私网、链路本地或保留 IP 的目标。

## 卸载

双击：

```text
Uninstall.cmd
```

卸载器会先删除 `master115-potplayer://` 当前用户协议和已保存设置，再清理 `%LOCALAPPDATA%` 下的 helper。若有播放中的 helper 仍占用 EXE，卸载器会报告残留目录；关闭 PotPlayer 后可手动删除该目录。

## 故障排查

### 点击后没有反应

- 确认已运行最新版 `Install.cmd`。
- 浏览器弹出外部协议确认时选择“允许”。
- 重新运行安装器并确认 PotPlayer 路径。
- 企业浏览器策略可能会禁止外部协议。

### PotPlayer 已打开但提示服务器已关闭或地址错误

- 必须重新安装最新版 handler；只更新 userscript 不会替换已复制/编译的 Windows helper。
- 返回 115 文件列表重新点击，避免使用已过期直链。
- 确认当前 115 登录状态有效。
- 临时将默认播放器切回 115 原生或 115Master。

### handler 提示链接被拒绝或已过期

代理启动前会发起一个 `bytes=0-0` 探测。HTTP 401/403、未知 CDN 域名、私网目标或过期签名都会被拒绝，且错误框不会显示完整 URL 或 Cookie。请回到文件列表重新获取链接；持续失败时请报告提示文字和 CDN 主机名，不要公开完整链接。

### 安装器提示编译失败

- 确认使用系统自带的 Windows PowerShell 5.1，而不是裁剪版 PowerShell 环境。
- 确认 Windows 已启用 .NET Framework 4.8。
- 解压完整 ZIP，确保 `Install.ps1` 与 `PotPlayerProxy.cs` 位于同一目录。

### 安装器提示路径无效

安装器只接受文件名为 `PotPlayerMini64.exe` 或 `PotPlayerMini.exe` 的现有文件。使用 `Install.cmd -Choose` 重新选择。

## 安全与隐私说明

- 使用项目专属协议，不覆盖第三方 `potplayer://` 注册。
- 新版协议仍保留 URL-only 字段以兼容旧 userscript，并新增版本化 User-Agent/可选 Cookie 元数据。
- URL、User-Agent 和 Cookie 通过 Base64URL 编码避免分隔符破坏，但 Base64URL **不是加密**；协议 URI 会短暂存在于当前用户可查看的进程命令行。若未来要求命令行级保密，需要改为常驻进程和独立 IPC。
- helper 只接受绝对 HTTP(S) 地址、受限 header 字符和白名单 115 域名；带 Cookie 时必须使用 HTTPS。
- 上游 URL、Cookie 和随机令牌不会写入日志，也不会出现在页面 toast 或错误框中。
- helper 直接启动 PotPlayer，不经过 `cmd /c`、`Invoke-Expression` 或 shell 字符串执行。
- 请勿把 115 原始直链或协议 URI 复制到公开位置；它们可能包含短期访问凭据。
