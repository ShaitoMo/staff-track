import { addToDraft, applyDraft, DraftApi, DraftChange, EMPTY_DRAFT, moveInDraft, removeFromDraft, saveDraft } from '@/lib/schedule-draft';
import { ShiftView } from '@/types/shift';

const WHEN = new Date('2026-09-01T00:00:00Z');

function shift(shift_id: number, user_id: number, register_id: number | null = null): ShiftView {
    return {
        shift_id,
        user_id,
        role_id: 1,
        branch_id: 1,
        register_id,
        period_id: 10,
        shift_date: '2026-09-28',
        start_time: '08:00',
        end_time: '16:00',
        created_by: 1,
        created_at: WHEN,
        updated_at: WHEN,
    };
}

const newCashier = { user_id: 7, role_id: 1, branch_id: 1, period_id: 10, shift_date: '2026-09-29', register_id: 5 };

/** What the grid cares about in a shift: who, where, and on which register. */
const seats = (shifts: ShiftView[]) =>
    shifts.map(({ user_id, shift_date, period_id, register_id }) => ({ user_id, shift_date, period_id, register_id }));

describe('applyDraft', () => {
    it('shows the saved week unchanged when nothing is drafted', () => {
        const saved = [shift(1, 3)];
        expect(applyDraft(saved, EMPTY_DRAFT)).toEqual(saved);
    });

    it('shows a drafted person in their slot before anything is saved', () => {
        const draft: DraftChange[] = addToDraft(EMPTY_DRAFT, newCashier);
        expect(seats(applyDraft([shift(1, 3)], draft))).toEqual([
            { user_id: 3, shift_date: '2026-09-28', period_id: 10, register_id: null },
            { user_id: 7, shift_date: '2026-09-29', period_id: 10, register_id: 5 },
        ]);
    });

    it('takes a removed person out of the week', () => {
        const draft = removeFromDraft(EMPTY_DRAFT, 1);
        expect(seats(applyDraft([shift(1, 3), shift(2, 4)], draft)).map((seat) => seat.user_id)).toEqual([4]);
    });

    it('moves a person to another register, or off registers', () => {
        const onSix = moveInDraft(EMPTY_DRAFT, 1, 6);
        expect(seats(applyDraft([shift(1, 3, 5)], onSix))[0].register_id).toBe(6);
        expect(seats(applyDraft([shift(1, 3, 5)], moveInDraft(onSix, 1, null)))[0].register_id).toBeNull();
    });

    it('moves a drafted person too', () => {
        const added = addToDraft(EMPTY_DRAFT, newCashier);
        const moved = moveInDraft(added, applyDraft([], added)[0].shift_id, null);
        expect(seats(applyDraft([], moved))[0].register_id).toBeNull();
    });
});

describe('removeFromDraft', () => {
    it('forgets a drafted person entirely, along with their moves, so Save never creates them', () => {
        const added = addToDraft(EMPTY_DRAFT, newCashier);
        const drafted = applyDraft([], added)[0].shift_id;
        const draft = removeFromDraft(moveInDraft(added, drafted, 6), drafted);
        expect(draft).toEqual(EMPTY_DRAFT);
    });

    it('keeps the other edits when a drafted person is removed', () => {
        const draft = addToDraft(removeFromDraft(EMPTY_DRAFT, 1), newCashier);
        const drafted = applyDraft([], draft).at(-1)!.shift_id;
        expect(removeFromDraft(draft, drafted)).toEqual(removeFromDraft(EMPTY_DRAFT, 1));
    });
});

/** Records each call the way Save makes it; creates answer with ids from 100 up; `failOn` rejects that call. */
function fakeApi(failOn?: string) {
    const calls: string[] = [];
    let nextId = 100;
    const record = async (call: string) => {
        calls.push(call);
        if (call === failOn) throw new Error('Register taken');
    };
    const api: DraftApi = {
        create: async (shift) => {
            await record(`create ${shift.user_id}`);
            return nextId++;
        },
        remove: (shiftId) => record(`remove ${shiftId}`),
        move: (shiftId, registerId) => record(`move ${shiftId} to ${registerId}`),
    };
    return { api, calls };
}

describe('saveDraft', () => {
    it('sends every edit in the order it was made, with a drafted shift known by its new id', async () => {
        let draft = removeFromDraft(EMPTY_DRAFT, 1);
        draft = addToDraft(draft, newCashier);
        draft = moveInDraft(draft, applyDraft([], draft)[0].shift_id, 6);
        const { api, calls } = fakeApi();

        expect(await saveDraft(draft, api)).toEqual({ unsaved: [], error: null });
        expect(calls).toEqual(['remove 1', 'create 7', 'move 100 to 6']);
    });

    it('stops at the first refusal and hands back what is still unsaved, pointing at shifts that now exist', async () => {
        let draft = addToDraft(EMPTY_DRAFT, newCashier);
        const drafted = applyDraft([], draft)[0].shift_id;
        draft = moveInDraft(draft, 2, 5);
        draft = moveInDraft(draft, drafted, null);
        const { api, calls } = fakeApi('move 2 to 5');

        const result = await saveDraft(draft, api);

        expect(calls).toEqual(['create 7', 'move 2 to 5']);
        expect(result.error).toEqual(new Error('Register taken'));
        expect(result.unsaved).toEqual([
            { kind: 'move', shiftId: 2, registerId: 5 },
            { kind: 'move', shiftId: 100, registerId: null },
        ]);
    });
});
