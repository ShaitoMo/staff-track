import { PhotoLink } from "@/components/tasks/photo-link";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Dictionary } from "@/i18n/dictionaries";
import { getI18n } from "@/i18n/server";
import { localText } from "@/lib/bilingual";
import { formatDay } from "@/lib/coverage-rows";
import { TaskOutcome, TaskOutcomeKind, taskOutcome } from "@/lib/profile-record";
import type { TaskRecordView } from "@/types/task-record";

// loudness as on attendance: on time is the quietest, a slip is amber, red is what went undone or was declined
const OUTCOME_STYLES: Record<TaskOutcomeKind, { variant: "ghost" | "outline" | "warning" | "destructive"; className?: string }> = {
    on_time: { variant: "ghost", className: "overflow-visible px-0 font-normal text-muted-foreground" },
    done_late: { variant: "warning" },
    missed: { variant: "destructive" },
    still_overdue: { variant: "destructive" },
    declined: { variant: "destructive" },
    not_done_yet: { variant: "outline", className: "border-dashed font-normal text-muted-foreground" },
};

/** How a task turned out, and by how much it slipped. */
export function OutcomeBadge({ outcome: { kind, daysLate }, t }: { outcome: TaskOutcome; t: Dictionary }) {
    const { variant, className } = OUTCOME_STYLES[kind];

    return (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Badge variant={variant} className={className}>
                {kind === "done_late" ? t.profile.doneLate(daysLate) : t.profile.outcome[kind]}
            </Badge>
            {kind === "declined" && daysLate > 0 ? <span className="text-xs text-muted-foreground">{t.profile.sentLate(daysLate)}</span> : null}
        </span>
    );
}

/** Every task on someone's record for the month: a table, or one stacked row each on a phone. */
export async function TaskRecord({
    tasks,
    today,
    caption,
    showBranch,
}: {
    tasks: TaskRecordView[];
    today: string;
    caption: string;
    showBranch: boolean;
}) {
    const { t, locale } = await getI18n();
    const rows = tasks.map((task) => ({
        task,
        outcome: taskOutcome(task, today),
        title: localText(task.title, task.titleAr, locale),
        // only what sets this row apart: the branch when there are several, and work they reported themselves
        note: [
            showBranch ? localText(task.branchName, task.branchNameAr, locale) : null,
            task.selfReported ? t.profile.selfReported : null,
        ].filter((part) => part !== null).join(" · "),
    }));
    const photoItem = (row: (typeof rows)[number]) => `${row.title}, ${formatDay(row.task.dueDate, locale)}`;
    const name = (row: (typeof rows)[number]) => (
        <>
            <span className="font-medium"><bdi>{row.title}</bdi></span>
            {row.note !== "" ? <span className="block text-xs text-muted-foreground"><bdi>{row.note}</bdi></span> : null}
        </>
    );

    return (
        <>
            <ul className="divide-y divide-border rounded-lg border border-border bg-card md:hidden">
                {rows.map((row) => (
                    <li key={row.task.instanceId} className="flex flex-col gap-1.5 px-4 py-3 text-sm">
                        <div>{name(row)}</div>
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                            <span className="text-muted-foreground">{formatDay(row.task.dueDate, locale)}</span>
                            <OutcomeBadge outcome={row.outcome} t={t} />
                        </div>
                        {row.task.photoMediaId !== null ? (
                            <PhotoLink mediaId={row.task.photoMediaId} item={photoItem(row)} className="inline-flex w-fit items-center py-1 text-sm text-primary hover:underline [@media(pointer:coarse)]:min-h-11" />
                        ) : null}
                    </li>
                ))}
            </ul>
            <div className="hidden overflow-x-auto rounded-lg border border-border bg-card md:block">
                <Table>
                    <TableCaption className="sr-only">{caption}</TableCaption>
                    <TableHeader>
                        <TableRow>
                            <TableHead scope="col">{t.profile.due}</TableHead>
                            <TableHead scope="col">{t.profile.task}</TableHead>
                            <TableHead scope="col">{t.profile.result}</TableHead>
                            <TableHead scope="col">{t.profile.photo}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.map((row) => (
                            <TableRow key={row.task.instanceId}>
                                <TableCell>{formatDay(row.task.dueDate, locale)}</TableCell>
                                <TableCell className="whitespace-normal">{name(row)}</TableCell>
                                <TableCell><OutcomeBadge outcome={row.outcome} t={t} /></TableCell>
                                <TableCell>{row.task.photoMediaId !== null ? <PhotoLink mediaId={row.task.photoMediaId} item={photoItem(row)} className="inline-block py-1 text-xs text-primary hover:underline" /> : "—"}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
        </>
    );
}
