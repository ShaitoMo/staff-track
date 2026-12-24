import type { Locale } from "@/i18n/locales";
import { localText } from "@/lib/bilingual";
import { BranchScheduleShift, BranchScheduleView } from "@/types/shift";

/** One of the viewer's own shifts, from whichever branch it is at. */
export interface MyShift {
    shiftId: number;
    date: string;
    startTime: string;
    endTime: string;
    periodName: string | null;
    registerName: string | null;
    branchName: string;
}

export interface RosterPerson {
    shiftId: number;
    userId: number;
    name: string;
    roleName: string;
    registerName: string | null;
    startTime: string;
    endTime: string;
}

/** A period on one day with whoever works it; `periodId` and `name` are null for shifts on custom hours. */
export interface RosterGroup {
    /** Unique within a day, unlike `name` — a branch can have its own period named like a chain-wide one. */
    periodId: number | null;
    name: string | null;
    people: RosterPerson[];
}

export interface RosterDay {
    date: string;
    groups: RosterGroup[];
}

/** The schedule with its branch and periods named in the viewer's language; each shift's role is named by `branchRoster`. */
export function localizeSchedule(schedule: BranchScheduleView, locale: Locale): BranchScheduleView {
    return {
        ...schedule,
        branch_name: localText(schedule.branch_name, schedule.branch_name_ar, locale),
        periods: schedule.periods.map((period) => ({ ...period, name: localText(period.name, period.name_ar, locale) })),
    };
}

function periodNames(schedule: BranchScheduleView): Map<number, string> {
    return new Map(schedule.periods.map((period) => [period.period_id, period.name]));
}

function byDateThenStart(a: { date: string; startTime: string }, b: { date: string; startTime: string }): number {
    return a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime);
}

/** The viewer's shifts across every branch schedule fetched, in the order they happen. */
export function myShifts(schedules: BranchScheduleView[], userId: number): MyShift[] {
    return schedules
        .flatMap((schedule) => {
            const names = periodNames(schedule);
            return schedule.shifts
                .filter((shift) => shift.user_id === userId)
                .map((shift): MyShift => ({
                    shiftId: shift.shift_id,
                    date: shift.shift_date,
                    startTime: shift.start_time,
                    endTime: shift.end_time,
                    periodName: shift.period_id === null ? null : names.get(shift.period_id) ?? null,
                    registerName: shift.register_name,
                    branchName: schedule.branch_name,
                }));
        })
        .toSorted(byDateThenStart);
}

function toPerson(shift: BranchScheduleShift, locale: Locale): RosterPerson {
    return {
        shiftId: shift.shift_id,
        userId: shift.user_id,
        name: shift.user_name,
        roleName: localText(shift.role_name, shift.role_name_ar, locale),
        registerName: shift.register_name,
        startTime: shift.start_time,
        endTime: shift.end_time,
    };
}

/**
 * Who works each day, grouped by period in the branch's own order, custom-hours shifts last.
 * Periods nobody works that day are left out; a day with no one has no groups.
 */
export function branchRoster(schedule: BranchScheduleView, dates: string[], locale: Locale = "en"): RosterDay[] {
    return dates.map((date) => {
        const shifts = schedule.shifts.filter((shift) => shift.shift_date === date);
        const byName = (a: RosterPerson, b: RosterPerson) => a.name.localeCompare(b.name);

        const groups: RosterGroup[] = schedule.periods
            .map((period) => ({
                periodId: period.period_id,
                name: period.name,
                people: shifts.filter((shift) => shift.period_id === period.period_id).map((shift) => toPerson(shift, locale)).toSorted(byName),
            }))
            .filter((group) => group.people.length > 0);

        // A shift whose period no longer applies to the branch still shows, with its own hours.
        const known = new Set(schedule.periods.map((period) => period.period_id));
        const custom = shifts
            .filter((shift) => shift.period_id === null || !known.has(shift.period_id))
            .map((shift) => toPerson(shift, locale))
            .toSorted((a, b) => a.startTime.localeCompare(b.startTime) || byName(a, b));

        return { date, groups: custom.length > 0 ? [...groups, { periodId: null, name: null, people: custom }] : groups };
    });
}
