jest.mock('@/lib/db', () => ({ db: {} }));
jest.mock('@/repository/shift-repository', () => ({
    ShiftRepository: {
        getOverlappingShifts: jest.fn(),
        getShifts: jest.fn(),
        copyIntoWeek: jest.fn(),
        getShiftById: jest.fn(),
        createShift: jest.fn(),
        updateShift: jest.fn(),
        deleteShift: jest.fn(),
        withScheduleLock: jest.fn(),
    },
}));
jest.mock('@/repository/user-branch-repository', () => ({
    UserBranchRepository: { getUserBranches: jest.fn() },
}));
jest.mock('@/repository/branch-repository', () => ({
    BranchRepository: { assertExists: jest.fn() },
}));
jest.mock('@/repository/user-repository', () => ({
    UserRepository: { getAllUsers: jest.fn(), getUserById: jest.fn() },
}));
jest.mock('@/repository/shift-period-repository', () => ({
    ShiftPeriodRepository: { getPeriodsByBranch: jest.fn(), assertAtBranch: jest.fn() },
}));
jest.mock('@/repository/register-repository', () => ({
    RegisterRepository: { getRegistersByBranch: jest.fn(), getRegisterById: jest.fn() },
}));

import { ShiftService } from '@/services/shift-service';
import { NewShiftRow, ShiftRepository, OverlapQuery, RegisterOverlapQuery } from '@/repository/shift-repository';
import { ShiftPeriodRepository } from '@/repository/shift-period-repository';
import { RegisterRepository } from '@/repository/register-repository';
import { UserRepository } from '@/repository/user-repository';
import { ShiftView } from '@/types/shift';
import { ShiftPeriodView } from '@/types/shift-period';
import { SafeUser } from '@/types/user';
import { ShiftOverlapError } from '@/exceptions/shift-overlap-error';
import { RegisterOverlapError } from '@/exceptions/register-overlap-error';
import { RoleNotHeldError } from '@/exceptions/role-not-held-error';
import { UserBranchRepository } from '@/repository/user-branch-repository';
import { UserNotAtBranchError } from '@/exceptions/user-not-at-branch-error';
import { ShiftNotFoundError } from '@/exceptions/shift-not-found-error';

const getOverlappingShifts = ShiftRepository.getOverlappingShifts as jest.MockedFunction<
    typeof ShiftRepository.getOverlappingShifts
>;
const getShifts = ShiftRepository.getShifts as jest.MockedFunction<typeof ShiftRepository.getShifts>;
const copyIntoWeek = ShiftRepository.copyIntoWeek as jest.MockedFunction<typeof ShiftRepository.copyIntoWeek>;
const getAllUsers = UserRepository.getAllUsers as jest.MockedFunction<typeof UserRepository.getAllUsers>;
const getUserById = UserRepository.getUserById as jest.MockedFunction<typeof UserRepository.getUserById>;
const getShiftById = ShiftRepository.getShiftById as jest.MockedFunction<typeof ShiftRepository.getShiftById>;
const createShiftRow = ShiftRepository.createShift as jest.MockedFunction<typeof ShiftRepository.createShift>;
const updateShiftRow = ShiftRepository.updateShift as jest.MockedFunction<typeof ShiftRepository.updateShift>;
const getUserBranches = UserBranchRepository.getUserBranches as jest.MockedFunction<
    typeof UserBranchRepository.getUserBranches
>;
const getPeriodsByBranch = ShiftPeriodRepository.getPeriodsByBranch as jest.MockedFunction<
    typeof ShiftPeriodRepository.getPeriodsByBranch
>;
const getRegistersByBranch = RegisterRepository.getRegistersByBranch as jest.MockedFunction<
    typeof RegisterRepository.getRegistersByBranch
>;

/** `assertNoDoubleBooking` is private; element access reaches it without widening the service API. */
const assertNoDoubleBooking = (query: OverlapQuery): Promise<void> =>
    ShiftService['assertNoDoubleBooking'](query);

/** `assertRegisterFree` is private; element access reaches it without widening the service API. */
const assertRegisterFree = (
    registerId: number | null | undefined,
    span: Omit<RegisterOverlapQuery, 'registerId'>,
): Promise<void> => ShiftService['assertRegisterFree'](registerId, span);

/** `mergeSpan` is private; element access reaches it without widening the service API. */
const mergeSpan = (
    before: ShiftView,
    data: Parameters<typeof ShiftService['mergeSpan']>[1],
): { shiftDate: Date; startTime: Date; endTime: Date } => ShiftService['mergeSpan'](before, data);

