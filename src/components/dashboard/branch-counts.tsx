import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import type { BranchSummary } from "@/components/dashboard/gap-text";
import { NoRows, Panel } from "@/components/profile/panel";
import type { Dictionary } from "@/i18n/dictionaries";
import { cn } from "@/lib/utils";

interface Count {
    count: number;
    text: string;
    /** Waiting on the viewer, so it reads in ink while the rest stays muted. */
    waiting?: boolean;
}

/** A row per branch: its name, its non-zero counts, and the page behind them. */
function CountRows({ rows, none }: { rows: { branchId: number; name: string; href: string; counts: Count[] }[]; none: string }) {
    return (
        <ul className="divide-y divide-border border-t border-border">
            {rows.map(({ branchId, name, href, counts }) => {
                const shown = counts.filter((item) => item.count > 0);

                return (
                    <li key={branchId}>
                        <Link href={href} className="group flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-sm -outline-offset-2">
                            <span className="inline-flex shrink-0 items-center gap-0.5 font-medium underline-offset-4 group-hover:text-primary group-hover:underline">
                                <bdi>{name}</bdi>
                                <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground rtl:rotate-180" />
                            </span>
                            <span className="flex flex-wrap justify-end gap-x-3 text-end text-muted-foreground tabular-nums">
                                {shown.length === 0
                                    ? none
                                    : shown.map((item) => (
                                          <span key={item.text} className={cn(item.waiting && "font-medium text-foreground")}>
                                              {item.text}
                                          </span>
                                      ))}
                            </span>
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}

export function TasksDue({ branches, date, t }: { branches: BranchSummary[]; date: string; t: Dictionary }) {
    return (
        <Panel id="tasks-due" heading="h2" title={t.dashboard.tasksDue}>
            <CountRows
                none={t.dashboard.nothingDue}
                rows={branches.map(({ branchId, name, stats: { tasks } }) => ({
                    branchId,
                    name,
                    href: `/tasks?view=instances&branch=${branchId}&date=${date}`,
                    counts: [
                        { count: tasks.completed, text: t.dashboard.toReview(tasks.completed), waiting: true },
                        { count: tasks.pending, text: t.dashboard.pending(tasks.pending) },
                        { count: tasks.verified, text: t.dashboard.verified(tasks.verified) },
                        { count: tasks.rejected, text: t.dashboard.rejected(tasks.rejected) },
                    ],
                }))}
            />
        </Panel>
    );
}

/** Only judged once the day is past: imports lag it, so before that this says so instead of showing zeros. */
export function AttendanceCounts({ branches, date, attendanceIn, t }: { branches: BranchSummary[]; date: string; attendanceIn: boolean; t: Dictionary }) {
    return (
        <Panel id="attendance" heading="h2" title={t.dashboard.attendance}>
            {attendanceIn ? (
                <CountRows
                    none={t.dashboard.noIssues}
                    rows={branches.map(({ branchId, name, stats: { attendance } }) => ({
                        branchId,
                        name,
                        href: `/attendance?branch=${branchId}&date=${date}`,
                        counts: [
                            { count: attendance.no_shows, text: t.dashboard.noShows(attendance.no_shows), waiting: true },
                            { count: attendance.incomplete_punches, text: t.dashboard.missingPunches(attendance.incomplete_punches), waiting: true },
                            { count: attendance.late_arrivals, text: t.dashboard.late(attendance.late_arrivals) },
                            { count: attendance.early_departures, text: t.dashboard.leftEarly(attendance.early_departures) },
                        ],
                    }))}
                />
            ) : (
                <NoRows>{t.dashboard.notImportedYet}</NoRows>
            )}
        </Panel>
    );
}
