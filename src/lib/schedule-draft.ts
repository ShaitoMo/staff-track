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
 * One unsaved edit to the schedule grid, kept in the order it was made so Save can replay them:
 * each was allowed against the week as it stood then. A shift the draft adds goes by a negative
 * stand-in id until Save creates it, so later edits point at it the same way as at a saved shift.
 */
export type DraftChange =
    | { kind: "add"; shiftId: number; shift: NewShift }
    | { kind: "remove"; shiftId: number }
    | { kind: "move"; shiftId: number; registerId: number | null };

export const EMPTY_DRAFT: DraftChange[] = [];

const isDrafted = (shiftId: number) => shiftId < 0;

export function addToDraft(draft: DraftChange[], shift: NewShift): DraftChange[] {
    const lowest = Math.min(0, ...draft.map((change) => change.shiftId));
    return [...draft, { kind: "add", shiftId: lowest - 1, shift }];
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

/** The three writes Save makes; `create` answers with the new shift's id. */
export interface DraftApi {
    create(shift: NewShift): Promise<number>;
    remove(shiftId: number): Promise<void>;
    move(shiftId: number, registerId: number | null): Promise<void>;
}

/**
 * Replays the draft in order, one request at a time. There is no batch write, so a refusal partway
 * leaves the edits before it saved: Save stops there and hands back the rest, its stand-in ids
 * swapped for the shifts now created, to stay on the grid for another try or Discard.
 */
export async function saveDraft(draft: DraftChange[], api: DraftApi): Promise<{ unsaved: DraftChange[]; error: unknown }> {
    const created = new Map<number, number>();
    const real = (shiftId: number) => created.get(shiftId) ?? shiftId;

    for (const [index, change] of draft.entries()) {
        try {
            switch (change.kind) {
                case "add":
                    created.set(change.shiftId, await api.create(change.shift));
                    break;
                case "remove":
                    await api.remove(real(change.shiftId));
                    break;
                case "move":
                    await api.move(real(change.shiftId), change.registerId);
                    break;
            }
        } catch (error) {
            const unsaved = draft.slice(index).map((rest) => ({ ...rest, shiftId: real(rest.shiftId) }));
            return { unsaved, error };
        }
    }

    return { unsaved: [], error: null };
}

const NOT_SAVED = new Date(0);

/** A drafted shift in the saved shifts' shape; the grid reads only who, where and the register. */
function asShift(shiftId: number, shift: NewShift): ShiftView {
    return { ...shift, shift_id: shiftId, start_time: "", end_time: "", created_by: 0, created_at: NOT_SAVED, updated_at: NOT_SAVED };
}