const QUERY: OverlapQuery = {
    userId: 7,
    shiftDate: new Date('2026-08-13T00:00:00Z'),
    startTime: new Date('1970-01-01T09:00:00Z'),
    endTime: new Date('1970-01-01T17:00:00Z'),
};

beforeEach(() => {
    jest.resetAllMocks();
});

describe('assertNoDoubleBooking', () => {
    it('passes when the repository finds no clash', async () => {
        getOverlappingShifts.mockResolvedValue([]);

        await expect(assertNoDoubleBooking(QUERY)).resolves.toBeUndefined();
    });

    it('refuses when the repository finds a clashing shift', async () => {
        getOverlappingShifts.mockResolvedValue([{ shift_id: 1 } as ShiftView]);

        await expect(assertNoDoubleBooking(QUERY)).rejects.toThrow(ShiftOverlapError);
    });

    it('passes the query straight through to the repository', async () => {
        getOverlappingShifts.mockResolvedValue([]);

        await assertNoDoubleBooking(QUERY);

        // no connection given: the shared one, outside any transaction
        expect(getOverlappingShifts).toHaveBeenCalledWith(QUERY, undefined);
    });
});

describe('assertRegisterFree', () => {
    const SPAN = { shiftDate: QUERY.shiftDate, startTime: QUERY.startTime, endTime: QUERY.endTime };

    it('refuses when another shift holds the register at an overlapping time', async () => {
        getOverlappingShifts.mockResolvedValue([{ shift_id: 1 } as ShiftView]);

        await expect(assertRegisterFree(4, SPAN)).rejects.toThrow(RegisterOverlapError);
        expect(getOverlappingShifts).toHaveBeenCalledWith({ registerId: 4, ...SPAN }, undefined);
    });

    it('passes when the register is free', async () => {
        getOverlappingShifts.mockResolvedValue([]);

        await expect(assertRegisterFree(4, SPAN)).resolves.toBeUndefined();
    });

    it('skips the lookup for a shift with no register', async () => {
        await expect(assertRegisterFree(null, SPAN)).resolves.toBeUndefined();
        await expect(assertRegisterFree(undefined, SPAN)).resolves.toBeUndefined();
        expect(getOverlappingShifts).not.toHaveBeenCalled();
    });
});

describe('the role a shift is worked as', () => {
    const holder = (userId: number, roleIds: number[]) => ({ userId, roleIds, isActive: true }) as SafeUser;
    const stored = {
        shift_id: 1,
        user_id: 7,
        role_id: 3,
        branch_id: 1,
        register_id: null,
        period_id: null,
        shift_date: '2026-08-13',
        start_time: '09:00',
        end_time: '17:00',
    } as ShiftView;
    const create = (roleId: number) => ShiftService.createShift({
        user_id: 7,
        role_id: roleId,
        branch_id: 1,
        shift_date: new Date('2026-08-13T00:00:00Z'),
        start_time: new Date('1970-01-01T09:00:00Z'),
        end_time: new Date('1970-01-01T17:00:00Z'),
        created_by: 9,
    });

    beforeEach(() => {
        getUserBranches.mockResolvedValue([{ userId: 7, branchId: 1 }] as Awaited<ReturnType<typeof getUserBranches>>);
        getOverlappingShifts.mockResolvedValue([]);
        createShiftRow.mockResolvedValue(stored);
        updateShiftRow.mockResolvedValue(stored);
        getShiftById.mockResolvedValue(stored);
    });

    it('schedules someone with two roles as either of them', async () => {
        getUserById.mockResolvedValue(holder(7, [3, 5]));

        await expect(create(5)).resolves.toBe(stored);
        await expect(create(3)).resolves.toBe(stored);
    });

    it('refuses a role the person does not hold, and saves nothing', async () => {
        getUserById.mockResolvedValue(holder(7, [3]));

        await expect(create(5)).rejects.toThrow(RoleNotHeldError);
        expect(createShiftRow).not.toHaveBeenCalled();
    });

    it("refuses handing a shift to someone who doesn't hold its role", async () => {
        getUserById.mockResolvedValue(holder(8, [5]));

        await expect(ShiftService.updateShift(1, { user_id: 8 })).rejects.toThrow(RoleNotHeldError);
        expect(updateShiftRow).not.toHaveBeenCalled();
    });

    it('refuses switching a shift to a role its worker does not hold', async () => {
        getUserById.mockResolvedValue(holder(7, [3]));

        await expect(ShiftService.updateShift(1, { role_id: 5 })).rejects.toThrow(RoleNotHeldError);
    });

    it('lets a shift switch to another role its worker holds', async () => {
        getUserById.mockResolvedValue(holder(7, [3, 5]));

        await expect(ShiftService.updateShift(1, { role_id: 5 })).resolves.toBe(stored);
        expect(updateShiftRow).toHaveBeenCalledWith(1, { role_id: 5 });
    });

    it('leaves the role unchecked when neither it nor the worker changes', async () => {
        await ShiftService.updateShift(1, { register_id: null });

        expect(getUserById).not.toHaveBeenCalled();
    });
});

