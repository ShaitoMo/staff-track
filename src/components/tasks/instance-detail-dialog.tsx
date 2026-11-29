"use client";

import { InactiveMarker } from "@/components/tasks/inactive-marker";
import type { ReactNode } from "react";
import { ChevronRightIcon } from "lucide-react";
import { PhotoImage } from "@/components/layout/photo-image";
import { StatusBadge } from "@/components/tasks/status-badge";
import { TaskReferencePhotos } from "@/components/tasks/task-reference";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useLocale, useT } from "@/i18n/client";
import { formatDay } from "@/lib/coverage-rows";
import type { InstanceRow } from "@/lib/instance-rows";
import { cn } from "@/lib/utils";

function DetailField({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex flex-col gap-0.5">
            <span className="text-xs text-muted-foreground">{label}</span>
            <span className="text-sm">{children}</span>
        </div>
    );
}

/**
 * The row's title, everywhere it appears (table cell or card heading): pressing it opens the full
 * details in a modal. Plain text styling, not a coloured link — Market Blue stays reserved for the
 * one primary action per view (DESIGN.md), and there is one of these per row.
 */
export function InstanceDetailDialog({
    row,
    titleClassName,
    chevron = false,
}: {
    row: InstanceRow;
    titleClassName?: string;
    /** A trailing chevron, for a card on a touch screen where there's no hover underline to say the title opens something. */
    chevron?: boolean;
}) {
    const sideBySide = row.referenceName !== null && row.photoMediaId !== null;
    const t = useT();
    const locale = useLocale();

    return (
        <Dialog>
            <DialogTrigger
                render={
                    <button
                        type="button"
                        className={cn("text-start font-medium underline-offset-2 hover:underline", chevron && "inline-flex items-start gap-1", titleClassName)}
                    />
                }
            >
                <bdi>{row.title}</bdi>
                {chevron ? <ChevronRightIcon aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground rtl:rotate-180" /> : null}
            </DialogTrigger>
            <DialogContent className={sideBySide ? "sm:max-w-2xl" : "sm:max-w-md"}>
                <DialogHeader>
                    <div className="flex items-start justify-between gap-2 pe-6">
                        <DialogTitle><bdi>{row.title}</bdi></DialogTitle>
                        <StatusBadge status={row.status} />
                    </div>
                </DialogHeader>
                <div className="flex flex-col gap-3">
                    {row.description !== null ? <DetailField label={t.tasks.description}><bdi>{row.description}</bdi></DetailField> : null}
                    <div className="grid grid-cols-2 gap-3">
                        <DetailField label={t.tasks.branch}><bdi>{row.branchName}</bdi></DetailField>
                        <DetailField label={t.tasks.assignedTo}>
                            <span>
                                <span className="capitalize"><bdi>{row.assignee}</bdi></span>
                                {row.assigneeInactive ? <InactiveMarker label={t.tasks.inactiveMarker} /> : null}
                            </span>
                        </DetailField>
                        <DetailField label={t.tasks.schedule}>{row.schedule}</DetailField>
                        <DetailField label={t.tasks.due}>
                            {formatDay(row.dueDate, locale)}
                        </DetailField>
                    </div>
                    {row.completedByName !== null ? (
                        <DetailField label={t.tasks.completedBy}>
                            <span><bdi>{row.completedByName}</bdi></span>
                            {row.completedDate !== null ? (
                                <span className="text-muted-foreground">{t.tasks.on(formatDay(row.completedDate, locale))}</span>
                            ) : null}
                        </DetailField>
                    ) : null}
                    {row.referenceName !== null || row.photoMediaId !== null ? (
                        // side by side when both are there, so a reviewer compares rather than remembers
                        <div className={cn("grid gap-3", sideBySide && "sm:grid-cols-2")}>
                            {row.referenceName !== null ? (
                                <div className="flex flex-col gap-1">
                                    <span className="text-xs text-muted-foreground">
                                        {t.tasks.howItShouldLook} · <bdi>{row.referenceName}</bdi>
                                        {row.referenceInactive ? <InactiveMarker label={t.tasks.inactiveMarker} /> : null}
                                    </span>
                                    <TaskReferencePhotos instanceId={row.instanceId} className={sideBySide ? "sm:grid-cols-2" : undefined} />
                                </div>
                            ) : null}
                            {row.photoMediaId !== null ? (
                                <div className="flex flex-col gap-1">
                                    <span className="text-xs text-muted-foreground">{t.tasks.theirPhoto}</span>
                                    <a href={`/api/media/${row.photoMediaId}/file`} target="_blank" rel="noreferrer" aria-label={t.tasks.openTheirPhoto}>
                                        <PhotoImage
                                            src={`/api/media/${row.photoMediaId}/file`}
                                            alt=""
                                            className="aspect-[4/3] w-full rounded-lg border border-border bg-muted object-cover"
                                        />
                                    </a>
                                </div>
                            ) : null}
                        </div>
                    ) : null}
                    {row.reviewedByName !== null ? (
                        <DetailField label={row.status === "rejected" ? t.tasks.declinedBy : t.tasks.approvedBy}>
                            <span><bdi>{row.reviewedByName}</bdi></span>
                            {row.reviewedDate !== null ? (
                                <span className="text-muted-foreground">{t.tasks.on(formatDay(row.reviewedDate, locale))}</span>
                            ) : null}
                        </DetailField>
                    ) : null}
                </div>
            </DialogContent>
        </Dialog>
    );
}
