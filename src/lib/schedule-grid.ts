import { weekDates } from "@/lib/coverage-rows";
import { CoverageRequirementView } from "@/types/coverage-requirement";
import { Register } from "@/types/register";
import { byRegisterName } from "@/lib/register-order";
import { Role } from "@/types/role";
import { ShiftView } from "@/types/shift";
import { ShiftPeriodView } from "@/types/shift-period";
import { SafeUser } from "@/types/user";

/**
 * The small red mark for "still needs someone": the schedule's count line and phone day strip, the
 * auto-fill review and the dashboard. A dot, not a fill, so a short week never turns the page pink.
 */
export const NEEDS_DOT = "inline-block size-1.5 shrink-0 rounded-full bg-destructive";

/** Someone on a shift, as a box in the grid. */
export interface SchedulePerson {
    shiftId: number;
    userId: number;
    /** the role this shift is worked as */
    roleId: number;
    name: string;
    registerId: number | null;
    registerName: string | null;
}

export interface RoleCell {
    date: string;
    people: SchedulePerson[];
    required: number;
    /** Distinct people, matching how coverage counts — one person twice in a slot covers it once. */
    scheduled: number;
    shortfall: number;
}

export interface RoleRow {
    roleId: number;
    roleName: string;
    periodId: number;
    periodName: string;
    cells: RoleCell[];
}

export interface RegisterSeat {
    registerId: number;
    name: string;
}

/** The registers nobody works for one (date, period), offered by the grid's Add picker and register tags. */
export interface OpenRegisterCell {
    date: string;
    open: RegisterSeat[];
}

export interface OpenRegisterRow {
    periodId: number;
    cells: OpenRegisterCell[];
}

/** A shift with custom hours — it belongs to no period, so it has no cell. */
export interface OtherShift {
    shiftId: number;
    name: string;
    date: string;
    startTime: string;
    endTime: string;
}

export interface StaffMember {
    userId: number;
    name: string;
    roleIds: number[];
}

/** Whether `member` may be put in a row of `roleId`: anyone holding it, whichever of their roles. */
export function canFill(member: StaffMember, roleId: number): boolean {
    return member.roleIds.includes(roleId);
}

/** The one key format for a (day, period) slot — the server builds with it and the grid reads with it. */
export function slotKey(date: string, periodId: number): string {
    return `${date}:${periodId}`;
}

function nameOf(names: Map<number, string>, userId: number): string {
    return names.get(userId) ?? `#${userId}`;
}

/** The week's lookups, built once in indexWeek and shared by every builder below. */
export interface WeekIndex {
    names: Map<number, string>;
    /** Period-based shifts by slotKey(date, periodId), each as a chip, sorted by name. */
    slots: Map<string, SchedulePerson[]>;
}

export function indexWeek(shifts: ShiftView[], users: SafeUser[], registers: Register[]): WeekIndex {
    const names = new Map(users.map((user) => [user.userId, user.name]));
    const registerNames = new Map(registers.map((register) => [register.registerId, register.name]));
    const slots = new Map<string, SchedulePerson[]>();

    for (const shift of shifts) {
        if (shift.period_id === null) continue;

        const key = slotKey(shift.shift_date, shift.period_id);
        const people = slots.get(key) ?? [];
        people.push({
            shiftId: shift.shift_id,
            userId: shift.user_id,
            roleId: shift.role_id,
            name: nameOf(names, shift.user_id),
            registerId: shift.register_id,
            registerName: shift.register_id === null ? null : registerNames.get(shift.register_id) ?? null,
        });
        slots.set(key, people);
    }

    for (const people of slots.values()) {
        people.sort((a, b) => a.name.localeCompare(b.name));
    }

    return { names, slots };
}

/**
 * One row per period × role that has a requirement or anyone scheduled this week, one cell per day.
 * Period-first, in the order `periods` arrives (sortPeriods), so a period's roles sit together.
 * A shift sits in the row of the role it's worked as, the same role coverage counts it toward.
 * Roles not in `roles` (e.g. owner, hidden from a manager) get no row. Roles in `alwaysRoleIds` get a
 * row in every period even with neither, so the editing grid always has somewhere to add a person.
 */
