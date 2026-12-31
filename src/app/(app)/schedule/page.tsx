import type { Metadata } from "next";
import { Suspense } from "react";
import { AccessMessage } from "@/components/layout/access-message";
import { BranchStack } from "@/components/layout/branch-stack";
import { WeekNav } from "@/components/layout/week-nav";
import { PrintButton } from "@/components/schedule/print-button";
import { ScheduleSection } from "@/components/schedule/schedule-section";
import { StaffSchedule } from "@/components/schedule/staff-schedule";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import type { Dictionary } from "@/i18n/dictionaries";
import { getDictionary, getI18n } from "@/i18n/server";
import { ApiError } from "@/lib/api-client";
import { fetchApi, fetchLocalized } from "@/lib/api-server";
import { mondayOf } from "@/lib/coverage-rows";
import { parseDateParam, todayDateString } from "@/lib/instance-rows";
import { localizeNames } from "@/lib/bilingual";
import { MANAGER_ROLE, OWNER_ROLE } from "@/lib/rbac";
import { getSelectedBranchId, getSession } from "@/lib/session";
import { Branch } from "@/types/branch";
import { Role } from "@/types/role";

const loading = (t: Dictionary) => (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> {t.schedule.loading}
    </div>
);

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getDictionary()).schedule.title };
}

export default async function SchedulePage({
    searchParams,
}: {
    searchParams: Promise<{ branch?: string; week?: string; slot?: string }>;
}) {
    const [{ branch, week, slot }, session, { t, locale }] = await Promise.all([searchParams, getSession(), getI18n()]);
    const requestedBranchId = branch && /^\d+$/.test(branch) ? Number(branch) : undefined;
    const weekStart = mondayOf(parseDateParam(week));

    // Staff get the read-only view; it reads only their own branches, through the staff-open endpoint.
    if (session && session.role !== OWNER_ROLE && session.role !== MANAGER_ROLE) {
        return (
            <div className="flex flex-col gap-6">
                <h1 className="text-xl font-semibold">{t.schedule.title}</h1>
                <Suspense key={`${branch}-${weekStart}`} fallback={loading(t)}>
                    <StaffSchedule
                        userId={session.userId}
                        branchIds={session.branchIds}
                        requestedBranchId={requestedBranchId}
                        weekStart={weekStart}
                    />
                </Suspense>
            </div>
        );
    }

    let branches: Branch[];
    let roles: Role[];

    try {
        [branches, roles] = await Promise.all([
            fetchLocalized<Branch>("/api/branches"),
            fetchApi<Role[]>("/api/roles"),
        ]);
    } catch (error) {
        if (error instanceof ApiError && error.status === 403) {
            return <AccessMessage title={t.schedule.title} message={t.schedule.noAccess} />;
        }
        throw error;
    }

    const visibleRoles = localizeNames(session?.role === OWNER_ROLE ? roles : roles.filter((role) => role.name !== OWNER_ROLE), locale);

    const branchId = await getSelectedBranchId(branch, branches);
    const branchName = branches.find((b) => b.branchId === branchId)?.name;

    if (branches.length === 0) {
        return (
            <div className="flex flex-col gap-6">
                <h1 className="text-xl font-semibold">{t.schedule.title}</h1>
                <Empty>
                    <EmptyHeader>
                        <EmptyTitle>{t.schedule.noBranches}</EmptyTitle>
                        <EmptyDescription>{t.schedule.noBranchesDescription}</EmptyDescription>
                    </EmptyHeader>
                </Empty>
            </div>
        );
    }

    // "All branches" in the top bar: one week nav, then every branch's schedule
    if (branchId === undefined) {
        return (
            <div data-print-target data-page-width="full" className="flex flex-col gap-6">
                <h1 className="text-xl font-semibold">{t.schedule.title}</h1>
                <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                    <WeekNav
                        basePath="/schedule"
                        weekStart={weekStart}
                        thisWeek={mondayOf(todayDateString())}
                        query={{}}
                    />
                    <PrintButton />
                </div>
                <BranchStack branches={branches} basePath="/schedule" query={{ week: weekStart }}>
                    {(b) => (
                        <Suspense key={`${b.branchId}-${weekStart}`} fallback={loading(t)}>
                            <ScheduleSection
                                branchId={b.branchId}
                                weekStart={weekStart}
                                roles={visibleRoles}
                                showWeekNav={false}
                            />
                        </Suspense>
                    )}
                </BranchStack>
            </div>
        );
    }

    return (
        <div data-print-target data-page-width="full" className="flex flex-col gap-6">
            <h1 className="text-xl font-semibold">{t.schedule.titleFor(branchName ?? "")}</h1>
            <Suspense key={`${branchId}-${weekStart}`} fallback={loading(t)}>
                <ScheduleSection branchId={branchId} weekStart={weekStart} roles={visibleRoles} openSlot={slot} />
            </Suspense>
        </div>
    );
}
