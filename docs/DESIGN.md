# 设计系统

TabbySpaces 使用模块化 DRY SCSS 架构。

## 结构

```
src/styles/
├── _index.scss      # 入口（导入所有文件）
├── _variables.scss  # 间距、圆角、颜色、z-index、过渡
└── _mixins.scss     # 可复用模式（flex、输入框、按钮、遮罩）
```

## 用法

所有组件 SCSS 文件导入共享样式：

```scss
@use '../styles/index' as *;

.my-component {
  padding: $spacing-md;
  border-radius: $radius-lg;
  @include flex-center;
}
```

## 变量

@src/styles/_variables.scss

## Mixins

可用的主要 mixin：

| Mixin | 用途 |
|-------|---------|
| `flex-center` | 用 flexbox 居中内容 |
| `form-input($bg)` | 带焦点状态的样式化输入框 |
| `form-label` | 大写紧凑标签（S1 设计） |
| `toolbar-btn` | 带悬停状态的小型工具栏按钮 |
| `btn-success` | 绿色成功按钮 |
| `btn-base` | 基础按钮样式，flex 布局 |
| `btn-ghost` | 带边框的幽灵按钮 |
| `btn-primary` | 主题色主按钮 |
| `icon-btn-sm($size)` | 带边框的小图标按钮 |
| `full-overlay($z)` | 固定全屏遮罩 |
| `dropdown-panel` | 带边框/阴影的下拉面板 |
| `text-ellipsis` | 截断文本并显示省略号 |

## 主题

插件使用 Tabby 的 CSS 自定义属性（`--theme-*`）自动适配主题：
- `--theme-bg`、`--theme-bg-more`、`--theme-bg-more-more`
- `--theme-fg`、`--theme-fg-more`
- `--theme-border`、`--theme-primary`
- `--theme-success`、`--theme-danger`
