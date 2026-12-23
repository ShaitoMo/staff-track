import { buildUserRows } from '@/lib/user-rows';
import { Branch } from '@/types/branch';
import { Role } from '@/types/role';
import { SafeUser } from '@/types/user';

const roles: Role[] = [
    { roleId: 1, name: 'owner', nameAr: null },
    { roleId: 2, name: 'manager', nameAr: null },
    { roleId: 3, name: 'cashier', nameAr: null },
    { roleId: 4, name: 'cleaner', nameAr: null },
    { roleId: 5, name: 'butcher', nameAr: null },
];

const branches: Branch[] = [
    { branchId: 10, name: 'Main Branch', nameAr: null },
    { branchId: 20, name: 'Downtown Branch', nameAr: null },
];

function user(overrides: Partial<SafeUser> & Pick<SafeUser, 'userId' | 'name' | 'roleId'>): SafeUser {
    return {
        phone: '555-0000',
        isActive: true,
        createdAt: new Date('2026-01-01'),
        roleIds: [overrides.roleId],
        ...overrides,
    };
}

const chips = { allBranches: 'All branches', noBranch: 'Unassigned' };

describe('buildUserRows', () => {
    it('resolves the role name from its id', () => {
        const [row] = buildUserRows(
            [user({ userId: 1, name: 'Alice', roleId: 2 })],
            roles,
            branches,
            [],
            chips,
        );

        expect(row.roleNames).toEqual(['manager']);
    });

    it("names roles in the viewer's language, still telling an owner by the stored name", () => {
        const [row] = buildUserRows(
            [user({ userId: 1, name: 'Olivia', roleId: 1, roleIds: [1, 3] })],
            roles,
            branches,
            [],
            chips,
            'ar',
        );

        expect(row.roleNames).toEqual(['المالك', 'كاشير']);
        expect(row.branchChips).toEqual(['All branches']);
    });

    it('lists every role held by name, all alike', () => {
        const [row] = buildUserRows(
            [user({ userId: 1, name: 'Alice', roleId: 3, roleIds: [3, 4, 5] })],
            roles,
            branches,
            [],
            chips,
        );

        expect(row.roleNames).toEqual(['cashier', 'cleaner', 'butcher']);
    });

    it('falls back to a placeholder for a role id with no matching role', () => {
        const [row] = buildUserRows(
            [user({ userId: 1, name: 'Alice', roleId: 999 })],
            roles,
            branches,
            [],
            chips,
        );

        expect(row.roleNames).toEqual(['#999']);
    });

    it('resolves branch chips from userBranches, including multiple branches', () => {
        const [row] = buildUserRows(
            [user({ userId: 1, name: 'Alice', roleId: 2 })],
            roles,
            branches,
            [
                { userId: 1, branchId: 10 },
                { userId: 1, branchId: 20 },
            ],
            chips,
        );

        expect(row.branchChips).toEqual(['Main Branch', 'Downtown Branch']);
    });

    it('only includes branch links belonging to that user', () => {
        const [row] = buildUserRows(
            [user({ userId: 1, name: 'Alice', roleId: 2 })],
            roles,
            branches,
            [
                { userId: 1, branchId: 10 },
                { userId: 2, branchId: 20 },
            ],
            chips,
        );

        expect(row.branchChips).toEqual(['Main Branch']);
    });

    it('shows "All branches" for an owner with no branch links', () => {
        const [row] = buildUserRows(
            [user({ userId: 1, name: 'Olivia Owner', roleId: 1 })],
            roles,
            branches,
            [],
            chips,
        );

        expect(row.branchChips).toEqual(['All branches']);
    });

    it('shows "Unassigned" for a non-owner with no branch links', () => {
        const [row] = buildUserRows(
            [user({ userId: 1, name: 'New Cashier', roleId: 3 })],
            roles,
            branches,
            [],
            chips,
        );

        expect(row.branchChips).toEqual(['Unassigned']);
    });

    it('carries isActive through unchanged', () => {
        const [row] = buildUserRows(
            [user({ userId: 1, name: 'Alice', roleId: 2, isActive: false })],
            roles,
            branches,
            [],
            chips,
        );

        expect(row.isActive).toBe(false);
    });

    it('sorts rows alphabetically by name', () => {
        const rows = buildUserRows(
            [
                user({ userId: 1, name: 'Zoe', roleId: 3 }),
                user({ userId: 2, name: 'Alice', roleId: 2 }),
                user({ userId: 3, name: 'Mike', roleId: 3 }),
            ],
            roles,
            branches,
            [],
            chips,
        );

        expect(rows.map((row) => row.name)).toEqual(['Alice', 'Mike', 'Zoe']);
    });
});
