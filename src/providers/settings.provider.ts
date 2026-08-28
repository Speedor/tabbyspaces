import { Injectable } from '@angular/core'
import { TranslateService } from 'tabby-core'
import { SettingsTabProvider } from 'tabby-settings'
import { WorkspaceListComponent } from '../components/workspaceList.component'
import { CONFIG_KEY, DISPLAY_NAME } from '../build-config'

@Injectable()
export class WorkspaceEditorSettingsProvider extends SettingsTabProvider {
  id = CONFIG_KEY
  icon = 'th-large'
  title = DISPLAY_NAME

  constructor(private translate: TranslateService) {
    super()
    this.title = this.translate.instant('TabbySpaces Workspaces')
  }

  getComponentType(): any {
    return WorkspaceListComponent
  }
}
