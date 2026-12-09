import { AfterViewInit, ElementRef, OnInit } from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { SidebarPlusI18nService } from '../i18n';
/** What the user decided about a name that is already taken. */
export type ConflictChoice = 'overwrite' | 'rename' | 'skip';
export interface ConflictAnswer {
    choice: ConflictChoice;
    /** The user asked for this answer to cover every remaining collision. */
    applyToAll: boolean;
}
/**
 * The three-way question a name collision deserves, in this plugin's own HTML
 * modal rather than a native OS dialog (piège #42).
 *
 * Three answers, not two: "overwrite or give up" forces the user to delete the
 * remote file first just to keep both, which is what this dialog replaced.
 * Nothing destructive is the default — `Entrée` keeps both.
 */
export declare class SftpConflictModalComponent implements OnInit, AfterViewInit {
    private modalInstance;
    private i18n;
    /** The name that is already taken. */
    name: string;
    /** Where it lives, so the question is about a place and not just a name. */
    destination: string;
    /** True when more collisions are queued behind this one — see `applyToAll`. */
    many: boolean;
    applyToAll: boolean;
    headline: string;
    detail: string;
    renameLabel: string;
    overwriteLabel: string;
    skipLabel: string;
    applyAllLabel: string;
    renameButton: ElementRef<HTMLButtonElement>;
    constructor(modalInstance: NgbActiveModal, i18n: SidebarPlusI18nService);
    /**
     * Composed here and not in the constructor: the caller assigns `name` and
     * `destination` right after `open()`, so a message built at construction
     * would name nothing at all.
     */
    ngOnInit(): void;
    ngAfterViewInit(): void;
    rename(): void;
    overwrite(): void;
    skip(): void;
    private answer;
}
