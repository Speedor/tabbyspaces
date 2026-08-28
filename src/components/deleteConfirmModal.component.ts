import { Component, Input } from '@angular/core'
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap'
import { TranslateService } from 'tabby-core'

@Component({
  selector: 'delete-confirm-modal',
  template: `
    <div class="modal-header">
      <h5 class="modal-title">{{ 'Delete Workspace' | tsI18n }}</h5>
    </div>
    <div class="modal-body">
      <p>{{ deleteMessage }}</p>
      <p class="text-muted">{{ 'This action cannot be undone.' | tsI18n }}</p>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" (click)="modal.dismiss()">{{ 'Cancel' | tsI18n }}</button>
      <button class="btn btn-danger" (click)="modal.close()" ngbAutofocus>{{ 'Delete' | tsI18n }}</button>
    </div>
  `,
})
export class DeleteConfirmModalComponent {
  @Input() workspaceName = ''
  constructor(
    public modal: NgbActiveModal,
    private translate: TranslateService,
  ) {}

  get deleteMessage(): string {
    return this.translate.instant('Delete workspace "{name}"?', { name: this.workspaceName })
  }
}
