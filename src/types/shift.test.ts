import { CreateShiftSchema, SaveScheduleDraftSchema, UpdateShiftSchema } from '@/types/shift';

const accepts = (result: { success: boolean }) => result.success;

describe('CreateShiftSchema — end_time must be after start_time', () => {
    const base = {
        user_id: 1,
        role_id: 4,
        branch_id: 2,
        shift_date: '2026-08-13',
        created_by: 3,
    };

    it('accepts a normal span', () => {
        expect(
            accepts(CreateShiftSchema.safeParse({ ...base, start_time: '09:00', end_time: '17:00' })),
        ).toBe(true);
    });

    it('rejects an end_time equal to start_time', () => {
        expect(
            accepts(CreateShiftSchema.safeParse({ ...base, start_time: '09:00', end_time: '09:00' })),
        ).toBe(false);
    });

    it('rejects an end_time before start_time', () => {
        const result = CreateShiftSchema.safeParse({ ...base, start_time: '17:00', end_time: '09:00' });

        expect(accepts(result)).toBe(false);
        expect(result.error?.issues.map((issue) => issue.path.join('.'))).toContain('end_time');
    });

    it('does not blame end_time for a start_time that failed its own format check', () => {
        const result = CreateShiftSchema.safeParse({ ...base, start_time: 'noon', end_time: '17:00' });

        expect(accepts(result)).toBe(false);
        expect(result.error?.issues.map((issue) => issue.path.join('.'))).not.toContain('end_time');
    });
});

describe('UpdateShiftSchema — start_time and end_time must be sent together', () => {
    it('accepts a patch that mentions neither', () => {
        expect(accepts(UpdateShiftSchema.safeParse({ user_id: 5 }))).toBe(true);
    });

    it('rejects start_time sent alone', () => {
        expect(accepts(UpdateShiftSchema.safeParse({ start_time: '09:00' }))).toBe(false);
    });

    it('rejects end_time sent alone', () => {
        expect(accepts(UpdateShiftSchema.safeParse({ end_time: '17:00' }))).toBe(false);
    });

    it('accepts a widened span sent as a pair', () => {
        expect(
            accepts(UpdateShiftSchema.safeParse({ start_time: '08:00', end_time: '18:00' })),
        ).toBe(true);
    });

    it('rejects a backwards span even when sent as a pair', () => {
        const result = UpdateShiftSchema.safeParse({ start_time: '17:00', end_time: '09:00' });

        expect(accepts(result)).toBe(false);
        expect(result.error?.issues.map((issue) => issue.path.join('.'))).toContain('end_time');
    });
});

describe('SaveScheduleDraftSchema — one branch week, in order', () => {
    const add = { kind: 'add', ref: -1, user_id: 1, role_id: 4, period_id: 10, shift_date: '2026-09-30', register_id: null };
    const draft = (changes: unknown[]) => ({ branch_id: 2, week_start: '2026-09-28', changes });

    it('accepts adds, removals and register moves together', () => {
        const result = SaveScheduleDraftSchema.safeParse(
            draft([add, { kind: 'remove', shift_id: 5 }, { kind: 'move', shift_id: -1, register_id: 3 }]),
        );

        expect(result.success).toBe(true);
    });

    it('refuses an add outside the week, naming it', () => {
        const result = SaveScheduleDraftSchema.safeParse(draft([add, { ...add, ref: -2, shift_date: '2026-10-05' }]));

        expect(result.success).toBe(false);
        expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['changes.1.shift_date']);
    });

    it('refuses an empty draft', () => {
        expect(accepts(SaveScheduleDraftSchema.safeParse(draft([])))).toBe(false);
    });
});
