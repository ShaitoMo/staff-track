import {
    buildOpenRegisterRows,
    buildRoleRows,
    canFill,
    indexWeek,
    rolesOnRegisters,
    slotKey,
    summarizeWeek,
    toOtherShifts,
    toStaff,
} from '@/lib/schedule-grid';
import { CoverageRequirementView } from '@/types/coverage-requirement';
import { Register } from '@/types/register';
import { Role } from '@/types/role';
import { ShiftView } from '@/types/shift';
import { ShiftPeriodView } from '@/types/shift-period';
import { SafeUser } from '@/types/user';

const WEEK = '2026-09-28';
const cashier = { roleId: 1, name: 'Cashier', nameAr: null };
const stocker = { roleId: 2, name: 'Stocker', nameAr: null };

function period(periodId: number, name: string): ShiftPeriodView {
    return { periodId, branchId: 1, name, nameAr: null, defaultStart: '08:00', defaultEnd: '16:00', sortOrder: periodId, active: true };
}

const morning = period(10, 'Morning');
const evening = period(11, 'Evening');

function user(userId: number, name: string, roleId: number, isActive = true): SafeUser {
    return { userId, name, roleId, isActive, phone: String(userId), createdAt: new Date(0), roleIds: [roleId] };
}

const ali = user(1, 'Ali', cashier.roleId);
const sara = user(2, 'Sara', cashier.roleId);
const hadi = user(3, 'Hadi', stocker.roleId);
/** works the till and the shelves */
const omar = { ...user(4, 'Omar', cashier.roleId), roleIds: [cashier.roleId, stocker.roleId] };
const users = [ali, sara, hadi, omar];

const till1: Register = { registerId: 5, branchId: 1, name: 'Till 1' };

/** Worked as the person's first role unless `roleId` says otherwise. */
function shift(
    shiftId: number,
    userId: number,
    date: string,
    periodId: number | null,
    registerId: number | null = null,
    roleId = users.find((u) => u.userId === userId)?.roleIds[0] ?? 0,
): ShiftView {
    return {
        shift_id: shiftId,
        user_id: userId,
        role_id: roleId,
        branch_id: 1,
        register_id: registerId,
        period_id: periodId,
        shift_date: date,
        start_time: '08:00',
        end_time: '16:00',
        created_by: 9,
        created_at: new Date(0),
        updated_at: new Date(0),
    };
}

function requirement(role: typeof cashier, p: ShiftPeriodView, requiredCount: number): CoverageRequirementView {
    return { requirementId: role.roleId * 100 + p.periodId, branchId: 1, requiredCount, role, period: p };
}

/** The builders read a shared index, as ScheduleSection builds it; these keep each test to one call. */
function roleRows(
    shifts: ShiftView[],
    roles: Role[],
    periods: ShiftPeriodView[],
    requirements: CoverageRequirementView[],
    registers: Register[] = [],
) {
    return buildRoleRows(shifts, indexWeek(shifts, users, registers), roles, periods, requirements, WEEK);
}

function openRegisterRows(shifts: ShiftView[], registers: Register[], periods: ShiftPeriodView[]) {
    return buildOpenRegisterRows(indexWeek(shifts, users, registers), registers, periods, WEEK);
}

describe('indexWeek', () => {
    it('groups period shifts by slot, sorted by name, and leaves custom-hours shifts out', () => {
        const week = indexWeek(
            [shift(1, sara.userId, WEEK, morning.periodId, till1.registerId), shift(2, ali.userId, WEEK, morning.periodId), shift(3, hadi.userId, WEEK, null)],
            users,
            [till1],
        );

        expect(Object.fromEntries(week.slots)).toEqual({
            [slotKey(WEEK, morning.periodId)]: [
                { shiftId: 2, userId: ali.userId, roleId: cashier.roleId, name: 'Ali', registerId: null, registerName: null },
                { shiftId: 1, userId: sara.userId, roleId: cashier.roleId, name: 'Sara', registerId: till1.registerId, registerName: 'Till 1' },
            ],
        });
    });
});

