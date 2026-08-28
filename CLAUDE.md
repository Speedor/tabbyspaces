# TabbySpaces

Tabby 的可视化分屏布局工作区编辑器。

## Git 工作流

所有工作直接在 `main` 分支上进行。

```bash
# 修改代码
git commit

# 发布流程
git tag v0.x.0
git push origin main
git push --tags
```

## 技术栈

- **框架**: Angular 15（Tabby 使用 Angular 15）
- **语言**: TypeScript 4.9
- **模板**: Pug (.pug)
- **样式**: SCSS
- **构建**: Webpack 5

## 目录结构

```
src/
├── index.ts                 # NgModule 入口
├── build-config.ts          # 构建时常量（CONFIG_KEY、DISPLAY_NAME）
├── models/                  # TypeScript 接口
│   └── workspace.model.ts
├── services/                # 业务逻辑
│   ├── workspaceEditor.service.ts
│   └── startupCommand.service.ts
├── providers/               # Tabby 配置/设置/工具栏 providers
│   ├── config.provider.ts
│   ├── settings.provider.ts
│   └── toolbar.provider.ts
├── styles/                  # 共享 SCSS（模块化 DRY）
│   ├── _variables.scss      # 间距、圆角、颜色、z-index
│   └── _mixins.scss         # 可复用模式
└── components/              # Angular 组件（.ts、.pug、.scss）
    ├── workspaceList        # 设置主界面
    ├── workspaceEditor      # 单个工作区编辑器
    ├── paneEditor           # 窗格配置
    └── splitPreview         # 可视化分屏预览
```

## 样式

模块化 DRY SCSS 架构。所有组件通过 `@use '../styles/index' as *;` 加载共享样式。

- **变量**: `$spacing-*`、`$radius-*`、`$color-*`、`$z-*`、`$transition-*`
- **Mixins**: 布局、表单、卡片和按钮模式。可用 mixin 见 `src/styles/_mixins.scss`。
- **主题**: 使用 Tabby 的 `--theme-*` CSS 变量

详情见 `docs/DESIGN.md`。

## 构建

```bash
npm install            # .npmrc 中有 legacy-peer-deps=true
npm run build          # 生产构建 → dist/
npm run watch          # 监听模式 - 文件变更时重新构建 dist/
```

调试：在 Tabby 中按 `Ctrl+Shift+I` 打开 DevTools。

## Tabby 插件模式

### package.json（必需）
```json
{
  "keywords": ["tabby", "tabby-plugin"],
  "main": "dist/index.js",
  "tabbyPlugin": {
    "name": "tabbyspaces",
    "displayName": "TabbySpaces",
    "description": "Workspaces for Tabby - Visual split-layout workspace editor"
  }
}
```

### Config Provider
```typescript
@Injectable()
export class MyConfigProvider extends ConfigProvider {
  defaults = { myPlugin: { setting: 'value' } }
}
```

### Settings Tab Provider
```typescript
@Injectable()
export class MySettingsProvider extends SettingsTabProvider {
  id = 'my-plugin'
  icon = 'cog'
  title = 'My Plugin'
  getComponentType() { return MySettingsComponent }
}
```

### 模块注册
```typescript
@NgModule({
  providers: [
    { provide: ConfigProvider, useClass: MyConfigProvider, multi: true },
    { provide: SettingsTabProvider, useClass: MySettingsProvider, multi: true },
  ],
})
export default class MyModule {}
```

## 数据模型

- `Workspace` - 主对象，包含 name、icon、color、根分割节点
- `WorkspaceSplit` - 递归结构，包含 orientation、ratios、children
- `WorkspacePane` - 叶子节点，包含 profileId（引用现有 Tabby profile）、cwd、startupCommand、title

### Workspace 字段
| 字段 | 类型 | 说明 |
|-------|------|-------------|
| `id` | string | UUID |
| `name` | string | 显示名称 |
| `icon` | string | FontAwesome 图标名（不带 fa- 前缀） |
| `color` | string | 十六进制颜色 |
| `root` | WorkspaceSplit | 根分割节点 |

## 架构

