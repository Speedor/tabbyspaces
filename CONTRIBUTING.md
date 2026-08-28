# 贡献指南

想给 Angular 项目做贡献？佩服。

## 开始之前

阅读 [CLAUDE.md](CLAUDE.md)。里面有技术背景：数据模型、Tabby 插件模式、已知问题。

## 环境搭建

```bash
git clone https://github.com/hucc1995/tabbyspaces.git
cd tabbyspaces
npm install
npm run build
```

在 Tabby 中安装本地构建：
```bash
cd %APPDATA%\tabby\plugins   # Windows
cd ~/.config/tabby/plugins    # Linux
cd ~/Library/Application\ Support/tabby/plugins  # macOS

npm install "<仓库路径>/dist"
```

重启 Tabby。在设置中应该能看到 "TabbySpaces"。

## 开发工作流

```bash
npm run build   # 重新构建
# 重启 Tabby 查看变更
```

不支持热重载。Tabby 对插件不提供此功能。每次构建后需要重启。

## 需要的帮助

- Bug 修复（查看 Issues）
- UX 改进
- 更好的分屏布局操作
- 拖拽支持
- 工作区导入/导出

## Pull Request

1. Fork 本仓库
2. 创建分支（`git checkout -b fix/thing`）
3. 修改代码
4. 在 Tabby 中手动测试
5. 提交 PR **到 `main`**

CI 会检查代码能否构建。

没有严格的 commit message 格式。说清楚改了什么、为什么改就行。

## 代码风格

- TypeScript，强类型
- 非必要不用 `any`
- 保持简单 - 这不是企业级软件

## 有问题？

提一个 issue。别想太多。
