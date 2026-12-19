import { Injectable } from '@angular/core'
import { ToolbarButtonProvider, ToolbarButton, ProfilesService, AppService, TranslateService } from 'tabby-core'
import { WorkspaceEditorService } from '../services/workspaceEditor.service'
import { StartupCommandService } from '../services/startupCommand.service'
import { WorkspaceBackgroundService } from '../services/workspaceBackground.service'
import { SettingsTabComponent } from 'tabby-settings'
import { CONFIG_KEY, DISPLAY_NAME } from '../build-config'

const ICON_GRID = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <rect x="3" y="3" width="7" height="7"/>
  <rect x="14" y="3" width="7" height="7"/>
  <rect x="14" y="14" width="7" height="7"/>
  <rect x="3" y="14" width="7" height="7"/>
</svg>`

const SELECTOR_SETTINGS_ID = '__settings__'

import { countPanes } from '../models/workspace.model'

@Injectable()
export class WorkspaceToolbarProvider extends ToolbarButtonProvider {
  constructor(
    private workspaceService: WorkspaceEditorService,
    private profilesService: ProfilesService,
    private app: AppService,
    private startupService: StartupCommandService,
    private backgroundService: WorkspaceBackgroundService,
    private translate: TranslateService
  ) {
    super()
    // Initialize background service to listen for tab events
    this.backgroundService.initialize()

    // Wait for Tabby to finish recovery before launching startup workspaces
    this.waitForTabbyReady().then(() => {
      this.workspaceService.cleanupOrphanedProfiles()
    })
  }

  private waitForTabbyReady(): Promise<void> {
    return new Promise(resolve => {
      let lastTabCount = -1
      const checkStable = () => {
        const currentCount = this.app.tabs.length
        if (currentCount === lastTabCount && currentCount >= 0) {
          resolve()
        } else {
          lastTabCount = currentCount
          setTimeout(checkStable, 300)
        }
      }
      // Initial delay to let Tabby start loading
      setTimeout(checkStable, 500)
    })
  }

  provide(): ToolbarButton[] {
    return [
      {
        icon: ICON_GRID,
        title: this.translate.instant('TabbySpaces Workspaces'),
        weight: 5,
        click: () => this.showWorkspaceSelector()
      }
    ]
  }

  private async showWorkspaceSelector(): Promise<void> {
    const workspaces = this.workspaceService.getWorkspaces()

    if (workspaces.length === 0) {
      this.openSettings()
      return
    }

    const options = workspaces.map((ws) => ({
      name: ws.name,
      description: this.translate.instant('{count} panes', { count: countPanes(ws.root) }),
      icon: ws.icon || 'grid',
      color: ws.color,
      result: ws.id
    }))

    // Add option to open settings
    options.push({
      name: this.translate.instant('Manage Workspaces...'),
      description: this.translate.instant('Create and edit workspaces'),
      icon: 'cog',
      color: undefined,
      result: SELECTOR_SETTINGS_ID
    })

    const selectedId = await this.app.showSelector(this.translate.instant('Select Workspace'), options)

    if (selectedId === SELECTOR_SETTINGS_ID) {
      this.openSettings()
    } else if (selectedId) {
      this.openWorkspace(selectedId)
    }
  }

  private openSettings(): void {
    this.app.openNewTabRaw({ type: SettingsTabComponent, inputs: { activeTab: CONFIG_KEY } })
  }

  private async openWorkspace(workspaceId: string): Promise<void> {
    const workspaces = this.workspaceService.getWorkspaces()
    const workspace = workspaces.find((w) => w.id === workspaceId)

    if (!workspace) return

    // Register startup commands BEFORE opening the workspace
    // Commands will be sent via sendInput() when terminals open
    const profile = await this.workspaceService.generateTabbyProfile(workspace)
    const commands = this.workspaceService.collectStartupCommands(workspace)
    if (commands.length > 0) {
      this.startupService.registerCommands(commands)
    }

    // Apply workspace color/name onto the opened split tab itself.
    Promise.resolve(this.profilesService.openNewTabForProfile(profile)).then((tab) => {
      if (tab) {
        tab.color = workspace.color || null
        tab.customTitle = workspace.name
      }
    })
  }
}
