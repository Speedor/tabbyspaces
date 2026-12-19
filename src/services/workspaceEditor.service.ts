import { Injectable } from '@angular/core'
import { ConfigService, NotificationsService, ProfilesService, TranslateService } from 'tabby-core'
import {
  Workspace,
  WorkspacePane,
  WorkspaceSplit,
  isWorkspaceSplit,
  generateUUID,
  deepClone,
  TabbyProfile,
  TabbyRecoveryToken,
  TabbySplitLayoutProfile,
  TabbyLoginScript,
} from '../models/workspace.model'
import { CONFIG_KEY, DISPLAY_NAME } from '../build-config'
import { PendingCommand } from './startupCommand.service'

@Injectable({ providedIn: 'root' })
export class WorkspaceEditorService {
  private cachedProfiles: TabbyProfile[] | null = null
  private cacheTimestamp: number = 0
  private readonly CACHE_TTL = 30000 // 30 seconds

  constructor(
    private config: ConfigService,
    private notifications: NotificationsService,
    private profilesService: ProfilesService,
    private translate: TranslateService
  ) {}

  private async getCachedProfiles(): Promise<TabbyProfile[]> {
    const now = Date.now()
    if (!this.cachedProfiles || now - this.cacheTimestamp > this.CACHE_TTL) {
      this.cachedProfiles = (await this.profilesService.getProfiles()) as TabbyProfile[]
      this.cacheTimestamp = now
    }
    return this.cachedProfiles
  }

  /** Returns all saved workspaces from config. */
  getWorkspaces(): Workspace[] {
    return this.config.store?.[CONFIG_KEY]?.workspaces ?? []
  }

  /**
   * Saves the workspace list to config.
   * @throws Error if config store is not initialized
   */
  async saveWorkspaces(workspaces: Workspace[]): Promise<void> {
    if (!this.config.store?.[CONFIG_KEY]) {
      throw new Error('Config store not initialized')
    }
    this.config.store[CONFIG_KEY].workspaces = workspaces
    await this.saveConfig()
  }

  /** Adds a new workspace and shows notification. */
  async addWorkspace(workspace: Workspace): Promise<void> {
    try {
      const workspaces = this.getWorkspaces()
      workspaces.push(workspace)
      await this.saveWorkspaces(workspaces)
      this.notifications.info(this.translate.instant('Workspace "{name}" created', { name: workspace.name }))
    } catch (error) {
      this.notifications.error(this.translate.instant('Failed to create workspace "{name}"', { name: workspace.name }))
      throw error
    }
  }

  /** Updates an existing workspace by ID and shows notification. */
  async updateWorkspace(workspace: Workspace): Promise<void> {
    try {
      const workspaces = this.getWorkspaces()
      const index = workspaces.findIndex((w) => w.id === workspace.id)
      if (index !== -1) {
        workspaces[index] = workspace
        await this.saveWorkspaces(workspaces)
        this.notifications.info(this.translate.instant('Workspace "{name}" updated', { name: workspace.name }))
      }
    } catch (error) {
      this.notifications.error(this.translate.instant('Failed to update workspace "{name}"', { name: workspace.name }))
      throw error
    }
  }

  /** Deletes a workspace by ID and shows notification. */
  async deleteWorkspace(workspaceId: string): Promise<void> {
    const workspaces = this.getWorkspaces()
    const workspace = workspaces.find((w) => w.id === workspaceId)
    try {
      const filtered = workspaces.filter((w) => w.id !== workspaceId)
      await this.saveWorkspaces(filtered)
      if (workspace) {
        this.notifications.info(this.translate.instant('Workspace "{name}" deleted', { name: workspace.name }))
      }
    } catch (error) {
      this.notifications.error(this.translate.instant('Failed to delete workspace "{name}"', {
        name: workspace?.name || workspaceId,
      }))
      throw error
    }
  }

