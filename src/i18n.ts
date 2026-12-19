import { Injectable, Pipe, PipeTransform } from '@angular/core'
import { LocaleService, TranslateService } from 'tabby-core'

const zhCNTranslations: Record<string, string> = {
  'TabbySpaces Workspaces': 'TabbySpaces 工作区',
  'Pane Configuration': '窗格配置',
  'Name': '名称',
  'Optional pane name': '可选窗格名称',
  'Tab Color': '标签颜色',
  'Use workspace color': '使用工作区颜色',
  'Profile': '配置文件',
  '-- Select Profile --': '-- 选择配置文件 --',
  'Local Shells': '本地 Shell',
  'SSH Connections': 'SSH 连接',
  'Other': '其他',
  'Working Directory': '工作目录',
  'C:\\path\\to\\project or /home/user/project': 'C:\\path\\to\\project 或 /home/user/project',
  'Startup Command': '启动命令',
  'e.g., npm run dev': '例如：npm run dev',
  'W:': '宽：',
  'H:': '高：',
  'Edit': '编辑',
  'Split Horizontal': '水平拆分',
  'Split Vertical': '垂直拆分',
  'Add Left': '在左侧添加',
  'Add Right': '在右侧添加',
  'Add Top': '在上方添加',
  'Add Bottom': '在下方添加',
  'Remove Pane': '删除窗格',
  'Remove pane': '删除窗格',
  'Workspace Settings': '工作区设置',
  'Workspace name': '工作区名称',
  'Icon': '图标',
  'Color': '颜色',
  'Background': '背景',
  'Custom CSS gradient...': '自定义 CSS 渐变...',
  'Split Layout': '拆分布局',
  'Launch on startup': '启动时打开',
  'Cancel': '取消',
  'Save': '保存',
  'Delete Workspace': '删除工作区',
  'Delete workspace "{name}"?': '删除工作区“{name}”？',
  'This action cannot be undone.': '此操作无法撤销。',
  'Delete': '删除',
  'New Workspace': '新建工作区',
  'Delete workspace': '删除工作区',
  'New workspace': '新建工作区',
  'Create custom split layouts with profiles, working directories, and startup commands.': '使用配置文件、工作目录和启动命令创建自定义拆分布局。',
  'Create Workspace': '创建工作区',
  'Select profile': '选择配置文件',
  'Unknown': '未知',
  'Manage Workspaces...': '管理工作区...',
  'Create and edit workspaces': '创建和编辑工作区',
  'Select Workspace': '选择工作区',
  '{count} panes': '{count} 个窗格',
  'Workspace "{name}" created': '已创建工作区“{name}”',
  'Failed to create workspace "{name}"': '创建工作区“{name}”失败',
  'Workspace "{name}" updated': '已更新工作区“{name}”',
  'Failed to update workspace "{name}"': '更新工作区“{name}”失败',
  'Workspace "{name}" deleted': '已删除工作区“{name}”',
  'Failed to delete workspace "{name}"': '删除工作区“{name}”失败',
  'Shell': '终端',
}

@Injectable({ providedIn: 'root' })
export class TabbySpacesI18nService {
  constructor(
    private locale: LocaleService,
    private translate: TranslateService,
  ) {
    this.register(locale.getLocale())
    locale.localeChanged$.subscribe(lang => this.register(lang))
  }

  private register(lang: string | undefined): void {
    if (lang?.startsWith('zh')) {
      this.translate.setTranslation(lang, zhCNTranslations, true)
    }
  }
}

@Pipe({
  name: 'tsI18n',
  pure: false,
})
export class TabbySpacesTranslatePipe implements PipeTransform {
  constructor(private translate: TranslateService) {}

  transform(key: string, params?: Record<string, unknown>): string {
    return this.translate.instant(key, params)
  }
}