export function buildRoleRows(
    shifts: ShiftView[],
    week: WeekIndex,
    roles: Role[],
    periods: ShiftPeriodView[],
    requirements: CoverageRequirementView[],
    weekStart: string,
    alwaysRoleIds: number[] = [],
): RoleRow[] {
    const dates = weekDates(weekStart);
    const { slots } = week;

    const required = new Map(
        requirements.map((requirement) => [`${requirement.role.roleId}:${requirement.period.periodId}`, requirement.requiredCount]),
    );
    const staffed = new Set(
        shifts.flatMap((shift) => (shift.period_id === null ? [] : [`${shift.role_id}:${shift.period_id}`])),
    );

    const sortedRoles = roles.toSorted((a, b) => a.name.localeCompare(b.name));

    return periods.flatMap((period) =>
        sortedRoles
            .filter((role) => alwaysRoleIds.includes(role.roleId) || required.has(`${role.roleId}:${period.periodId}`) || staffed.has(`${role.roleId}:${period.periodId}`))
            .map((role): RoleRow => ({
                roleId: role.roleId,
                roleName: role.name,
                periodId: period.periodId,
                periodName: period.name,
                cells: dates.map((date): RoleCell => {
                    const people = (slots.get(slotKey(date, period.periodId)) ?? [])
                        .filter((person) => person.roleId === role.roleId);
                    const needed = required.get(`${role.roleId}:${period.periodId}`) ?? 0;
                    const scheduled = new Set(people.map((person) => person.userId)).size;
                    return { date, people, required: needed, scheduled, shortfall: Math.max(0, needed - scheduled) };
                }),
            })),
    );
}

/**
 * Roles whose people work a register this week. No role is tied to registers in the data, so this
 * is read from the schedule itself; the grid offers register choices only on these rows, or on
 * every row while nobody is on a register yet (so an empty week can still be started).
 */
export function rolesOnRegisters(shifts: ShiftView[]): number[] {
    return [...new Set(shifts.flatMap((shift) => (shift.register_id === null ? [] : [shift.role_id])))];
}

/** One row per period, every day: the registers still free in each slot. */
export function buildOpenRegisterRows(
    week: WeekIndex,
    registers: Register[],
    periods: ShiftPeriodView[],
    weekStart: string,
): OpenRegisterRow[] {
    const dates = weekDates(weekStart);
    const { slots } = week;
    const sortedRegisters = registers.toSorted(byRegisterName);

    return periods.map((period) => ({
        periodId: period.periodId,
        cells: dates.map((date): OpenRegisterCell => {
            const people = slots.get(slotKey(date, period.periodId)) ?? [];
            const taken = new Set(people.map((person) => person.registerId));

            return {
                date,
                open: sortedRegisters
                    .filter((register) => !taken.has(register.registerId))
                    .map((register) => ({ registerId: register.registerId, name: register.name })),
            };
        }),
    }));
}

/**
 * Shifts the period grid doesn't show: custom hours, and shifts on a period that's no longer
 * offered here (deactivated), which would otherwise vanish. Same rule as the staff roster.
 */
export function toOtherShifts(shifts: ShiftView[], week: WeekIndex, periods: Pick<ShiftPeriodView, "periodId">[]): OtherShift[] {
    const shown = new Set(periods.map((period) => period.periodId));

    return shifts.flatMap((shift) =>
        shift.period_id !== null && shown.has(shift.period_id)
            ? []
            : [{
                shiftId: shift.shift_id,
                name: nameOf(week.names, shift.user_id),
                date: shift.shift_date,
                startTime: shift.start_time,
                endTime: shift.end_time,
            }],
    );
}

/** Active people only — someone switched off can't be given new shifts, though their old ones still show. */
export function toStaff(users: SafeUser[]): StaffMember[] {
    return users
        .filter((user) => user.isActive)
        .map(({ userId, name, roleIds }) => ({ userId, name, roleIds }))
        .toSorted((a, b) => a.name.localeCompare(b.name));
}

/**
 * Who the week is still missing — the line above the grid. Split at today, since a day that is over
 * can't be filled any more. Roles only: registers are chosen per person, not tracked as gaps.
 */
export interface WeekSummary {
    /** People missing from today on. */
    stillNeeded: number;
    /** People who were missing on days already over. */
    wasShort: number;
}

export function summarizeWeek(roleRows: RoleRow[], today: string): WeekSummary {
    const missing = (cells: RoleCell[]) => cells.reduce((total, cell) => total + cell.shortfall, 0);
    const cells = roleRows.flatMap((row) => row.cells);

    return {
        stillNeeded: missing(cells.filter((cell) => cell.date >= today)),
        wasShort: missing(cells.filter((cell) => cell.date < today)),
    };
}