  /** Returns all profiles available for use in workspaces (local, SSH, serial, etc.). */
  async getAvailableProfiles(): Promise<TabbyProfile[]> {
    const allProfiles = await this.profilesService.getProfiles()
    return allProfiles.filter(
      (p) => !p.id?.startsWith('split-layout:')
    ) as TabbyProfile[]
  }

  /**
   * Cleanup orphaned profiles from previous plugin versions.
   * Call this once on plugin init.
   */
  cleanupOrphanedProfiles(): void {
    if (!this.config.store?.profiles) {
      return
    }
    const profiles: TabbyProfile[] = this.config.store.profiles
    const prefix = `split-layout:${CONFIG_KEY}:`
    const filtered = profiles.filter((p) => !p.id?.startsWith(prefix))
    if (filtered.length !== profiles.length) {
      this.config.store.profiles = filtered
      this.config.save()
      console.log(`[${DISPLAY_NAME}] Cleaned up ${profiles.length - filtered.length} orphaned profiles`)
    }

    // Repair any workspaces with corrupted ratios (from pre-0.2.3 bug where
    // Tabby's normalize() mutated config ratios via shared array reference)
    this.repairCorruptedRatios()
  }

  /** Repairs workspaces where ratios array length doesn't match children count. */
  private repairCorruptedRatios(): void {
    const workspaces = this.getWorkspaces()
    let repaired = false

    for (const workspace of workspaces) {
      if (this.repairSplitRatios(workspace.root)) {
        repaired = true
        console.log(`[${DISPLAY_NAME}] Repaired corrupted ratios in workspace "${workspace.name}"`)
      }
    }

    if (repaired) {
      this.config.save()
    }
  }

  private repairSplitRatios(split: WorkspaceSplit): boolean {
    let changed = false

    // Recursively repair children first
    for (const child of split.children) {
      if (isWorkspaceSplit(child) && this.repairSplitRatios(child)) {
        changed = true
      }
    }

    // Fix ratios/children count mismatch
    if (split.ratios.length !== split.children.length) {
      split.ratios = split.children.map(() => 1 / split.children.length)
      changed = true
    }

    return changed
  }

  /** Generates a Tabby split-layout profile from a workspace for opening. */
  async generateTabbyProfile(workspace: Workspace): Promise<TabbySplitLayoutProfile> {
    await this.getCachedProfiles()
    const safeName = this.sanitizeForProfileId(workspace.name)
    return {
      id: `split-layout:${CONFIG_KEY}:${safeName}:${workspace.id}`,
      type: 'split-layout',
      name: workspace.name,
      group: this.translate.instant('TabbySpaces Workspaces'),
      icon: workspace.icon,
      color: workspace.color,
      isBuiltin: false,
      options: {
        // tabColor/tabTitle/tabCustomTitle on the root node are picked up
        // by Tabby's recoverTab() and applied to the split tab itself.
        recoveryToken: {
          ...this.generateRecoveryToken(workspace.root, workspace.name, workspace.id, workspace.color),
          tabTitle: workspace.name,
          tabCustomTitle: workspace.name,
          tabColor: workspace.color || null,
        },
      },
    }
  }

  private generateRecoveryToken(split: WorkspaceSplit, workspaceName: string, workspaceId: string, workspaceColor?: string): TabbyRecoveryToken {
    return {
      type: 'app:split-tab',
      orientation: split.orientation === 'horizontal' ? 'h' : 'v',
      ratios: [...split.ratios],
      workspaceId,
      children: split.children.map((child) => {
        if (isWorkspaceSplit(child)) {
          return this.generateRecoveryToken(child, workspaceName, workspaceId, workspaceColor)
        }
        return this.generatePaneToken(child, workspaceName, workspaceId, workspaceColor)
      }),
    }
  }

