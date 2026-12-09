import { AfterViewInit, ElementRef } from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
/** Edits the comma-separated tags for a server. */
export declare class TagsModalComponent implements AfterViewInit {
    private modalInstance;
    targetName: string;
    text: string;
    field: ElementRef<HTMLTextAreaElement>;
    constructor(modalInstance: NgbActiveModal);
    ngAfterViewInit(): void;
    save(): void;
    cancel(): void;
}