describe('buildRoleRows', () => {
    it('makes a row per required role × period and counts people against the requirement each day', () => {
        const rows = roleRows(
            [shift(1, ali.userId, WEEK, morning.periodId, till1.registerId)],
            [cashier, stocker],
            [morning, evening],
            [requirement(cashier, morning, 2)],
            [till1],
        );

        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ roleName: 'Cashier', periodName: 'Morning' });
        expect(rows[0].cells).toHaveLength(7);
        expect(rows[0].cells[0]).toEqual({
            date: WEEK,
            people: [{ shiftId: 1, userId: ali.userId, roleId: cashier.roleId, name: 'Ali', registerId: till1.registerId, registerName: 'Till 1' }],
            required: 2,
            scheduled: 1,
            shortfall: 1,
        });
        expect(rows[0].cells[1]).toMatchObject({ people: [], scheduled: 0, shortfall: 2 });
    });

    it('adds a row for a role scheduled in a period with no requirement, needing 0', () => {
        const rows = roleRows([shift(1, hadi.userId, WEEK, evening.periodId)], [cashier, stocker], [morning, evening], []);

        expect(rows.map((row) => `${row.roleName}/${row.periodName}`)).toEqual(['Stocker/Evening']);
        expect(rows[0].cells[0]).toMatchObject({ required: 0, scheduled: 1, shortfall: 0 });
    });

    it('puts each person under their own role only, and counts a person twice in a slot once', () => {
        const rows = roleRows(
            [shift(1, ali.userId, WEEK, morning.periodId), shift(2, ali.userId, WEEK, morning.periodId), shift(3, hadi.userId, WEEK, morning.periodId)],
            [cashier, stocker],
            [morning],
            [requirement(cashier, morning, 1), requirement(stocker, morning, 1)],
        );

        const [cashierRow, stockerRow] = rows;
        expect(cashierRow.cells[0]).toMatchObject({ scheduled: 1, shortfall: 0 });
        expect(cashierRow.cells[0].people.map((person) => person.shiftId)).toEqual([1, 2]);
        expect(stockerRow.cells[0].people.map((person) => person.name)).toEqual(['Hadi']);
    });

    it('puts a two-role person in the row of the role each shift is worked as', () => {
        const rows = roleRows(
            [shift(1, omar.userId, WEEK, morning.periodId, null, cashier.roleId), shift(2, omar.userId, WEEK, evening.periodId, null, stocker.roleId)],
            [cashier, stocker],
            [morning, evening],
            [requirement(cashier, morning, 1), requirement(stocker, evening, 1)],
        );

        expect(rows.map((row) => [row.periodName, row.roleName, row.cells[0].people.map((person) => person.name)])).toEqual([
            ['Morning', 'Cashier', ['Omar']],
            ['Evening', 'Stocker', ['Omar']],
        ]);
        expect(rows.every((row) => row.cells[0].shortfall === 0)).toBe(true);
    });

    it("orders rows period first, so each period's roles sit together", () => {
        const rows = roleRows(
            [],
            [stocker, cashier],
            [morning, evening],
            [requirement(cashier, morning, 1), requirement(stocker, morning, 1), requirement(cashier, evening, 1)],
        );

        expect(rows.map((row) => `${row.periodName}/${row.roleName}`)).toEqual(['Morning/Cashier', 'Morning/Stocker', 'Evening/Cashier']);
    });

    it('gives each role in alwaysRoleIds a row in every period, needing 0 where nothing is required', () => {
        const rows = buildRoleRows([], indexWeek([], users, []), [cashier, stocker], [morning, evening], [requirement(cashier, morning, 1)], WEEK, [
            cashier.roleId,
            stocker.roleId,
        ]);

        expect(rows.map((row) => `${row.periodName}/${row.roleName}`)).toEqual(['Morning/Cashier', 'Morning/Stocker', 'Evening/Cashier', 'Evening/Stocker']);
        expect(rows[1].cells[0]).toMatchObject({ required: 0, shortfall: 0 });
    });

    it('leaves out roles not passed in, e.g. owner hidden from a manager', () => {
        expect(roleRows([shift(1, hadi.userId, WEEK, morning.periodId)], [cashier], [morning], [])).toEqual([]);
    });
});

