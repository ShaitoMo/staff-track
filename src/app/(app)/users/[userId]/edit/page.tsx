import type { Metadata } from "next";
import { AlertCircleIcon } from "lucide-react";
import { AccessMessage } from "@/components/layout/access-message";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ResetPasswordForm } from "@/components/users/reset-password-form";
import { UserForm } from "@/components/users/user-form";
import { ApiError } from "@/lib/api-client";
import { getDictionary, getI18n } from "@/i18n/server";
import { localizeNames } from "@/lib/bilingual";
import { fetchApi, fetchLocalized } from "@/lib/api-server";
import { OWNER_ROLE } from "@/lib/rbac";
import { getSession } from "@/lib/session";
import { Branch } from "@/types/branch";
import { Role } from "@/types/role";
import { SafeUser } from "@/types/user";
import { UserBranch } from "@/types/user-branch";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getDictionary()).users.editTitle };
}

export default async function EditUserPage({
    params,
    searchParams,
}: {
    params: Promise<{ userId: string }>;
    searchParams: Promise<{ branch_warning?: string }>;
}) {
    const [{ userId: userIdParam }, { branch_warning }, { t, locale }] = await Promise.all([params, searchParams, getI18n()]);

    if (!/^\d+$/.test(userIdParam)) {
        return <AccessMessage title={t.users.editTitle} message={t.users.invalid} />;
    }
    const userId = Number(userIdParam);

    const session = await getSession();

    let targetUser: SafeUser;
    let roles: Role[];
    let branches: Branch[];
    let userBranches: UserBranch[];

    try {
        [targetUser, roles, branches, userBranches] = await Promise.all([
            fetchApi<SafeUser>(`/api/users/${userId}`),
            fetchApi<Role[]>("/api/roles"),
            fetchLocalized<Branch>("/api/branches"),
            fetchApi<UserBranch[]>(`/api/user-branches?userId=${userId}`),
        ]);
    } catch (error) {
        if (error instanceof ApiError && error.status === 403) {
            return <AccessMessage title={t.users.editTitle} message={t.users.noEditAccess} />;
        }
        if (error instanceof ApiError && error.status === 404) {
            return <AccessMessage title={t.users.editTitle} message={t.users.notFound} />;
        }
        throw error;
    }

    // Excludes "owner" as an assignable choice, except to correctly display it when it's
    // already the target's current role (e.g. an owner editing their own profile).
    const assignableRoles = localizeNames(roles.filter((role) => role.name !== OWNER_ROLE || targetUser.roleIds.includes(role.roleId)), locale);
    const canEditRoleAndStatus = session?.role === OWNER_ROLE && session.userId !== userId;

    const failedBranchNames = (branch_warning ?? "")
        .split(",")
        .map((id) => branches.find((branch) => branch.branchId === Number(id))?.name)
        .filter((name): name is string => Boolean(name));

    return (
        <div className="flex flex-col gap-4">
            <h1 className="text-xl font-semibold">{t.setup.editName(targetUser.name)}</h1>
            {branch_warning && (
                <Alert variant="destructive" className="max-w-5xl">
                    <AlertCircleIcon />
                    <AlertDescription>{t.users.createdButLinks(failedBranchNames)}</AlertDescription>
                </Alert>
            )}
            <UserForm
                mode="edit"
                userId={userId}
                roles={assignableRoles}
                branches={branches}
                canEditRoleAndStatus={canEditRoleAndStatus}
                initialValues={{
                    name: targetUser.name,
                    phone: targetUser.phone,
                    roleIds: targetUser.roleIds,
                    isActive: targetUser.isActive,
                    branchLinks: userBranches
                        .filter((link) => link.userId === userId)
                        .map((link) => ({ branchId: link.branchId, machineEmployeeId: link.machineEmployeeId })),
                }}
            />
            {/* your own password is changed from the account menu, where the current one is asked for */}
            {session?.userId !== userId ? <ResetPasswordForm userId={userId} name={targetUser.name} /> : null}
        </div>
    );
}
