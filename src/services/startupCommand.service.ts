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

    for (const tab of allTabs) {
      if (tab instanceof BaseTerminalTabComponent) {
        this.processTerminalTab(tab)
      }
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private processTerminalTab(terminalTab: BaseTerminalTabComponent<any>): void {
    const paneId = terminalTab.customTitle || terminalTab.title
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
