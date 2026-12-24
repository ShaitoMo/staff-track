import type { Locale } from '@/i18n/locales';
import { localText } from '@/lib/bilingual';
import { OWNER_ROLE } from '@/lib/rbac';
import { Branch } from '@/types/branch';
import { Role } from '@/types/role';
import { SafeUser } from '@/types/user';
import { UserBranch } from '@/types/user-branch';

export interface UserRow {
    userId: number;
    name: string;
    phone: string;
    /** Every role held, all alike, in role-id order. */
    roleNames: string[];
    isActive: boolean;
    branchChips: string[];
}

/**
 * Joins the raw GET /api/users, /api/roles, /api/branches, and /api/user-branches responses
 * into one sortable, chip-ready row per user. Branch filtering happens server-side (branch_id
 * on GET /api/users); this only joins and sorts whatever list it's handed.
 */
export function buildUserRows(
    users: SafeUser[],
    roles: Role[],
    branches: Branch[],
    userBranches: UserBranch[],
    chips: { allBranches: string; noBranch: string },
    locale: Locale = 'en',
): UserRow[] {
    const roleNameById = new Map(roles.map((role) => [role.roleId, localText(role.name, role.nameAr, locale)]));
    // by the stored name: the shown one depends on the language
    const ownerRoleId = roles.find((role) => role.name === OWNER_ROLE)?.roleId;
    const branchNameById = new Map(branches.map((branch) => [branch.branchId, branch.name]));

    const rows = users.map((user): UserRow => {
        const roleNames = user.roleIds.map((roleId) => roleNameById.get(roleId) ?? `#${roleId}`);
        const links = userBranches.filter((link) => link.userId === user.userId);
        const branchChips = links.length > 0
            ? links.map((link) => branchNameById.get(link.branchId) ?? `#${link.branchId}`)
            : [user.roleIds.some((roleId) => roleId === ownerRoleId) ? chips.allBranches : chips.noBranch];

        return {
            userId: user.userId,
            name: user.name,
            phone: user.phone,
            roleNames,
            isActive: user.isActive,
            branchChips,
        };
    });

    return rows.sort((a, b) => a.name.localeCompare(b.name));
}