describe('mergeSpan — the span re-checked on an edit', () => {
    const stored: ShiftView = {
        shift_id: 1,
        user_id: 7,
        role_id: 3,
        branch_id: 1,
        register_id: null,
        period_id: null,
        shift_date: '2026-08-13',
        start_time: '09:00',
        end_time: '17:00',
        created_by: 3,
        created_at: new Date('2026-01-01T00:00:00Z'),
        updated_at: new Date('2026-01-01T00:00:00Z'),
    };

    it('uses the stored span untouched when the patch mentions none of it', () => {
        const span = mergeSpan(stored, {});

        expect(span.shiftDate.toISOString()).toBe('2026-08-13T00:00:00.000Z');
        expect(span.startTime.toISOString().slice(11, 16)).toBe('09:00');
        expect(span.endTime.toISOString().slice(11, 16)).toBe('17:00');
    });

    it('takes the new time over the stored one when the patch moves it', () => {
        const newStart = new Date('1970-01-01T12:00:00Z');
        const newEnd = new Date('1970-01-01T20:00:00Z');

        const span = mergeSpan(stored, { start_time: newStart, end_time: newEnd });

        expect(span.startTime).toBe(newStart);
        expect(span.endTime).toBe(newEnd);
    });
});

describe('copyWeek', () => {
    const shift = (overrides: Partial<ShiftView>): ShiftView => ({
        shift_id: 1,
        user_id: 7,
        role_id: 4,
        branch_id: 1,
        register_id: 2,
        period_id: 3,
        shift_date: '2026-09-21',
        start_time: '09:00',
        end_time: '17:00',
        created_by: 3,
        created_at: new Date('2026-01-01T00:00:00Z'),
        updated_at: new Date('2026-01-01T00:00:00Z'),
        ...overrides,
    });
    const staff = (userId: number, isActive = true, roleIds = [4]) => ({ userId, isActive, roleIds }) as SafeUser;
    const copy = () => ShiftService.copyWeek({
        branch_id: 1,
        week_start: new Date('2026-09-28T00:00:00Z'),
        created_by: 9,
    });

    const period = (periodId: number, defaultStart: string, defaultEnd: string) =>
        ({ periodId, branchId: 1, name: 'Morning', nameAr: null, defaultStart, defaultEnd, sortOrder: 1, active: true }) as ShiftPeriodView;

    /** Stands in for the transaction: hands `plan` what is already booked and records what it would insert. */
    function bookedInTarget(booked: ShiftView[]): () => NewShiftRow[] {
        let inserted: NewShiftRow[] = [];
        copyIntoWeek.mockImplementation(async (_window, plan) => {
            inserted = plan(booked);
            return inserted.length;
        });
        return () => inserted;
    }

    const timeOf = (value: NewShiftRow['startTime']) => (value as Date).toISOString().slice(11, 16);

    beforeEach(() => {
        getPeriodsByBranch.mockResolvedValue([period(3, '09:00', '17:00')]);
        getRegistersByBranch.mockResolvedValue([{ registerId: 2, branchId: 1, name: 'Till 1' }]);
    });

    it('copies a shift without its register if that register is no longer at the branch', async () => {
        getRegistersByBranch.mockResolvedValue([]);
        getShifts.mockResolvedValue([shift({})]);
        getAllUsers.mockResolvedValue([staff(7)]);
        const inserted = bookedInTarget([]);

        await expect(copy()).resolves.toEqual({ created: 1, skipped: 0 });
        expect(inserted()[0].registerId).toBeNull();
        expect(copyIntoWeek.mock.calls[0][0].registerIds).toEqual([]);
    });

    it('reads the seven days before week_start and copies each shift seven days forward', async () => {
        getShifts.mockResolvedValue([shift({})]);
        getAllUsers.mockResolvedValue([staff(7)]);
        const inserted = bookedInTarget([]);

        await expect(copy()).resolves.toEqual({ created: 1, skipped: 0 });

        expect(getShifts).toHaveBeenCalledWith({
            branchId: 1,
            from: new Date('2026-09-21T00:00:00Z'),
            to: new Date('2026-09-27T00:00:00Z'),
        });
        expect(copyIntoWeek.mock.calls[0][0]).toEqual({
            branchId: 1,
            from: new Date('2026-09-28T00:00:00Z'),
            to: new Date('2026-10-04T00:00:00Z'),
            userIds: [7],
            registerIds: [2],
        });
        const [row] = inserted();
        expect(row).toMatchObject({ userId: 7, roleId: 4, registerId: 2, periodId: 3, createdBy: 9 });
        expect((row.shiftDate as Date).toISOString()).toBe('2026-09-28T00:00:00.000Z');
    });

    it("gives a period shift the period's current hours, and keeps a custom-hours shift's own", async () => {
        getPeriodsByBranch.mockResolvedValue([period(3, '07:00', '15:00')]);
        getShifts.mockResolvedValue([shift({}), shift({ shift_id: 2, period_id: null, start_time: '18:00', end_time: '20:00' })]);
        getAllUsers.mockResolvedValue([staff(7)]);
        const inserted = bookedInTarget([]);

        await copy();

        expect(inserted().map((row) => `${timeOf(row.startTime)}-${timeOf(row.endTime)}`)).toEqual(['07:00-15:00', '18:00-20:00']);
    });

    it('copies a shift whose period is turned off as custom hours, keeping its own times', async () => {
        // getPeriodsByBranch only returns periods that are on, so period 3 is missing here
        getPeriodsByBranch.mockResolvedValue([]);
        getShifts.mockResolvedValue([shift({ start_time: '08:00', end_time: '12:00' })]);
        getAllUsers.mockResolvedValue([staff(7)]);
        const inserted = bookedInTarget([]);

        await copy();

        const [row] = inserted();
        expect(row.periodId).toBeNull();
        expect(`${timeOf(row.startTime)}-${timeOf(row.endTime)}`).toBe('08:00-12:00');
    });

    it('skips a shift that clashes with one already booked in the target week', async () => {
        getShifts.mockResolvedValue([shift({}), shift({ shift_id: 2, shift_date: '2026-09-22' })]);
        getAllUsers.mockResolvedValue([staff(7)]);
        bookedInTarget([shift({ shift_id: 5, shift_date: '2026-09-28', start_time: '16:00', end_time: '20:00' })]);

        await expect(copy()).resolves.toEqual({ created: 1, skipped: 1 });
    });

    it('skips a shift whose register someone else already holds at that time in the target week', async () => {
        getShifts.mockResolvedValue([shift({})]);
        getAllUsers.mockResolvedValue([staff(7)]);
        bookedInTarget([shift({ shift_id: 5, user_id: 8, shift_date: '2026-09-28', start_time: '12:00', end_time: '20:00' })]);

        await expect(copy()).resolves.toEqual({ created: 0, skipped: 1 });
    });

    it('copies only the first of two last-week shifts that would now share a register', async () => {
        // a period shift moves to the period's current hours, so it can land on top of a custom-hours one
        getPeriodsByBranch.mockResolvedValue([period(3, '12:00', '20:00')]);
        getShifts.mockResolvedValue([
            shift({ start_time: '09:00', end_time: '17:00', period_id: null }),
            shift({ shift_id: 2, user_id: 8 }),
        ]);
        getAllUsers.mockResolvedValue([staff(7), staff(8)]);
        const inserted = bookedInTarget([]);

        await expect(copy()).resolves.toEqual({ created: 1, skipped: 1 });
        expect(inserted().map((row) => row.userId)).toEqual([7]);
    });

    it('lets two shifts without a register overlap, as long as the people differ', async () => {
        getShifts.mockResolvedValue([shift({ register_id: null }), shift({ shift_id: 2, user_id: 8, register_id: null })]);
        getAllUsers.mockResolvedValue([staff(7), staff(8)]);
        bookedInTarget([]);

        await expect(copy()).resolves.toEqual({ created: 2, skipped: 0 });
    });

    it('treats a handover (one ends as the next starts) as no clash', async () => {
        getShifts.mockResolvedValue([shift({})]);
        getAllUsers.mockResolvedValue([staff(7)]);
        bookedInTarget([shift({ shift_id: 5, shift_date: '2026-09-28', start_time: '17:00', end_time: '21:00' })]);

        await expect(copy()).resolves.toEqual({ created: 1, skipped: 0 });
    });

    it("keeps each shift's own role for someone who holds two", async () => {
        getShifts.mockResolvedValue([shift({ role_id: 4 }), shift({ shift_id: 2, shift_date: '2026-09-22', role_id: 6 })]);
        getAllUsers.mockResolvedValue([staff(7, true, [4, 6])]);
        const inserted = bookedInTarget([]);

        await copy();

        expect(inserted().map((row) => row.roleId)).toEqual([4, 6]);
    });

    it('skips a shift whose person no longer holds its role', async () => {
        getShifts.mockResolvedValue([shift({ role_id: 4 }), shift({ shift_id: 2, shift_date: '2026-09-22', role_id: 6 })]);
        getAllUsers.mockResolvedValue([staff(7, true, [4])]);
        const inserted = bookedInTarget([]);

        await expect(copy()).resolves.toEqual({ created: 1, skipped: 1 });
        expect(inserted().map((row) => row.roleId)).toEqual([4]);
    });

    it('refuses to copy from a week that has no shifts', async () => {
        getShifts.mockResolvedValue([]);
        getAllUsers.mockResolvedValue([staff(7)]);

        await expect(copy()).rejects.toMatchObject({ code: 'EMPTY_SOURCE_WEEK' });
        expect(copyIntoWeek).not.toHaveBeenCalled();
    });

    it('skips people who are inactive or no longer at the branch, without opening the copy transaction', async () => {
        getShifts.mockResolvedValue([shift({ user_id: 7 }), shift({ shift_id: 2, user_id: 8 })]);
        getAllUsers.mockResolvedValue([staff(7, false)]);

        await expect(copy()).resolves.toEqual({ created: 0, skipped: 2 });
        expect(copyIntoWeek).not.toHaveBeenCalled();
    });
});