  private generatePaneToken(pane: WorkspacePane, workspaceName: string, workspaceId: string, workspaceColor?: string): TabbyRecoveryToken {
    const baseProfile = this.getProfileById(pane.profileId)
    // Pane headers take the workspace color so split tabs look the way
    // manually-saved split layouts do.
    const tabColor = workspaceColor || null
    const tabTitle = pane.name || workspaceName

    if (!baseProfile) {
      return {
        type: 'app:local-tab',
        profile: {
          type: 'local',
          name: this.translate.instant('Shell'),
        },
        savedState: false,
        tabTitle,
        tabCustomTitle: tabTitle,
        tabColor,
      }
    }

    // Non-local profiles (SSH, serial, telnet): pass profile through, Tabby handles the rest.
    // SSH supports Tabby's login scripts, which the SSH shell session executes as soon as
    // the remote shell is ready. This avoids races with slow SSH connections.
    if (!this.isLocalProfile(baseProfile)) {
      const remoteStartupScript = this.buildRemoteStartupScript(baseProfile, pane)
      const remoteProfile: Partial<TabbyProfile> = remoteStartupScript
        ? {
          ...baseProfile,
          options: {
            ...baseProfile.options,
            scripts: [
              { expect: '', send: remoteStartupScript },
              ...(baseProfile.options?.scripts ?? []),
            ] satisfies TabbyLoginScript[],
          },
        }
        : { ...baseProfile }

      return {
        type: `app:${baseProfile.type}-tab`,
        profile: {
          ...remoteProfile,
          disableDynamicTitle: true,
          // Matching key for StartupCommandService, carried on the profile so
          // it survives whatever Tabby's recovery providers keep of the token.
          // Never the pane UUID in tabCustomTitle: that field IS the displayed
          // tab name — it carries the pane name instead (see below).
          paneId: pane.id,
        },
        savedState: false,
        tabTitle,
        // Pane header label renders customTitle only — paneId handles
        // matching, so this field is free to carry the display name.
        tabCustomTitle: tabTitle,
        tabColor,
        paneId: pane.id,
        workspaceId,
        disableDynamicTitle: true,
      }
    }

    // Local profiles: build options with CWD/WSL handling
    const rawCwd = pane.cwd || baseProfile.options?.cwd || ''
    const isWsl = this.isWslProfile(baseProfile)
    const baseArgs = baseProfile.options?.args || []

    const options = {
      restoreFromPTYID: false,
      command: baseProfile.options?.command || '',
      // WSL: inject --cd to set Linux CWD directly (bypasses fs.existsSync validation)
      args: isWsl && rawCwd ? [...baseArgs, '--cd', rawCwd] : baseArgs,
      // WSL: don't set cwd (Unix paths fail fs.existsSync on Windows)
      cwd: isWsl ? '' : rawCwd,
      env: baseProfile.options?.env || {},
      width: null,
      height: null,
      pauseAfterExit: false,
      runAsAdministrator: false,
    }

    // Note: startupCommand is handled via sendInput() in StartupCommandService
    // to avoid re-execution when Tabby splits the pane

    const profile = {
      id: baseProfile.id,
      type: 'local',
      name: baseProfile.name || this.translate.instant('Shell'),
      group: baseProfile.group || '',
      options,
      icon: baseProfile.icon || '',
      color: baseProfile.color || '',
      disableDynamicTitle: true,
      weight: 0,
      isBuiltin: false,
      isTemplate: false,
      terminalColorScheme: null,
      behaviorOnSessionEnd: 'auto',
    }

    // tabTitle/tabCustomTitle: pane name (what user sees) — the split pane
    // label only renders customTitle, so both are set.
    // tabColor: workspace color
    // paneId: matching key for StartupCommandService — on the token like
    // workspaceId, and on the profile below.
    // workspaceId: for duplicate detection after Tabby recovery
    return {
      type: 'app:local-tab',
      profile: { ...profile, paneId: pane.id },
      savedState: false,
      tabTitle,
      tabCustomTitle: tabTitle,
      tabColor,
      paneId: pane.id,
      workspaceId,
      disableDynamicTitle: true,
      cwd: isWsl ? '' : rawCwd,
    }
  }

