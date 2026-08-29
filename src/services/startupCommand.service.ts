import { Injectable } from '@angular/core'
import { AppService, BaseTabComponent, SplitTabComponent } from 'tabby-core'
import { BaseTerminalTabComponent } from 'tabby-terminal'
import { first, timeout, of } from 'rxjs'
import { catchError } from 'rxjs/operators'

export interface PendingCommand {
  paneId: string
  command?: string
  cwd?: string
  originalTitle: string
}

const SESSION_READY_CHECK_INTERVAL_MS = 250
const SESSION_READY_TIMEOUT_MS = 120_000
const SHELL_OUTPUT_TIMEOUT_MS = 15_000
const POST_OUTPUT_DELAY_MS = 250

/**
 * Handles startup commands for workspace panes.
 *
 * This service listens to tab open events and sends startup commands
 * to terminals that match registered pane IDs.
 *
 * NOTE: This is a module-level singleton that lives for the app lifetime.
 * The tabOpened$ subscription intentionally runs forever - no cleanup needed.
 */
@Injectable()
export class StartupCommandService {
  private pendingCommands: Map<string, PendingCommand> = new Map()
  /**
   * Live tab → workspace pane UUID, rebuilt whenever a split workspace opens.
   * The recovery token on the SPLIT tab is the one place the pane ids are
   * guaranteed to survive: leaf tokens are zipped with getAllTabs() in the
   * same depth-first order generateRecoveryToken() produced them in.
   */
  private paneIds = new WeakMap<object, string>()

  constructor(private app: AppService) {
    this.app.tabOpened$.subscribe((tab) => this.onTabOpened(tab))
  }

  registerCommands(commands: PendingCommand[]): void {
    console.log('[TabbySpaces] Registering commands:', commands)
    for (const cmd of commands) {
      this.pendingCommands.set(cmd.paneId, cmd)
    }
  }

  private onTabOpened(tab: BaseTabComponent): void {
    console.log('[TabbySpaces] Tab opened:', {
      type: tab.constructor.name,
      title: tab.title,
    })

    // Handle SplitTabComponent - get all child terminal tabs
    if (tab instanceof SplitTabComponent) {
      console.log('[TabbySpaces] SplitTabComponent detected, waiting for children...')
      // Wait for split tab to fully initialize its children
      setTimeout(() => this.processChildTabs(tab), 300)
      return
    }

    // Handle individual terminal tab (shouldn't happen for split-layout, but just in case)
    if (tab instanceof BaseTerminalTabComponent) {
      this.processTerminalTab(tab)
    }
  }

  private processChildTabs(splitTab: SplitTabComponent): void {
    // Get all nested tabs from the split container
    const allTabs = splitTab.getAllTabs()
    console.log('[TabbySpaces] Found child tabs:', allTabs.length)

    // Zip tabs with the leaf pane tokens of the split's recovery state, in
    // tree order — see the paneIds field comment. Length mismatch means a
    // child failed to recover (recoverTab returned null); zip what remains.
    const leafPaneIds = this.collectLeafPaneIds((splitTab as unknown as { _recoveredState?: unknown })._recoveredState)
    const pairs = Math.min(allTabs.length, leafPaneIds.length)
    if (leafPaneIds.length && pairs !== allTabs.length) {
      console.warn('[TabbySpaces] Recovery tree has', leafPaneIds.length, 'panes but only', allTabs.length, 'tabs recovered')
    }
    for (let i = 0; i < pairs; i++) {
      this.paneIds.set(allTabs[i], leafPaneIds[i])
    }

    for (const tab of allTabs) {
      if (tab instanceof BaseTerminalTabComponent) {
        this.processTerminalTab(tab)
      }
    }
  }

