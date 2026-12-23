# 贡献指南

感谢你对 115Kit 的关注！欢迎提交 Issue 和 Pull Request。

## 环境要求

| 要求         | 版本                          | 说明                 |
| ------------ | ----------------------------- | -------------------- |
| Node.js      | >= 20.12                      | 运行时环境           |
| pnpm         | >= 9.15.9                     | 包管理器（强制使用） |
| Tampermonkey | >= 5.3.3                      | 用户脚本管理器       |
| Browser      | Chrome 130+ 或 115Browser 35+ | 目标浏览器           |

## 快速开始

```bash
# 安装依赖（必须使用 pnpm）
pnpm install

# 启动开发环境（热重载）
pnpm dev

# 构建
pnpm build
```

## 常用命令

```bash
pnpm type-check       # TypeScript 类型检查
pnpm lint             # ESLint 检查
pnpm lint:fix         # ESLint 自动修复
pnpm test             # 运行测试
pnpm test:coverage    # 测试覆盖率报告
pnpm analyze          # 构建分析
```

## 版本管理

本项目使用 [Changesets](https://github.com/changesets/changesets) 管理版本和 CHANGELOG。

### 工作流

1. 开发完功能或修复后，运行：

   ```bash
   pnpm changeset
   ```

2. 按提示选择受影响的包（`@115kit/monkey`、`@115kit/shared`）

3. 选择版本类型：
   - `patch` — Bug 修复
   - `minor` — 新功能
   - `major` — 破坏性变更

4. 填写变更描述，会在 `.changeset/` 下生成一个 markdown 文件

5. **将生成的 changeset 文件与代码一起提交**

### GitHub 发布

在 `master` 分支的 Actions 页面手动运行 [Release](.github/workflows/release.yml)。工作流会应用待发布的 Changesets，提交版本变更，推送标签并发布用户脚本、更新文件和 PotPlayer 安装包。

Greasy Fork 通过 GitHub 的 `release` 事件同步[最新发布的 115kit.user.js](https://github.com/Serendipity404/115Kit/releases/latest/download/115kit.user.js)。发布时需要递增 `@version`，并保持附件文件名不变。普通推送不会触发脚本更新。构建产物中的 `@downloadURL` 和 `@updateURL` 指向 Greasy Fork，安装后由 Greasy Fork 检查更新。

本地运行 `pnpm build` 可生成手动安装的脚本。

## 提交 Pull Request

1. Fork 本仓库并创建分支
2. 完成开发和测试
3. 运行 `pnpm changeset` 添加变更记录
4. 确保 `pnpm type-check` 和 `pnpm lint` 通过
5. 提交 PR