describe('saveScheduleDraft — the grid draft, all or nothing', () => {
    const TX = { inTransaction: true } as unknown as Parameters<Parameters<typeof ShiftRepository.withScheduleLock>[2]>[0];
    const withScheduleLock = ShiftRepository.withScheduleLock as jest.MockedFunction<typeof ShiftRepository.withScheduleLock>;
    const deleteShiftRow = ShiftRepository.deleteShift as jest.MockedFunction<typeof ShiftRepository.deleteShift>;
    const assertPeriodAtBranch = ShiftPeriodRepository.assertAtBranch as jest.MockedFunction<typeof ShiftPeriodRepository.assertAtBranch>;
    const getRegisterById = RegisterRepository.getRegisterById as jest.MockedFunction<typeof RegisterRepository.getRegisterById>;

    const WEEK = new Date('2026-09-28T00:00:00Z');
    const saved = (shift_id: number, branch_id = 1) => ({
        shift_id,
        user_id: 7,
        role_id: 3,
        branch_id,
        register_id: 4,
        period_id: 10,
        shift_date: '2026-09-29',
        start_time: '08:00',
        end_time: '16:00',
    }) as ShiftView;
    const addNour = {
        kind: 'add' as const,
        ref: -1,
        user_id: 7,
        role_id: 3,
        period_id: 10,
        shift_date: new Date('2026-09-30T00:00:00Z'),
        register_id: 4,
    };
    const save = (changes: Parameters<typeof ShiftService.saveScheduleDraft>[0]['changes']) =>
        ShiftService.saveScheduleDraft({ branch_id: 1, week_start: WEEK, changes, created_by: 9 });

    beforeEach(() => {
        withScheduleLock.mockImplementation(async (_branchId, _weekStart, work) => work(TX));
        getUserBranches.mockResolvedValue([{ userId: 7, branchId: 1 }] as Awaited<ReturnType<typeof getUserBranches>>);
        getUserById.mockResolvedValue({ userId: 7, roleIds: [3], isActive: true } as SafeUser);
        getRegisterById.mockResolvedValue({ registerId: 4, branchId: 1, name: 'Register 1' });
        assertPeriodAtBranch.mockResolvedValue({
            defaultStart: new Date('1970-01-01T08:00:00Z'),
            defaultEnd: new Date('1970-01-01T16:00:00Z'),
        } as Awaited<ReturnType<typeof ShiftPeriodRepository.assertAtBranch>>);
        getOverlappingShifts.mockResolvedValue([]);
        createShiftRow.mockResolvedValue(saved(100));
    });

    it('writes every change inside the one locked transaction, a later change finding a drafted shift by its new id', async () => {
        getShiftById.mockImplementation(async (id) => saved(id));

        await save([{ kind: 'remove', shift_id: 5 }, addNour, { kind: 'move', shift_id: -1, register_id: null }]);

        expect(withScheduleLock).toHaveBeenCalledWith(1, WEEK, expect.any(Function));
        expect(deleteShiftRow).toHaveBeenCalledWith(5, TX);
        expect(createShiftRow).toHaveBeenCalledWith(
            expect.objectContaining({ user_id: 7, branch_id: 1, period_id: 10, register_id: 4, created_by: 9 }),
            { startTime: new Date('1970-01-01T08:00:00Z'), endTime: new Date('1970-01-01T16:00:00Z') },
            TX,
        );
        expect(updateShiftRow).toHaveBeenCalledWith(100, { register_id: null }, TX);
        expect(deleteShiftRow.mock.invocationCallOrder[0]).toBeLessThan(createShiftRow.mock.invocationCallOrder[0]);
    });

    it('checks each step against the week as the earlier steps left it, inside the transaction', async () => {
        await save([addNour]);

        expect(getOverlappingShifts).toHaveBeenCalledWith(expect.objectContaining({ userId: 7 }), TX);
        expect(getOverlappingShifts).toHaveBeenCalledWith(expect.objectContaining({ registerId: 4 }), TX);
    });

    it('lets a refusal partway escape the transaction, so it rolls back, and goes no further', async () => {
        getShiftById.mockImplementation(async (id) => saved(id));
        getOverlappingShifts.mockResolvedValueOnce([]).mockResolvedValueOnce([saved(6)]);

        await expect(save([addNour, { kind: 'remove', shift_id: 5 }])).rejects.toThrow(RegisterOverlapError);
        expect(deleteShiftRow).not.toHaveBeenCalled();
    });

    it('refuses a person who does not work at the branch before taking the lock', async () => {
        getUserBranches.mockResolvedValue([]);

        await expect(save([addNour])).rejects.toThrow(UserNotAtBranchError);
        expect(withScheduleLock).not.toHaveBeenCalled();
    });

    it('treats removing or moving a shift deleted meanwhile as already done', async () => {
        getShiftById.mockResolvedValue(null);

        await expect(save([{ kind: 'remove', shift_id: 5 }, { kind: 'move', shift_id: 6, register_id: 4 }])).resolves.toEqual([]);
        expect(deleteShiftRow).not.toHaveBeenCalled();
        expect(updateShiftRow).not.toHaveBeenCalled();
    });

    it("refuses touching another branch's shift", async () => {
        getShiftById.mockResolvedValue(saved(5, 2));

        await expect(save([{ kind: 'remove', shift_id: 5 }])).rejects.toThrow(ShiftNotFoundError);
        expect(deleteShiftRow).not.toHaveBeenCalled();
    });

    it("checks a moved shift's new register is free, leaving the shift itself out", async () => {
        getShiftById.mockResolvedValue(saved(5));

        await save([{ kind: 'move', shift_id: 5, register_id: 4 }]);

        expect(getOverlappingShifts).toHaveBeenCalledWith(expect.objectContaining({ registerId: 4, excludeShiftId: 5 }), TX);
    });

    it('reports each shift it added, moved or removed, as it was and as it is now', async () => {
        getShiftById.mockImplementation(async (id) => saved(id));
        updateShiftRow.mockImplementation(async (id) => ({ ...saved(id), register_id: null }));

        const changes = await save([{ kind: 'remove', shift_id: 5 }, addNour, { kind: 'move', shift_id: 6, register_id: null }]);

        expect(changes).toEqual([
            { before: saved(5), after: null },
            { before: null, after: saved(100) },
            { before: saved(6), after: { ...saved(6), register_id: null } },
        ]);
    });

    it('reports where a shift ended up, not each step, and nothing for one added then removed', async () => {
        createShiftRow.mockResolvedValueOnce(saved(100)).mockResolvedValueOnce(saved(101));
        getShiftById.mockImplementation(async (id) => saved(id));
        updateShiftRow.mockImplementation(async (id) => ({ ...saved(id), register_id: null }));

        const changes = await save([
            addNour,
            { ...addNour, ref: -2 },
            { kind: 'move', shift_id: -1, register_id: null },
            { kind: 'remove', shift_id: -2 },
        ]);

        expect(changes).toEqual([{ before: null, after: { ...saved(100), register_id: null } }]);
    });
});
