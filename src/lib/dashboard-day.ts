import { MANAGER_ROLE } from "@/lib/rbac";
import { CoverageGapRow } from "@/types/coverage-gap";
import { Role } from "@/types/role";
import { BranchScheduleView } from "@/types/shift";
import { ShiftPeriodView } from "@/types/shift-period";

/** A role still short of its requirement in one period. */
export interface Shortage {
    roleId: number;
    roleName: string;
    short: number;
}

/** One period on the day: who is scheduled, never who is in — attendance lags the day. */
export interface DayPeriod {
    /** Null for the shifts on custom hours, grouped last as 'Other hours'. */
    periodId: number | null;
    name: string | null;
    /** 'HH:MM': the period's own hours, or the span of its shifts when it has none. */
    start: string;
    end: string;
    staffCount: number;
    managers: string[];
    shortages: Shortage[];
}

export interface BranchDay {
    /** Distinct people, so a split shift counts its person once. */
    staffCount: number;
    periods: DayPeriod[];
    /** Every role-slot still unfilled across the day's periods. */
    shortTotal: number;
}

const distinct = (values: (string | number)[]) => new Set(values).size;

/**
 * One branch's day, period by period: how many are scheduled, the scheduled manager(s), and the
 * roles still short of their requirement. A period shows when someone works it or when it is
 * still short — an unstaffed period that's required is the thing a manager most needs to see.
 */
export function branchDay(schedule: BranchScheduleView, date: string, gaps: CoverageGapRow[], roles: Role[], periodHours: ShiftPeriodView[]): BranchDay {
    const shifts = schedule.shifts.filter((shift) => shift.shift_date === date);
    const known = new Set(schedule.periods.map((period) => period.period_id));
    const hours = new Map(periodHours.map((period) => [period.periodId, period]));
    const roleNames = new Map(roles.map((role) => [role.roleId, role.name]));

    const shortagesOf = (periodId: number | null): Shortage[] =>
        gaps
            .filter((gap) => gap.shiftDate === date && gap.periodId === periodId && gap.requiredCount > gap.scheduledCount)
            .map((gap) => ({ roleId: gap.roleId, roleName: roleNames.get(gap.roleId) ?? `#${gap.roleId}`, short: gap.requiredCount - gap.scheduledCount }));

    const groups = [
        ...schedule.periods.map((period) => ({
            periodId: period.period_id as number | null,
            name: period.name as string | null,
            shifts: shifts.filter((shift) => shift.period_id === period.period_id),
        })),
        {
            periodId: null,
            name: null,
            shifts: shifts.filter((shift) => shift.period_id === null || !known.has(shift.period_id)),
        },
    ];

    const spanOf = (group: (typeof groups)[number]) => {
        const own = group.periodId === null ? undefined : hours.get(group.periodId);
        return {
            start: (own?.defaultStart ?? group.shifts.map((shift) => shift.start_time).toSorted()[0] ?? "00:00").slice(0, 5),
            end: (own?.defaultEnd ?? group.shifts.map((shift) => shift.end_time).toSorted().at(-1) ?? "23:59").slice(0, 5),
        };
    };

    const periods = groups
        .map((group) => ({
            periodId: group.periodId,
            name: group.name,
            ...spanOf(group),
            staffCount: distinct(group.shifts.map((shift) => shift.user_id)),
            managers: [
                // whoever holds manager, even on a shift worked as another role
                ...new Set(group.shifts.filter((shift) => shift.user_role_names.includes(MANAGER_ROLE)).map((shift) => shift.user_name)),
            ].toSorted(),
            // requirements are per named period; custom hours have none
            shortages: group.periodId === null ? [] : shortagesOf(group.periodId),
        }))
        .filter((period) => period.staffCount > 0 || period.shortages.length > 0);

    return {
        staffCount: distinct(shifts.map((shift) => shift.user_id)),
        periods,
        shortTotal: periods.reduce((total, period) => total + period.shortages.reduce((sum, item) => sum + item.short, 0), 0),
    };
}
