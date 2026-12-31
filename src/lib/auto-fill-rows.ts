import { blockReason } from "@/lib/scheduling-rules";
import type { ProposalEmployee, ProposedShift, ScheduleProposal, UnfilledSlot } from "@/types/schedule-builder";
import type { ShiftPeriodView } from "@/types/shift-period";

/** A proposed shift as the preview edits it. `id` is fixed when the proposal arrives, so a swap keeps the row in place. */
export interface ProposalRow extends ProposedShift {
    id: number;
}

export interface ProposalPeriodGroup {
    period: ShiftPeriodView;
    rows: ProposalRow[];
    unfilled: UnfilledSlot[];
}

export interface ProposalDay {
    date: string;
    periods: ProposalPeriodGroup[];
}

export function toRows(assignments: ProposedShift[]): ProposalRow[] {
    return assignments.map((shift, id) => ({ ...shift, id }));
}

/**
 * Who `row` could go to instead: someone in the slot's role whom nothing blocks there given the
 * proposal's other rows (see `blockReason`). The current person is always in the list, so it can be
 * the selected value.
 */
export function swapCandidates(
    proposal: Pick<ScheduleProposal, "employees" | "maxShiftsPerWeek">,
    rows: ProposalRow[],
    row: ProposalRow,
): ProposalEmployee[] {
    const others = rows.filter((other) => other.id !== row.id);

    return proposal.employees.filter((employee) =>
        employee.userId === row.userId
        || (employee.roleIds.includes(row.roleId) && blockReason(employee, row, others, proposal.maxShiftsPerWeek) === null));
}

/** Whether two shifts fill the same day, period and role. */
export function sameSlot(a: Omit<ProposedShift, "userId">, b: Omit<ProposedShift, "userId">): boolean {
    return a.shiftDate === b.shiftDate && a.periodId === b.periodId && a.roleId === b.roleId;
}

/**
 * The slots still short given the manager's edits: what the solver couldn't fill, plus what was
 * taken off since, less what the manager filled by hand.
 */
export function openSlots(proposal: Pick<ScheduleProposal, "assignments" | "unfilled">, rows: ProposalRow[]): UnfilledSlot[] {
    const slots = [...proposal.unfilled];
    for (const { shiftDate, periodId, roleId } of proposal.assignments) {
        if (!slots.some((slot) => sameSlot(slot, { shiftDate, periodId, roleId }))) {
            slots.push({ shiftDate, periodId, roleId, missing: 0 });
        }
    }

    return slots
        .map((slot) => {
            const suggested = proposal.assignments.filter((shift) => sameSlot(shift, slot)).length;
            const taken = rows.filter((row) => sameSlot(row, slot)).length;
            return { ...slot, missing: slot.missing + suggested - taken };
        })
        .filter((slot) => slot.missing > 0);
}

/** Who could take one of `slot`'s open places, by the same rules as a swap. */
export function openCandidates(
    proposal: Pick<ScheduleProposal, "employees" | "maxShiftsPerWeek">,
    rows: ProposalRow[],
    slot: Omit<ProposedShift, "userId">,
): ProposalEmployee[] {
    return proposal.employees.filter((employee) =>
        employee.roleIds.includes(slot.roleId) && blockReason(employee, slot, rows, proposal.maxShiftsPerWeek) === null);
}

/**
 * Puts someone in an open place. A place the solver had filled gets its old id back, so putting the
 * same person back undoes the change; one it couldn't fill gets a new id.
 */
export function fillSlot(
    proposal: Pick<ScheduleProposal, "assignments">,
    rows: ProposalRow[],
    { shiftDate, periodId, roleId }: Omit<ProposedShift, "userId">,
    userId: number,
): ProposalRow[] {
    const shift = { shiftDate, periodId, roleId, userId };
    const vacated = toRows(proposal.assignments)
        .filter((original) => sameSlot(original, shift) && !rows.some((row) => row.id === original.id));
    const back = vacated.find((original) => original.userId === userId) ?? vacated[0];
    const id = back?.id ?? Math.max(proposal.assignments.length - 1, ...rows.map((row) => row.id)) + 1;

    return [...rows, { ...shift, id }].toSorted((a, b) => a.id - b.id);
}

/**
 * The preview's layout: days in order, each with the periods that have something to show, in the
 * schedule's own period order. A period with neither a proposed row nor an unfilled slot is left
 * out, and so is a day with no periods left.
 */
export function groupByDay(rows: ProposalRow[], unfilled: UnfilledSlot[], periods: ShiftPeriodView[]): ProposalDay[] {
    const dates = [...new Set([...rows, ...unfilled].map((item) => item.shiftDate))].toSorted();

    return dates
        .map((date) => ({
            date,
            periods: periods
                .map((period) => ({
                    period,
                    rows: rows.filter((row) => row.shiftDate === date && row.periodId === period.periodId),
                    unfilled: unfilled.filter((slot) => slot.shiftDate === date && slot.periodId === period.periodId),
                }))
                .filter((group) => group.rows.length > 0 || group.unfilled.length > 0),
        }))
        .filter((day) => day.periods.length > 0);
}

/** How many places the manager has emptied, filled or given to someone else. */
export function countChanges(proposal: Pick<ScheduleProposal, "assignments">, rows: ProposalRow[]): number {
    const original = toRows(proposal.assignments);
    const emptied = original.filter(({ id }) => !rows.some((row) => row.id === id)).length;

    return emptied + rows.filter((row) => isChanged(proposal, row)).length;
}

/** Whether this row is the manager's own choice rather than the solver's. */
export function isChanged(proposal: Pick<ScheduleProposal, "assignments">, row: ProposalRow): boolean {
    return proposal.assignments[row.id]?.userId !== row.userId;
}

/**
 * Why a slot stayed short, judged from the people who hold its role:
 * - `noRole`: nobody at the branch holds it
 * - `busy`: everyone who does already works that day
 * - `cap` / `rule` / `capOrRule`: of those free that day, every one is at the weekly cap, kept out
 *   by a scheduling rule, or a mix of the two
 * - `null`: someone could still take it (a row was removed after the solver answered)
 */
export type ShortReason = "noRole" | "busy" | "cap" | "rule" | "capOrRule";

export function shortReason(
    proposal: Pick<ScheduleProposal, "employees" | "maxShiftsPerWeek">,
    rows: ProposalRow[],
    slot: UnfilledSlot,
): ShortReason | null {
    const holders = proposal.employees.filter((employee) => employee.roleIds.includes(slot.roleId));
    if (holders.length === 0) return "noRole";

    const reasons = holders.map((employee) => blockReason(employee, slot, rows, proposal.maxShiftsPerWeek));
    if (reasons.includes(null)) return null;

    const cap = reasons.includes("cap");
    const rule = reasons.includes("rule");
    if (!cap && !rule) return "busy";
    return cap && rule ? "capOrRule" : cap ? "cap" : "rule";
}
