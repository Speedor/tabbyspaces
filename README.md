# TabbySpaces

[Tabby](https://tabby.sh) 的可视化工作区编辑器。无需改动配置文件即可创建分屏布局的终端工作区。

## 功能特性

- **可视化分屏编辑器** - 内联设计布局，不用弹窗。支持水平/垂直分割、任意深度嵌套
- **布局工具栏** - 选中窗格后，用工具栏按钮分割、添加相邻窗格或删除
- **逐窗格配置** - 为每个窗格设置 profile、工作目录和启动命令
- **一键启动** - 从工具栏下拉菜单即时打开工作区
- **任意 Shell** - 支持 Bash、Zsh、PowerShell、Nushell、cmd、WSL 以及 Tabby 支持的所有 Shell

## 关于本项目

本项目是 Igor Halilovic 的 [tabbyspaces](https://github.com/halilc4/tabbyspaces) 的 fork，以新的包名发布。原插件由 [Claude Code](https://claude.ai/code) 构建。

## 安装

**通过 Tabby 插件管理器：**
设置 > 插件 > 搜索 "tabbyspaces" > 安装

**手动安装：**
```bash
cd ~/.config/tabby/plugins  # Windows 下为 %APPDATA%\tabby\plugins
npm install tabby-tabbyspaces-zh
```

安装后重启 Tabby。

## 快速上手

1. **打开设置** - 设置 > TabbySpaces
2. **创建工作区** - 点击 "New Workspace"，命名
3. **设计布局** - 点击窗格选中它，用工具栏分割（水平/垂直）
4. **配置窗格** - 点击窗格（或使用右键菜单）设置 profile、cwd、启动命令
5. **保存并启动** - 保存更改，点击 "Open" 或使用工具栏下拉菜单

## 路线图

- 快速切换工作区的快捷键
- 窗格预设（保存常用配置，快速添加）
- 在编辑器中调整窗格大小（调整分割比例）
- 拖拽窗格（通过拖动重新组织布局）

## 技术栈

- Angular 15（Tabby 的框架）
- TypeScript 4.9
- Webpack 5
- Pug 模板、SCSS 样式

## 社区

- [Discussions](https://github.com/hucc1995/tabbyspaces/discussions) - 提问、想法、展示你的配置
- [Issues](https://github.com/hucc1995/tabbyspaces/issues) - Bug 报告

## 贡献

欢迎 PR！环境搭建见 [CONTRIBUTING.md](CONTRIBUTING.md)。

所有 PR 提交到 `main`。CI 会自动检查构建。

## 许可证

MIT
