import { InactiveMarker } from "@/components/tasks/inactive-marker";
import { TaskRowActions } from "@/components/tasks/task-row-actions";
import type { TaskRow } from "@/lib/task-rows";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { getDictionary } from "@/i18n/server";
import { cn } from "@/lib/utils";

/** The phone layout of TaskTable: the table's five columns and its actions do not fit a narrow screen. */
export async function TaskCards({ rows }: { rows: TaskRow[] }) {
    const t = await getDictionary();

    return (
        <div className="flex flex-col gap-3 md:hidden">
            {rows.map((row) => (
                <Card key={row.taskId}>
                    <CardContent className="flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                            <div className="font-medium"><bdi>{row.title}</bdi></div>
                            <Badge variant="outline" className={cn(!row.active && "border-dashed text-muted-foreground")}>
                                {row.active ? t.tasks.active : t.tasks.inactive}
                            </Badge>
                        </div>
                        <div className="text-sm text-muted-foreground"><bdi>{row.branchName}</bdi></div>
                        {row.referenceName !== null ? (
                            <div className="text-sm">
                                <span className="text-muted-foreground">{t.tasks.howItShouldLook} · </span>
                                <bdi>{row.referenceName}</bdi>
                                {row.referenceInactive ? <InactiveMarker label={t.tasks.inactiveMarker} /> : null}
                            </div>
                        ) : null}
                        <div className="text-sm">
                            <span className="text-muted-foreground">{t.tasks.assignedToLead}</span>
                            <span className="capitalize"><bdi>{row.assignee}</bdi></span>
                            {row.assigneeInactive ? <InactiveMarker label={t.tasks.inactiveMarker} /> : null}
                        </div>
                        <div className="text-sm">
                            <span className="text-muted-foreground">{t.tasks.repeatsLead}</span>
                            {row.schedule}
                        </div>
                        <div className="mt-1 flex justify-end">
                            <TaskRowActions taskId={row.taskId} title={row.title} active={row.active} />
                        </div>
                    </CardContent>
                </Card>
            ))}
        </div>
    );
}
