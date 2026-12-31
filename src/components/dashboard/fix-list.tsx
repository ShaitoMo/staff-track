import Link from "next/link";
import { fillHref, gapText, type BranchSummary } from "@/components/dashboard/gap-text";
import { NoRows, Panel } from "@/components/profile/panel";
import { buttonVariants } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { DayClock, gapsToFill } from "@/lib/day-timeline";
import { NEEDS_DOT } from "@/lib/schedule-grid";
import { TOUCH_HEIGHT } from "@/lib/touch";
import { cn } from "@/lib/utils";

interface FixRow {
    key: string;
    /** When it starts, or "Now"; absent for what belongs to the whole day. */
    when?: React.ReactNode;
    title: React.ReactNode;
    detail: string;
    /** A red dot, for what no bar above already marks. */
    urgent?: boolean;
    action: string;
    href: string;
}

/**
 * What needs someone, soonest first, each with the page that fixes it. Unfilled periods while they
 * can still be filled; no-shows and missing punches only once the day is past, since before the
 * clock's import their zeros would read as good news. Tasks waiting for review come last: no hour presses them.
 */
export function FixList({
    branches,
    clock,
    date,
    week,
    managerRoleId,
    t,
}: {
    branches: BranchSummary[];
    clock: DayClock;
    date: string;
    week: string;
    managerRoleId: number | undefined;
    t: Dictionary;
}) {
    const gaps = gapsToFill(branches, clock);
    const slots = gaps.reduce((sum, gap) => sum + gap.period.shortages.reduce((total, item) => total + item.short, 0), 0);

    const rows: FixRow[] = [
        ...gaps.map(({ branch, period, running }): FixRow => ({
            key: `${branch.branchId}-${period.periodId ?? "custom"}`,
            when: running ? <span className="font-medium">{t.dashboard.now}</span> : <bdi dir="ltr" className="font-mono tabular-nums">{period.start}</bdi>,
            title: (
                <>
                    <bdi>{branch.name}</bdi> · {period.name === null ? t.dashboard.otherHours : <bdi>{period.name}</bdi>}
                </>
            ),
            detail: gapText(period, managerRoleId, t),
            action: t.dashboard.fillShift,
            href: fillHref({ branchId: branch.branchId, period, date, week, managerRoleId }),
        })),
        ...(clock.kind === "past" ? branches : [])
            .filter(({ stats }) => stats.attendance.no_shows + stats.attendance.incomplete_punches > 0)
            .map(({ branchId, name, stats }): FixRow => ({
                key: `attendance-${branchId}`,
                title: <bdi>{name}</bdi>,
                detail: [
                    stats.attendance.no_shows > 0 ? t.dashboard.noShows(stats.attendance.no_shows) : null,
                    stats.attendance.incomplete_punches > 0 ? t.dashboard.missingPunches(stats.attendance.incomplete_punches) : null,
                ]
                    .filter((part) => part !== null)
                    .join(" · "),
                urgent: true,
                action: t.dashboard.openAttendance,
                href: `/attendance?branch=${branchId}&date=${date}`,
            })),
        ...branches
            .filter(({ stats }) => stats.tasks.completed > 0)
            .map(({ branchId, name, stats }): FixRow => ({
                key: `review-${branchId}`,
                title: <bdi>{name}</bdi>,
                detail: t.dashboard.tasksToReview(stats.tasks.completed),
                action: t.dashboard.review,
                href: `/tasks?view=instances&branch=${branchId}&date=${date}&status=completed`,
            })),
    ];
    // rows without a time keep the column's space, so every title starts on one line
    const timed = rows.some((row) => row.when !== undefined);

    return (
        <Panel
            id="to-fix"
            heading="h2"
            title={t.dashboard.toFix}
            aside={slots > 0 ? <span className="text-sm text-muted-foreground tabular-nums">{t.dashboard.slotsShort(slots)}</span> : null}
        >
            {rows.length === 0 ? (
                <NoRows>{t.dashboard.nothingToFix}</NoRows>
            ) : (
                <ul className="divide-y divide-border border-t border-border">
                    {rows.map(({ key, when, title, detail, urgent, action, href }) => (
                        <li key={key} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                            {timed ? <span className="w-12 shrink-0 self-start">{when}</span> : null}
                            <div className="min-w-0 flex-1">
                                <p id={`fix-${key}`} className="font-medium">{title}</p>
                                <p className="flex items-center gap-1.5 text-muted-foreground">
                                    {urgent ? <span aria-hidden="true" className={NEEDS_DOT} /> : null}
                                    {detail}
                                </p>
                            </div>
                            <Link
                                id={`fix-${key}-action`}
                                href={href}
                                aria-labelledby={`fix-${key}-action fix-${key}`}
                                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "shrink-0", TOUCH_HEIGHT)}
                            >
                                {action}
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </Panel>
    );
}
