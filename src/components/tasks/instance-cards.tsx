import { InactiveMarker } from "@/components/tasks/inactive-marker";
import { InstanceDetailDialog } from "@/components/tasks/instance-detail-dialog";
import { PhotoLink } from "@/components/tasks/photo-link";
import { ReviewActions } from "@/components/tasks/review-actions";
import { StatusBadge } from "@/components/tasks/status-badge";
import { Card, CardContent } from "@/components/ui/card";
import { getDictionary } from "@/i18n/server";
import type { InstanceRow } from "@/lib/instance-rows";

/** The phone layout of InstanceTable: seven columns, including the review buttons, do not fit a narrow screen. */
export async function InstanceCards({ rows }: { rows: InstanceRow[] }) {
    const t = await getDictionary();

    return (
        <div className="flex flex-col gap-3 md:hidden">
            {rows.map((row) => (
                <Card key={row.instanceId}>
                    <CardContent className="flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                            <InstanceDetailDialog row={row} />
                            <StatusBadge status={row.status} />
                        </div>
                        <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
                            <span><bdi>{row.branchName}</bdi></span>
                            <span className="font-mono">{t.tasks.dueOn(row.dueDate)}</span>
                        </div>
                        <div className="text-sm">
                            <span className="text-muted-foreground">{t.tasks.assignedToLead}</span>
                            <span className="capitalize"><bdi>{row.assignee}</bdi></span>
                            {row.assigneeInactive ? <InactiveMarker label={t.tasks.inactiveMarker} /> : null}
                        </div>
                        {row.completedByName !== null ? (
                            <div className="flex items-center justify-between gap-2 text-sm">
                                <span>
                                    <span className="text-muted-foreground">{t.tasks.doneBy}</span>
                                    <bdi>{row.completedByName}</bdi>
                                </span>
                                {row.photoMediaId !== null ? <PhotoLink mediaId={row.photoMediaId} /> : null}
                            </div>
                        ) : null}
                        {row.canReview ? (
                            <div className="mt-1 flex justify-end">
                                <ReviewActions instanceId={row.instanceId} />
                            </div>
                        ) : row.status === "completed" ? (
                            <span className="text-xs text-muted-foreground">{t.tasks.needsAnotherReviewer}</span>
                        ) : null}
                    </CardContent>
                </Card>
            ))}
        </div>
    );
}
