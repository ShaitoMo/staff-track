import {
    addDays,
    buildRequirementGrid,
    formatDay,
    mondayOf,
    parseRequiredCount,
    sortPeriods,
} from '@/lib/coverage-rows';
import { CoverageRequirementView } from '@/types/coverage-requirement';
import { ShiftPeriodView } from '@/types/shift-period';

const cashier = { roleId: 1, name: 'Cashier', nameAr: null };
const baker = { roleId: 2, name: 'Baker', nameAr: null };

function period(periodId: number, name: string, sortOrder: number, defaultStart = '08:00'): ShiftPeriodView {
    return { periodId, branchId: 1, name, nameAr: null, defaultStart, defaultEnd: '16:00', sortOrder, active: true };
}

const morning = period(10, 'Morning', 1);
const evening = period(11, 'Evening', 2, '16:00');

function requirement(requirementId: number, role: typeof cashier, p: ShiftPeriodView, requiredCount: number): CoverageRequirementView {
    return { requirementId, branchId: 1, requiredCount, role, period: p };
}

describe('mondayOf', () => {
    it.each([
        ['2026-09-28', '2026-09-28'], // Monday stays
        ['2026-09-30', '2026-09-28'], // Wednesday
        ['2026-10-04', '2026-09-28'], // Sunday belongs to the week that started the Monday before
        ['2026-10-05', '2026-10-05'],
    ])('%s -> %s', (input, expected) => {
        expect(mondayOf(input)).toBe(expected);
    });

    it('crosses a month and year boundary', () => {
        expect(mondayOf('2027-01-01')).toBe('2026-12-28');
    });
});

describe('formatDay', () => {
    it('gives the same three-letter month style for every month', () => {
        expect(formatDay('2026-09-28', 'en')).toBe('Mon 28 Sep');
        expect(formatDay('2026-10-01', 'en')).toBe('Thu 1 Oct');
    });
});

describe('addDays', () => {
    it('moves forward and backward across months', () => {
        expect(addDays('2026-09-28', 7)).toBe('2026-10-05');
        expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    });
});

describe('parseRequiredCount', () => {
    it.each([
        ['0', 0],
        ['3', 3],
        [' 12 ', 12],
    ])('accepts %j', (input, expected) => {
        expect(parseRequiredCount(input)).toBe(expected);
    });

    it('accepts the maximum and rejects one above it', () => {
        expect(parseRequiredCount('999')).toBe(999);
        expect(parseRequiredCount('1000')).toBeNull();
    });

    it.each(['', '  ', '-1', '1.5', 'two', '1e3', '9999999999', '99999999999999999999'])('rejects %j', (input) => {
        expect(parseRequiredCount(input)).toBeNull();
    });
});

describe('buildRequirementGrid', () => {
    it('gives one row per role sorted by name, with a cell per period', () => {
        const grid = buildRequirementGrid([cashier, baker], [morning, evening], []);

        expect(grid.map((row) => row.roleName)).toEqual(['Baker', 'Cashier']);
        expect(grid[0].cells.map((cell) => cell.periodId)).toEqual([10, 11]);
    });

    it('leaves a cell null when no requirement exists, and keeps a real 0', () => {
        const grid = buildRequirementGrid([cashier], [morning, evening], [requirement(5, cashier, evening, 0)]);

        expect(grid[0].cells[0]).toEqual({ periodId: 10, requirementId: null, requiredCount: null });
        expect(grid[0].cells[1]).toEqual({ periodId: 11, requirementId: 5, requiredCount: 0 });
    });
});

describe('sortPeriods', () => {
    it('orders by sortOrder, then start time, without mutating the input', () => {
        const input = [evening, period(12, 'Early', 1, '06:00'), morning];

        expect(sortPeriods(input).map((p) => p.name)).toEqual(['Early', 'Morning', 'Evening']);
        expect(input[0]).toBe(evening);
    });
});
