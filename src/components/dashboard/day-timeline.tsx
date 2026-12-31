import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { fillHref, gapText, type BranchSummary } from "@/components/dashboard/gap-text";
import type { Dictionary } from "@/i18n/dictionaries";
import { isolate } from "@/i18n/locales";
import {
    DayClock,
    elapsedShare,
    hasGap,
    hourTicks,
    percentOf,
    STEP_MINUTES,
    TimelineBar,
    timelineBars,
    TimelineRange,
    timelineRange,
} from "@/lib/day-timeline";
import { NEEDS_DOT } from "@/lib/schedule-grid";
import { cn } from "@/lib/utils";

/** Past this many, seats stop being countable at a glance and the figures beside them do the work alone. */
const MAX_SEATS = 24;

/** Close to the end of the hours the "Now" label hangs back from its line, so it stays inside the panel. */
const NOW_LABEL_FLIP = 85;

const clockText = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** One square per person scheduled, a hollow one per person missing: red while the shift can still be filled. The text beside it says the same. */
function Seats({ filled, short, over }: { filled: number; short: number; over: boolean }) {
    if (filled + short === 0 || filled + short > MAX_SEATS) return null;

    return (
        <span aria-hidden="true" className="flex flex-wrap gap-1">
            {Array.from({ length: filled + short }, (_, index) => (
                <span key={index} className={cn("size-2.5 rounded-[2px]", index < filled ? "bg-foreground" : cn("border-[1.5px] bg-card", over ? "border-muted-foreground" : "border-destructive"))} />
            ))}
        </span>
    );
}

function PeriodBar({ bar, clock, href, managerRoleId, t }: { bar: TimelineBar; clock: DayClock; href: string; managerRoleId: number | undefined; t: Dictionary }) {
    const { period } = bar;
    const elapsed = elapsedShare(period, clock);
    const over = elapsed === 1;
    const running = elapsed > 0 && !over;
    const short = period.shortages.reduce((sum, item) => sum + item.short, 0);

    return (
        <li
            className="min-w-0 md:col-(--bar-columns) md:row-(--bar-lane) md:pe-1"
            style={{ "--bar-columns": `${bar.columnStart} / ${bar.columnEnd}`, "--bar-lane": bar.lane } as CSSProperties}
        >
            <Link
                href={href}
                className="relative flex h-full items-center gap-2 bg-card py-3 text-sm transition-colors md:overflow-hidden md:rounded-md md:border md:border-border md:px-3 md:py-2 md:hover:border-muted-foreground"
            >
                {/* what has gone by, its edge carrying the axis's now line through the bar: measured on the grid cell, which is wider than this box by its gap and borders. A phone has no axis, so it says "Now" or "Ended" instead */}
                {elapsed > 0 ? (
                    <span
                        aria-hidden="true"
                        className={cn("absolute inset-y-0 start-0 hidden bg-muted md:block", running && "border-e border-foreground")}
                        style={{ width: over ? "100%" : `calc(${elapsed} * (100% + 6px))` }}
                    />
                ) : null}
                <span className="relative flex min-w-0 flex-1 flex-col gap-1.5 self-start">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="font-medium">{period.name === null ? t.dashboard.otherHours : <bdi>{period.name}</bdi>}</span>
                        <span className="flex items-baseline gap-2 text-xs">
                            {running ? <span className="font-medium md:sr-only">{t.dashboard.now}</span> : null}
                            {over ? <span className="text-muted-foreground md:sr-only">{t.dashboard.ended}</span> : null}
                            <bdi dir="ltr" className="font-mono text-muted-foreground tabular-nums">
                                {period.start}–{period.end}
                            </bdi>
                        </span>
                    </span>
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <Seats filled={period.staffCount} short={short} over={over} />
                        <span className="text-muted-foreground">{period.staffCount === 0 ? t.dashboard.nobodyScheduled : t.dashboard.scheduled(period.staffCount)}</span>
                        {period.managers.length > 0 ? <span>{t.dashboard.managerList(period.managers.map(isolate).join(t.common.listSeparator))}</span> : null}
                    </span>
                    {hasGap(period) ? (
                        <span className={cn("flex items-baseline gap-1.5", over && "text-muted-foreground")}>
                            {over ? null : <span aria-hidden="true" className={cn(NEEDS_DOT, "-translate-y-0.5")} />}
                            {gapText(period, managerRoleId, t)}
                        </span>
                    ) : null}
                </span>
                <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground md:hidden rtl:rotate-180" />
            </Link>
        </li>
    );
}

