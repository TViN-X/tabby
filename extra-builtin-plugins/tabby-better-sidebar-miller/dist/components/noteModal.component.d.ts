import { AfterViewInit, ElementRef } from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
/**
 * The memo of one profile or folder, edited in a centred modal.
 *
 * A modal rather than a popup anchored to the cursor, for the reason the
 * snippet editor established: a note is free text over several lines, and a
 * 300px box hanging off the mouse is the wrong place to write it.
 */
export declare class NoteModalComponent implements AfterViewInit {
    private modalInstance;
    targetName: string;
    text: string;
    field: ElementRef<HTMLTextAreaElement>;
    constructor(modalInstance: NgbActiveModal);
    /**
     * Deferred by a `setTimeout`, like the confirmation modal's own focus:
     * NgbModal fades its window in, and focusing an element still animating in
     * silently does nothing.
     */
    ngAfterViewInit(): void;
    save(): void;
    cancel(): void;
}
