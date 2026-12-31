import { ShiftView } from "@/types/shift";

/** A shift the draft will create: who, as which role, where, and on which register. */
export interface NewShift {
    user_id: number;
    role_id: number;
    branch_id: number;
    period_id: number;
    shift_date: string;
    register_id: number | null;
}

/**
 * One unsaved edit to the schedule grid, kept in the order it was made so the server can replay
 * them in one transaction: each was allowed against the week as it stood then. A shift the draft adds goes by a negative
 * stand-in id until Save creates it, so later edits point at it the same way as at a saved shift.
 */
export type DraftChange =
    /** `line` is the grid line it was added on, so it stays there until the save. */
    | { kind: "add"; shiftId: number; shift: NewShift; line?: number }
    | { kind: "remove"; shiftId: number }
    | { kind: "move"; shiftId: number; registerId: number | null };

export const EMPTY_DRAFT: DraftChange[] = [];

const isDrafted = (shiftId: number) => shiftId < 0;

export function addToDraft(draft: DraftChange[], shift: NewShift, line?: number): DraftChange[] {
    const lowest = Math.min(0, ...draft.map((change) => change.shiftId));
    return [...draft, { kind: "add", shiftId: lowest - 1, shift, line }];
}

/**
 * A drafted shift is forgotten with every edit to it, as if never added: dropping it only frees its
 * slot and register at each step, so the rest still replays. A saved one is marked for deletion.
 */
export function removeFromDraft(draft: DraftChange[], shiftId: number): DraftChange[] {
    return isDrafted(shiftId)
        ? draft.filter((change) => change.shiftId !== shiftId)
        : [...draft, { kind: "remove", shiftId }];
}

export function moveInDraft(draft: DraftChange[], shiftId: number, registerId: number | null): DraftChange[] {
    return [...draft, { kind: "move", shiftId, registerId }];
}

/** The week as it will be once the draft is saved: what the grid shows while editing. */
export function applyDraft(saved: ShiftView[], draft: DraftChange[]): ShiftView[] {
    let shifts = saved;
    for (const change of draft) {
        switch (change.kind) {
            case "add":
                shifts = [...shifts, asShift(change.shiftId, change.shift)];
                break;
            case "remove":
                shifts = shifts.filter((shift) => shift.shift_id !== change.shiftId);
                break;
            case "move":
                shifts = shifts.map((shift) => (shift.shift_id === change.shiftId ? { ...shift, register_id: change.registerId } : shift));
                break;
        }
    }
    return shifts;
}

/** One edit as POST /api/shifts/batch takes it; the branch goes once, with the week, not per add. */
export type WireChange =
    | ({ kind: "add"; ref: number } & Omit<NewShift, "branch_id">)
    | { kind: "remove"; shift_id: number }
    | { kind: "move"; shift_id: number; register_id: number | null };

/** The draft as Save sends it: in order, a drafted shift known by its stand-in id, which the server maps to the row it creates. */
export function toWire(draft: DraftChange[]): WireChange[] {
    return draft.map((change): WireChange => {
        switch (change.kind) {
            case "add": {
                const { user_id, role_id, period_id, shift_date, register_id } = change.shift;
                return { kind: "add", ref: change.shiftId, user_id, role_id, period_id, shift_date, register_id };
            }
            case "remove":
                return { kind: "remove", shift_id: change.shiftId };
            case "move":
                return { kind: "move", shift_id: change.shiftId, register_id: change.registerId };
        }
    });
}

const NOT_SAVED = new Date(0);

/** A drafted shift in the saved shifts' shape; the grid reads only who, where and the register. */
function asShift(shiftId: number, shift: NewShift): ShiftView {
    return { ...shift, shift_id: shiftId, start_time: "", end_time: "", created_by: 0, created_at: NOT_SAVED, updated_at: NOT_SAVED };
}
