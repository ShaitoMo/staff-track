import type { Locale } from "@/i18n/locales";
import { localText } from "@/lib/bilingual";
import { Role } from "@/types/role";
import { SafeUser } from "@/types/user";

export interface RoleMember {
    userId: number;
    name: string;
}

export interface RoleWithMembers {
    roleId: number;
    /** The name in the viewer's language; `name` and `nameAr` are the stored pair the owner edits. */
    label: string;
    name: string;
    nameAr: string | null;
    members: RoleMember[];
}

/** Groups the active users under every role they hold; both roles and members come back sorted by name. */
export function buildRoleMembers(roles: Role[], users: SafeUser[], locale: Locale = "en"): RoleWithMembers[] {
    const membersByRole = new Map<number, RoleMember[]>();

    for (const user of users) {
        if (!user.isActive) continue;
        for (const roleId of user.roleIds) {
            const members = membersByRole.get(roleId) ?? [];
            members.push({ userId: user.userId, name: user.name });
            membersByRole.set(roleId, members);
        }
    }

    return roles
        .map((role) => ({
            roleId: role.roleId,
            label: localText(role.name, role.nameAr, locale),
            name: role.name,
            nameAr: role.nameAr,
            members: (membersByRole.get(role.roleId) ?? []).sort((a, b) => a.name.localeCompare(b.name)),
        }))
        .sort((a, b) => a.label.localeCompare(b.label));
}