  /**
   * Depth-first pane ids from a recovery token tree, mirroring the order
   * WorkspaceEditorService.generateRecoveryToken() writes them in — which is
   * the same order SplitTabComponent.getAllTabs() walks the rebuilt tree.
   */
  private collectLeafPaneIds (state: unknown): string[] {
    const out: string[] = []
    const walk = (node: unknown): void => {
      if (!node || typeof node !== 'object') {
        return
      }
      const token = node as { type?: string; children?: unknown[]; paneId?: string }
      if (token.type === 'app:split-tab') {
        token.children?.forEach(walk)
      } else if (token.paneId) {
        out.push(token.paneId)
      }
    }
    walk(state)
    return out
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private processTerminalTab(terminalTab: BaseTerminalTabComponent<any>): void {
    const paneId = this.readPaneId(terminalTab)
    console.log('[TabbySpaces] Processing terminal tab:', {
      title: terminalTab.title,
      customTitle: terminalTab.customTitle,
      paneId,
      pendingKeys: [...this.pendingCommands.keys()],
    })

    const pending = this.pendingCommands.get(paneId)
    if (!pending) {
      console.log('[TabbySpaces] No matching command for paneId:', paneId)
      return
    }

    this.pendingCommands.delete(paneId)

    // Build startup command (cd + command)
    const fullCommand = this.buildFullCommand(pending)
    if (!fullCommand) {
      console.log('[TabbySpaces] No command to send (no cwd or startup command)')
      return
    }

    console.log('[TabbySpaces] Command matched, waiting for shell output...:', fullCommand)

    // Unified command sender - reduces duplication
    const sendCommand = () => {
      console.log('[TabbySpaces] Shell ready, sending command:', fullCommand)
      terminalTab.sendInput(fullCommand + '\r')
      this.clearProfileArgs(terminalTab)
      this.setTabTitle(terminalTab, pending.originalTitle)
    }

    this.waitForSessionAndSend(terminalTab, fullCommand, sendCommand)
  }

  /**
   * Identifies which workspace pane a recovered terminal tab belongs to.
   *
   * generatePaneToken() stamps the pane UUID on the recovery token. The split
   * tab keeps that whole token in `_recoveredState`, so when a workspace opens
   * its leaf pane ids are zipped onto the live tabs (see paneIds). Check that
   * map first, then the same field on the tab's own recovery state or profile
   * clone (providers may or may not forward custom fields), then fall back to
   * the custom title for sessions opened by plugin versions that still stored
   * the pane id there.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private readPaneId(terminalTab: BaseTerminalTabComponent<any>): string {
    const zipped = this.paneIds.get(terminalTab)
    if (zipped) {
      return zipped
    }
    const fromRecovery = (terminalTab as any)._recoveredState?.paneId
    if (fromRecovery) {
      return fromRecovery
    }
    const fromProfile = (terminalTab as any).profile?.paneId
    if (fromProfile) {
      return fromProfile
    }
    // Legacy: pre-fix sessions carry the pane id in their custom title.
    return terminalTab.customTitle || terminalTab.title
  }

  /**
   * SSH tabs create their session object before the remote shell is actually
   * open. Sending input too early silently drops it, so wait for session.open
   * first, then wait briefly for the first shell output (normally the prompt).
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private waitForSessionAndSend(
    terminalTab: BaseTerminalTabComponent<any>,
    fullCommand: string,
    sendCommand: () => void,
  ): void {
    const startedAt = Date.now()

    const checkSession = () => {
      if (terminalTab.session?.open) {
        console.log('[TabbySpaces] Session open, waiting for shell output')

        terminalTab.session.output$.pipe(
          first(),
          timeout(SHELL_OUTPUT_TIMEOUT_MS),
          catchError(() => of(null)),  // Some shells do not emit an initial prompt
        ).subscribe(() => {
          setTimeout(sendCommand, POST_OUTPUT_DELAY_MS)
        })
        return
      }

      const waitedMs = Date.now() - startedAt
      if (waitedMs >= SESSION_READY_TIMEOUT_MS) {
        console.warn(
          `[TabbySpaces] Timed out after ${waitedMs}ms waiting for session readiness; command not sent:`,
          fullCommand,
        )
        return
      }

      setTimeout(checkSession, SESSION_READY_CHECK_INTERVAL_MS)
    }

    checkSession()
  }

  private buildFullCommand(pending: PendingCommand): string | null {
    const parts: string[] = []

    if (pending.cwd?.trim()) {
      parts.push(`cd ${this.quotePosixPath(pending.cwd.trim())}`)
    }

    if (pending.command?.trim()) {
      parts.push(pending.command.trim())
    }

    return parts.length > 0 ? parts.join(' && ') : null
  }

  /**
   * Quotes a remote path for POSIX-like shells (sh, bash, zsh, fish, etc.).
   * SSH panes commonly target Linux servers and containers, so this is the
   * safest default for paths such as /root/workspace.
   */
  private quotePosixPath(path: string): string {
    return `'${path.replace(/'/g, "'\\''")}'`
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private clearProfileArgs(terminalTab: BaseTerminalTabComponent<any>): void {
    // Clear args from profile to prevent native splits from re-running startup command
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const profile = (terminalTab as any).profile
    if (profile?.options?.args) {
      console.log('[TabbySpaces] Clearing profile args to prevent re-run on split')
      profile.options.args = []
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private setTabTitle(terminalTab: BaseTerminalTabComponent<any>, title: string): void {
    terminalTab.setTitle(title)
    terminalTab.customTitle = title
  }
}