describe('buildOpenRegisterRows', () => {
    const till2: Register = { registerId: 6, branchId: 1, name: 'Till 2' };

    it('lists, per period and day, only the registers nobody works', () => {
        const rows = openRegisterRows(
            [shift(1, sara.userId, WEEK, morning.periodId, till1.registerId), shift(2, ali.userId, WEEK, morning.periodId)],
            [till2, till1],
            [morning, evening],
        );

        expect(rows.map((row) => row.periodId)).toEqual([morning.periodId, evening.periodId]);
        expect(rows[0].cells[0]).toEqual({ date: WEEK, open: [{ registerId: 6, name: 'Till 2' }] });
        expect(rows[1].cells[0].open.map((seat) => seat.name)).toEqual(['Till 1', 'Till 2']);
    });
});

describe('rolesOnRegisters', () => {
    it('lists each role with someone on a register once, ignoring shifts without one', () => {
        const shifts = [
            shift(1, ali.userId, WEEK, morning.periodId, till1.registerId),
            shift(2, sara.userId, WEEK, evening.periodId, till1.registerId),
            shift(3, hadi.userId, WEEK, morning.periodId),
        ];

        expect(rolesOnRegisters(shifts)).toEqual([cashier.roleId]);
        expect(rolesOnRegisters([])).toEqual([]);
    });

    it('takes the role a shift is worked as, not every role its person holds', () => {
        const shifts = [shift(1, omar.userId, WEEK, morning.periodId, till1.registerId, cashier.roleId)];

        expect(rolesOnRegisters(shifts)).toEqual([cashier.roleId]);
    });
});

describe('toOtherShifts / toStaff', () => {
    it('lists only custom-hours shifts as other shifts', () => {
        const shifts = [shift(1, ali.userId, WEEK, null), shift(2, sara.userId, WEEK, morning.periodId)];

        expect(toOtherShifts(shifts, indexWeek(shifts, users, []), [morning])).toEqual([
            { shiftId: 1, name: 'Ali', date: WEEK, startTime: '08:00', endTime: '16:00' },
        ]);
    });

    it("keeps a shift on a deactivated period, which the grid no longer shows, instead of losing it", () => {
        const shifts = [shift(1, ali.userId, WEEK, evening.periodId), shift(2, sara.userId, WEEK, morning.periodId)];

        // only Morning is still on
        expect(toOtherShifts(shifts, indexWeek(shifts, users, []), [morning]).map((other) => other.shiftId)).toEqual([1]);
    });

    it('offers only active people, sorted by name', () => {
        expect(toStaff([sara, user(5, 'Zed', 1, false), ali]).map((member) => member.name)).toEqual(['Ali', 'Sara']);
    });

    it('offers someone under every role they hold', () => {
        const [member] = toStaff([omar]);

        expect(canFill(member, cashier.roleId)).toBe(true);
        expect(canFill(member, stocker.roleId)).toBe(true);
        expect(canFill(toStaff([ali])[0], stocker.roleId)).toBe(false);
    });
});

describe('summarizeWeek', () => {
    const shifts = [
        shift(1, ali.userId, WEEK, morning.periodId, till1.registerId),
        shift(2, sara.userId, WEEK, morning.periodId, till1.registerId),
    ];
    const rows = roleRows(shifts, [cashier], [morning], [requirement(cashier, morning, 3)], [till1]);

    it('counts the people missing, split at today', () => {
        // Monday is 2 of 3 (short 1); the other six days are 0 of 3 (short 3 each)
        expect(summarizeWeek(rows, '2026-09-30')).toEqual({ wasShort: 1 + 3, stillNeeded: 5 * 3 });
    });

    it('counts a week ahead as all still needed, and a past one as all over', () => {
        expect(summarizeWeek(rows, '2026-09-01')).toEqual({ wasShort: 0, stillNeeded: 19 });
        expect(summarizeWeek(rows, '2026-10-30')).toEqual({ wasShort: 19, stillNeeded: 0 });
    });

    it('is all zeros for an empty grid', () => {
        expect(summarizeWeek([], WEEK)).toEqual({ wasShort: 0, stillNeeded: 0 });
    });
});