### 存储
插件将工作区存储在 `config.store.tabbyspaces.workspaces`。不会在 `config.store.profiles` 中生成任何 profile。

### 打开工作区
1. 从工作区模型生成临时 `split-layout` 恢复令牌（包含 `options.cwd`）
2. 通过 `ProfilesService.openNewTabForProfile()` 打开
3. `StartupCommandService` 监听 `tabOpened$` 事件
4. 通过窗格 ID 匹配终端标签页（经 `tabCustomTitle` 传递）
5. 通过 `sendInput()` 发送启动命令（如果定义了）

### CWD 处理
CWD 通过恢复令牌中的原生 `options.cwd` 设置。Shell 直接在目标目录中启动，没有可见的 `cd` 命令。

### Profile 支持
插件同时支持用户自定义 profile（`type: 'local'`）和内置 Shell（`type: 'local:cmd'`、`'local:powershell'`、`'local:wsl'` 等）。Profile 查找分两步：
1. 先检查 `config.store.profiles` 中的用户 profile
2. 回退到 `profilesService.getProfiles()` 缓存的 profile（包含内置 Shell）

### 迁移
`cleanupOrphanedProfiles()` 清理旧版本插件遗留的 profile（前缀 `split-layout:tabbyspaces:`）。

## 参考资料

- tabby-workspace-manager: https://github.com/composer404/tabby-workspace-manager
- tabby-clippy: https://github.com/Eugeny/tabby-clippy
- Tabby 文档: https://docs.tabby.sh/

## 安装

### 插件目录位置
```
Windows:  %APPDATA%\tabby\plugins
macOS:    ~/Library/Application Support/tabby/plugins
Linux:    ~/.config/tabby/plugins
```

### 安装
```bash
# 通过 Tabby 插件管理器（设置 → 插件 → 搜索 "tabbyspaces"）
# 或通过 npm：
cd <plugins-folder>
npm install tabby-tabbyspaces-zh
```

### 卸载
```bash
# 通过 Tabby 插件管理器
# 或通过 npm：
cd <plugins-folder>
npm uninstall tabby-tabbyspaces-zh
```

## 开发

### 本地安装（一次）
```bash
npm run build
cd <plugins-folder>   # 位置见"安装"一节
npm install "<仓库路径>/dist"
# 重启 Tabby
```

### 工作流
```bash
npm run build     # 重新构建
npm run watch     # 监听模式 - 文件变更时重新构建 dist/
# 每次重新构建后重启 Tabby
```

npm 会为本地包创建符号链接，所以每次构建立即生效。

注意：从 `dist/` 安装会替换 npm registry 上的版本。要切回已发布版本，在插件目录运行 `npm install tabby-tabbyspaces-zh`。

## Angular 变更检测

**关键**：不要在接收被 mutate（原地修改）对象的组件上使用 `OnPush` 策略。

### 规则
- 如果父组件 mutate 对象而不是创建新引用，**不要使用 `OnPush`**
- Angular 默认策略会自动检测所有变更
- `OnPush` 只适用于只发出事件、没有本地状态的叶子组件

### 原因
- `OnPush` 只在 `@Input` 引用变化时刷新视图
- 对象 mutation（如 `workspace.root.children.push()`）不会改变引用
- 没有新引用，Angular 就不知道需要重新渲染

### 本项目中的组件
- `workspaceEditor` - **默认 CD**（会 mutate workspace）
- `workspaceList` - **默认 CD**（异步操作使用 `detectChanges()`）
- `splitPreview` - **默认 CD**（接收被 mutate 的对象）
- `paneEditor` - 可以用 `OnPush`（只发出事件，没有 mutation）

## 已知问题

### config.yaml 中的 YAML 转义序列
如果 Tabby 配置中的基础 profile 使用了双引号字符串且转义序列有误（如 `\t` 而不是 `\\t`），Shell 检测会失败，CWD 命令可能无法正常工作。

```yaml
# 错误 - \t 会变成 TAB 字符
command: "C:\\Users\\...\\Program\ts\\nu\\bin\\nu.exe"

# 正确 - 不加引号
command: C:\Users\...\Programs\nu\bin\nu.exe
```
