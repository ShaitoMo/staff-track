import type { BranchDay, DayPeriod } from "@/lib/dashboard-day";

/** The grid's step: a bar starts and ends on a quarter of an hour. */
export const STEP_MINUTES = 15;

const MINUTES_IN_HOUR = 60;

export function minutesOf(time: string): number {
    return Number(time.slice(0, 2)) * MINUTES_IN_HOUR + Number(time.slice(3, 5));
}

/** The hours every branch's lane shares, in minutes from midnight, on whole hours. */
export interface TimelineRange {
    start: number;
    end: number;
}

/** From the first period's start to the last one's end across the branches; null when no branch has a period. */
export function timelineRange(days: BranchDay[]): TimelineRange | null {
    const periods = days.flatMap((day) => day.periods);

    if (periods.length === 0) return null;

    return {
        start: Math.floor(Math.min(...periods.map((period) => minutesOf(period.start))) / MINUTES_IN_HOUR) * MINUTES_IN_HOUR,
        end: Math.ceil(Math.max(...periods.map((period) => minutesOf(period.end))) / MINUTES_IN_HOUR) * MINUTES_IN_HOUR,
    };
}

/** How far along the range a minute falls, 0 to 100. */
export function percentOf(minutes: number, range: TimelineRange): number {
    return ((minutes - range.start) / (range.end - range.start)) * 100;
}

/** The labelled hours: each one on a short range, every second one on a long range. The range's own end has no room for a label. */
export function hourTicks(range: TimelineRange): number[] {
    const step = (range.end - range.start > 10 * MINUTES_IN_HOUR ? 2 : 1) * MINUTES_IN_HOUR;
    const count = Math.ceil((range.end - range.start) / step);
    return Array.from({ length: count }, (_, index) => range.start + index * step);
}

export interface TimelineBar {
    period: DayPeriod;
    /** Grid lines, from 1. */
    columnStart: number;
    columnEnd: number;
    /** From 1; periods whose hours overlap sit in separate lanes. */
    lane: number;
}

/** Each period's place on the grid, earliest first, in the first lane that is free by then. */
export function timelineBars(periods: DayPeriod[], range: TimelineRange): TimelineBar[] {
    const laneEnds: number[] = [];

    return periods
        .toSorted((a, b) => minutesOf(a.start) - minutesOf(b.start) || minutesOf(a.end) - minutesOf(b.end))
        .map((period) => {
            const columnStart = Math.floor((minutesOf(period.start) - range.start) / STEP_MINUTES) + 1;
            const columnEnd = Math.max(columnStart + 1, Math.ceil((minutesOf(period.end) - range.start) / STEP_MINUTES) + 1);
            const free = laneEnds.findIndex((end) => end <= columnStart);
            const lane = free === -1 ? laneEnds.length : free;
            laneEnds[lane] = columnEnd;
            return { period, columnStart, columnEnd, lane: lane + 1 };
        });
}

/** The day being looked at against today; on today, `now` is the branch clock in minutes. */
export type DayClock = { kind: "past" } | { kind: "today"; now: number } | { kind: "future" };

/** How much of a period has gone by, 0 to 1. */
export function elapsedShare(period: Pick<DayPeriod, "start" | "end">, clock: DayClock): number {
    if (clock.kind !== "today") return clock.kind === "past" ? 1 : 0;

    const start = minutesOf(period.start);
    return Math.min(1, Math.max(0, (clock.now - start) / (minutesOf(period.end) - start)));
}

/** A period still to be filled: short of a role, or with no manager on it. Custom hours require nobody, so they are never a gap. */
export function hasGap(period: DayPeriod): boolean {
    return period.periodId !== null && (period.shortages.length > 0 || period.managers.length === 0);
}

export interface GapToFill<T> {
    branch: T;
    period: DayPeriod;
    running: boolean;
}

/** The gaps that can still be filled, soonest first. A period already over is left out: nobody can be added to it in time. */
export function gapsToFill<T extends { day: BranchDay }>(branches: T[], clock: DayClock): GapToFill<T>[] {
    return branches
        .flatMap((branch) =>
            branch.day.periods
                .filter((period) => hasGap(period) && elapsedShare(period, clock) < 1)
                .map((period) => ({ branch, period, running: elapsedShare(period, clock) > 0 })),
        )
        .toSorted((a, b) => minutesOf(a.period.start) - minutesOf(b.period.start));
}
