import type { Metadata } from "next";
import { Suspense } from "react";
import { AccessMessage } from "@/components/layout/access-message";
import { BranchStack } from "@/components/layout/branch-stack";
import { CoverageSection } from "@/components/coverage/coverage-section";
import { RoleForm } from "@/components/roles/role-form";
import { RoleList } from "@/components/roles/role-list";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { ApiError } from "@/lib/api-client";
import { getDictionary, getI18n } from "@/i18n/server";
import type { Dictionary } from "@/i18n/dictionaries";
import { fetchApi, fetchLocalized } from "@/lib/api-server";
import { localizeNames } from "@/lib/bilingual";
import { OWNER_ROLE } from "@/lib/rbac";
import { buildRoleMembers } from "@/lib/role-members";
import { getSelectedBranchId, getSession } from "@/lib/session";
import { Branch } from "@/types/branch";
import { Role } from "@/types/role";
import { SafeUser } from "@/types/user";

const loading = (t: Dictionary) => (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> {t.roles.loading}
    </div>
);

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getDictionary()).roles.title };
}

export default async function RolesPage({
    searchParams,
}: {
    searchParams: Promise<{ branch?: string }>;
}) {
    const [{ branch }, session, { t, locale }] = await Promise.all([searchParams, getSession(), getI18n()]);

    let branches: Branch[];
    let roles: Role[];
    let users: SafeUser[];

    try {
        [branches, roles, users] = await Promise.all([
            fetchLocalized<Branch>("/api/branches"),
            fetchApi<Role[]>("/api/roles"),
            fetchApi<SafeUser[]>("/api/users"),
        ]);
    } catch (error) {
        if (error instanceof ApiError && error.status === 403) {
            return <AccessMessage title={t.roles.title} message={t.roles.noAccess} />;
        }
        throw error;
    }

    const isOwner = session?.role === OWNER_ROLE;
    // Managers never see the owner role; nobody staffs a period with owners, so coverage leaves it out for everyone.
    const staffRoles = roles.filter((role) => role.name !== OWNER_ROLE);
    const visibleRoles = isOwner ? roles : staffRoles;
    const coverageRoles = localizeNames(staffRoles, locale);

    const branchId = await getSelectedBranchId(branch, branches);
    const branchName = branches.find((b) => b.branchId === branchId)?.name;

    return (
        <div className="flex flex-col gap-10">
            <h1 className="text-xl font-semibold">{t.roles.title}</h1>

            {/* The job here is setting how many of each role a period needs, so coverage leads and the roster follows as reference. */}
            <section aria-labelledby="coverage-heading" className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                    <h2 id="coverage-heading" className="text-lg font-semibold">
                        {branchName ? t.roles.coverageFor(branchName) : t.roles.coverage}
                    </h2>
                    <p className="text-sm text-muted-foreground">{t.coverage.perPeriod}</p>
                </div>
                {branches.length === 0 ? (
                    <Empty>
                        <EmptyHeader>
                            <EmptyTitle>{t.roles.noBranches}</EmptyTitle>
                            <EmptyDescription>{t.roles.noBranchesDescription}</EmptyDescription>
                        </EmptyHeader>
                    </Empty>
                ) : branchId === undefined ? (
                    // "All branches" in the top bar: every branch's requirements, stacked
                    <BranchStack branches={branches} basePath="/roles" query={{}} heading="h3">
                        {(b) => (
                            <Suspense key={b.branchId} fallback={loading(t)}>
                                <CoverageSection branchId={b.branchId} roles={coverageRoles} />
                            </Suspense>
                        )}
                    </BranchStack>
                ) : (
                    <Suspense key={branchId} fallback={loading(t)}>
                        <CoverageSection branchId={branchId} roles={coverageRoles} />
                    </Suspense>
                )}
            </section>

            <section aria-labelledby="roles-heading" className="flex flex-col gap-4 border-t border-border pt-8">
                <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                    <div className="flex flex-col gap-1">
                        <h2 id="roles-heading" className="text-lg font-semibold">{t.roles.roles}</h2>
                        {isOwner ? null : (
                            <p className="text-sm text-muted-foreground">{t.roles.onlyYourBranches}</p>
                        )}
                    </div>
                    {isOwner ? <RoleForm /> : null}
                </div>
                <RoleList roles={buildRoleMembers(visibleRoles, users, locale)} canEdit={isOwner} />
            </section>
        </div>
    );
}