  /** Creates a deep copy of a workspace with new IDs. */
  duplicateWorkspace(workspace: Workspace): Workspace {
    const clone = deepClone(workspace)
    clone.id = generateUUID()
    clone.name = `${workspace.name} (Copy)`
    this.regenerateIds(clone.root)
    return clone
  }

  private regenerateIds(node: WorkspacePane | WorkspaceSplit): void {
    if (isWorkspaceSplit(node)) {
      for (const child of node.children) {
        this.regenerateIds(child)
      }
    } else {
      node.id = generateUUID()
    }
  }

  private sanitizeForProfileId(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      || 'workspace'
  }

  /** Checks if a profile is a local shell (local, local:wsl, local:powershell, etc.). */
  private isLocalProfile(profile: TabbyProfile): boolean {
    return profile.type === 'local' || profile.type?.startsWith('local:') || false
  }

  /** Detects WSL profiles by ID prefix (built-in) or command path (user-defined). */
  private isWslProfile(profile: TabbyProfile): boolean {
    // Built-in WSL profiles: id starts with 'local:wsl'
    if (profile.id?.startsWith('local:wsl')) {
      return true
    }
    // User-defined WSL profiles: type 'local' with command pointing to wsl.exe
    const command = (profile.options?.command || '').toLowerCase()
    return command === 'wsl.exe' || command === 'wsl' || command.endsWith('\\wsl.exe') || command.endsWith('/wsl.exe')
  }

  private buildRemoteStartupScript(profile: TabbyProfile, pane: WorkspacePane): string | null {
    if (profile.type !== 'ssh') {
      return null
    }

    const parts: string[] = []
    if (pane.cwd?.trim()) {
      parts.push(`cd ${this.quotePosixPath(pane.cwd.trim())}`)
    }
    if (pane.startupCommand?.trim()) {
      parts.push(pane.startupCommand.trim())
    }

    return parts.length > 0 ? parts.join(' && ') : null
  }

  private quotePosixPath(path: string): string {
    return `'${path.replace(/'/g, "'\\''")}'`
  }

  private getProfileById(profileId: string): TabbyProfile | undefined {
    // First: check user profiles in config
    const userProfiles: TabbyProfile[] = this.config.store?.profiles ?? []
    const found = userProfiles.find((p) => p.id === profileId)
    if (found) return found

    // Fallback: check cached profiles (includes built-ins)
    return this.cachedProfiles?.find((p) => p.id === profileId)
  }

  /** Collects all startup commands from panes in a workspace. */
  collectStartupCommands(workspace: Workspace): PendingCommand[] {
    const commands: PendingCommand[] = []
    this.collectCommandsFromNode(workspace.root, workspace.name, commands)
    return commands
  }

  private collectCommandsFromNode(
    node: WorkspacePane | WorkspaceSplit,
    workspaceName: string,
    commands: PendingCommand[]
  ): void {
    if (isWorkspaceSplit(node)) {
      for (const child of node.children) {
        this.collectCommandsFromNode(child, workspaceName, commands)
      }
    } else {
      const profile = this.getProfileById(node.profileId)
      // SSH commands are injected through Tabby SSH login scripts in
      // generatePaneToken(). Sending them again here would duplicate commands.
      if (profile?.type === 'ssh') {
        return
      }

      const startupCommand = node.startupCommand?.trim()

      if (!startupCommand) {
        return
      }

      commands.push({
        paneId: node.id,
        command: startupCommand,
        originalTitle: node.name || workspaceName,
      })
    }
  }

  private async saveConfig(): Promise<void> {
    try {
      await this.config.save()
    } catch (error) {
      console.error('TabbySpaces save error:', error)
      throw error
    }
  }
}