/** The hours along the top, and on today where the clock stands. */
function Axis({ range, now, t }: { range: TimelineRange; now: number | null; t: Dictionary }) {
    const nowAt = now === null ? 0 : percentOf(now, range);

    return (
        <div className="hidden px-4 md:block">
            <div className={cn("relative ms-40 font-mono text-xs text-muted-foreground tabular-nums", now === null ? "h-6" : "h-11")}>
                {hourTicks(range).map((minutes) => (
                    <span key={minutes} aria-hidden="true" className="absolute bottom-0 border-s border-border ps-1.5 pb-1" style={{ insetInlineStart: `${percentOf(minutes, range)}%` }}>
                        <bdi dir="ltr">{clockText(minutes)}</bdi>
                    </span>
                ))}
                {now !== null ? (
                    <span
                        className="absolute top-0 rounded-sm bg-foreground px-1.5 py-0.5 font-sans font-medium whitespace-nowrap text-background"
                        style={nowAt > NOW_LABEL_FLIP ? { insetInlineEnd: `${100 - nowAt}%` } : { insetInlineStart: `${nowAt}%` }}
                    >
                        {t.dashboard.now} <bdi dir="ltr" className="font-mono">{clockText(now)}</bdi>
                    </span>
                ) : null}
            </div>
        </div>
    );
}

/**
 * The day on one clock: a row per branch, a bar per period from its start to its end, so a hole
 * shows at the hour it happens. Everything is who is *scheduled*, never who is in. On a phone the
 * axis goes and each branch's periods stack in time order; it is the same list either way.
 */
export function DayTimeline({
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
    const range = timelineRange(branches.map((branch) => branch.day));
    const now = clock.kind === "today" && range !== null && clock.now >= range.start && clock.now <= range.end ? clock.now : null;
    const scheduled = branches.reduce((sum, branch) => sum + branch.day.staffCount, 0);
    const columns = range === null ? 1 : (range.end - range.start) / STEP_MINUTES;

    return (
        <section aria-labelledby="day-shifts" className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 px-4 py-2">
                <h2 id="day-shifts" className="text-base font-medium">{t.dashboard.shifts}</h2>
                {branches.length > 1 ? <span className="text-sm text-muted-foreground tabular-nums">{t.dashboard.scheduled(scheduled)}</span> : null}
            </div>
            {range !== null ? <Axis range={range} now={now} t={t} /> : null}
            <div className="relative">
                {range !== null ? (
                    <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 start-44 end-4 hidden md:block">
                        {hourTicks(range).map((minutes) => (
                            <span key={minutes} className="absolute inset-y-0 border-s border-border" style={{ insetInlineStart: `${percentOf(minutes, range)}%` }} />
                        ))}
                        {now !== null ? <span className="absolute inset-y-0 border-s border-foreground" style={{ insetInlineStart: `${percentOf(now, range)}%` }} /> : null}
                    </div>
                ) : null}
                <ul className="divide-y divide-border border-t border-border">
                    {branches.map(({ branchId, name, day }) => {
                        const schedule = `/schedule?branch=${branchId}&week=${week}`;

                        return (
                            <li key={branchId} className="relative flex flex-col gap-2 px-4 py-3 md:flex-row md:gap-0">
                                <div className="flex shrink-0 items-baseline justify-between gap-3 md:w-40 md:flex-col md:items-start md:justify-start md:gap-0.5 md:pe-4 md:pt-2">
                                    <h3 className="min-w-0 text-base font-medium">
                                        <Link
                                            href={schedule}
                                            className="inline-flex items-center gap-0.5 underline-offset-4 hover:text-primary hover:underline [@media(pointer:coarse)]:min-h-11"
                                        >
                                            <bdi>{name}</bdi>
                                            <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
                                        </Link>
                                    </h3>
                                    <p className="text-sm text-muted-foreground tabular-nums">{t.dashboard.scheduled(day.staffCount)}</p>
                                </div>
                                {range === null || day.periods.length === 0 ? (
                                    <p className="relative self-center bg-card py-2 text-sm text-muted-foreground md:pe-2">{t.dashboard.nobodyAndNoRequirement}</p>
                                ) : (
                                    <ul
                                        className="flex min-w-0 flex-1 flex-col divide-y divide-border md:grid md:gap-y-2 md:divide-y-0 md:grid-cols-[repeat(var(--day-columns),minmax(0,1fr))] md:gap-x-0"
                                        style={{ "--day-columns": columns } as CSSProperties}
                                    >
                                        {timelineBars(day.periods, range).map((bar) => {
                                            const canFill = hasGap(bar.period) && elapsedShare(bar.period, clock) < 1;
                                            return (
                                                <PeriodBar
                                                    key={bar.period.periodId ?? "custom"}
                                                    bar={bar}
                                                    clock={clock}
                                                    href={canFill ? fillHref({ branchId, period: bar.period, date, week, managerRoleId }) : schedule}
                                                    managerRoleId={managerRoleId}
                                                    t={t}
                                                />
                                            );
                                        })}
                                    </ul>
                                )}
                            </li>
                        );
                    })}
                </ul>
            </div>
        </section>
    );
}
