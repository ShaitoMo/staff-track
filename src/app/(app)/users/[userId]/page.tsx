import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessMessage } from "@/components/layout/access-message";
import { MonthBar } from "@/components/profile/month-bar";
import { MonthRecord } from "@/components/profile/month-record";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { getDictionary, getI18n } from "@/i18n/server";
import { ApiError } from "@/lib/api-client";
import { fetchApi, fetchLocalized } from "@/lib/api-server";
import { parseMonthParam } from "@/lib/profile-record";
import { todayDateString } from "@/lib/instance-rows";
import { MANAGER_ROLE, OWNER_ROLE } from "@/lib/rbac";
import { getSession } from "@/lib/session";
import { TOUCH_HEIGHT } from "@/lib/touch";
import { buildUserRows } from "@/lib/user-rows";
import { cn } from "@/lib/utils";
import { Branch } from "@/types/branch";
import { Role } from "@/types/role";
import { SafeUser } from "@/types/user";
import { UserBranch } from "@/types/user-branch";

/** The person's name, as the page's h1; "Profile" when they can't be shown. */
export async function generateMetadata({ params }: { params: Promise<{ userId: string }> }): Promise<Metadata> {
    const [{ userId }, t] = await Promise.all([params, getDictionary()]);
    const user = /^\d+$/.test(userId) ? await fetchApi<SafeUser>(`/api/users/${userId}`).catch(() => null) : null;

    return { title: user?.name ?? t.profile.title };
}

/** One person: who they are, then a month of their attendance and tasks. For owners and managers. */
export default async function ProfilePage({
    params,
    searchParams,
}: {
    params: Promise<{ userId: string }>;
    searchParams: Promise<{ month?: string; show?: string }>;
}) {
    const [{ userId: userIdParam }, { month: monthParam, show }, session, { t, locale }] = await Promise.all([
        params,
        searchParams,
        getSession(),
        getI18n(),
    ]);

    // staff may read their own account through the API, but have their own pages for the rest
    if (session?.role !== OWNER_ROLE && session?.role !== MANAGER_ROLE) {
        return <AccessMessage title={t.profile.title} message={t.profile.noAccess} />;
    }
    if (!/^\d+$/.test(userIdParam)) {
        return <AccessMessage title={t.profile.title} message={t.users.invalid} />;
    }
    const userId = Number(userIdParam);

    let user: SafeUser;
    let roles: Role[];
    let branches: Branch[];
    let userBranches: UserBranch[];

    try {
        [user, roles, branches, userBranches] = await Promise.all([
            fetchApi<SafeUser>(`/api/users/${userId}`),
            fetchApi<Role[]>("/api/roles"),
            fetchLocalized<Branch>("/api/branches"),
            fetchApi<UserBranch[]>(`/api/user-branches?userId=${userId}`),
        ]);
    } catch (error) {
        if (error instanceof ApiError && error.status === 403) {
            return <AccessMessage title={t.profile.title} message={t.profile.noAccess} />;
        }
        if (error instanceof ApiError && error.status === 404) {
            return <AccessMessage title={t.profile.title} message={t.users.notFound} />;
        }
        throw error;
    }

    const [person] = buildUserRows([user], roles, branches, userBranches, {
        allBranches: t.common.allBranches,
        noBranch: t.users.noBranch,
    }, locale);
    const today = todayDateString();
    const month = parseMonthParam(monthParam, today);
    const problemsOnly = show === "problems";

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <h1 className="text-xl font-semibold"><bdi>{person.name}</bdi></h1>
                        <Badge variant="outline" className={cn(!person.isActive && "border-dashed text-muted-foreground")}>
                            {person.isActive ? t.setup.active : t.setup.inactive}
                        </Badge>
                    </div>
                    <Link href={`/users/${userId}/edit`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), TOUCH_HEIGHT)}>
                        {t.common.edit}
                    </Link>
                </div>
                <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
                    <div>
                        <dt className="text-xs font-medium text-muted-foreground">{t.profile.phone}</dt>
                        <dd className="font-mono"><bdi dir="ltr">{person.phone}</bdi></dd>
                    </div>
                    <div>
                        <dt className="text-xs font-medium text-muted-foreground">{t.profile.roles}</dt>
                        <dd className="capitalize"><bdi>{person.roleNames.join(t.common.listSeparator)}</bdi></dd>
                    </div>
                    <div>
                        <dt className="text-xs font-medium text-muted-foreground">{t.profile.branches}</dt>
                        <dd><bdi>{person.branchChips.join(t.common.listSeparator)}</bdi></dd>
                    </div>
                </dl>
            </div>

            <MonthBar basePath={`/users/${userId}`} month={month} thisMonth={today.slice(0, 7)} problemsOnly={problemsOnly} />
            {/* keyed on the month alone: switching to problems only keeps the page on screen while it narrows */}
            <Suspense
                key={month}
                fallback={<div className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner /> {t.attendance.loading}</div>}
            >
                <MonthRecord
                    userId={userId}
                    name={person.name}
                    month={month}
                    today={today}
                    branches={branches}
                    onlyBranchIds={session.role === MANAGER_ROLE ? session.branchIds : null}
                    problemsOnly={problemsOnly}
                />
            </Suspense>
        </div>
    );
}
