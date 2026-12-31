import { AccessMessage } from "@/components/layout/access-message";
import { BranchesFailedAlert, settledOrThrow } from "@/components/layout/branches-failed-alert";
import { AttendanceCounts, TasksDue } from "@/components/dashboard/branch-counts";
import { DayTimeline } from "@/components/dashboard/day-timeline";
import { FixList } from "@/components/dashboard/fix-list";
import type { BranchSummary } from "@/components/dashboard/gap-text";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { getI18n } from "@/i18n/server";
import { ApiError } from "@/lib/api-client";
import { localizeNames } from "@/lib/bilingual";
import { fetchApi, fetchLocalized, fetchSchedule } from "@/lib/api-server";
import { getSelectedBranchId } from "@/lib/session";
import { mondayOf } from "@/lib/coverage-rows";
import { branchDay } from "@/lib/dashboard-day";
import { DayClock, minutesOf } from "@/lib/day-timeline";
import { machineClockOf } from "@/lib/machine-time";
import { MANAGER_ROLE } from "@/lib/rbac";
import { Branch } from "@/types/branch";
import { CoverageGapRow } from "@/types/coverage-gap";
import { DashboardResponse } from "@/types/dashboard";
import { Role } from "@/types/role";
import { ShiftPeriodView } from "@/types/shift-period";

/**
 * The day across the branch chosen in the top bar, or every branch the viewer runs — all of them
 * for an owner, their own for a manager (GET /api/branches is already scoped). Everything is who is *scheduled*, and attendance
 * shows only for days already past: imports lag the day, so this never claims who is in right
 * now. Branches keep their own order, so each is found in the same place every day. Reads fire together, settled per branch so
 * one failing branch doesn't hide the rest.
 */
export async function BranchesToday({ date, today, branchParam }: { date: string; today: string; branchParam?: string }) {
    const { t, locale } = await getI18n();
    const week = mondayOf(date);
    // worked out at page load, like the staff Home's; no ticking timer
    const clock: DayClock =
        date < today ? { kind: "past" } : date > today ? { kind: "future" } : { kind: "today", now: minutesOf(machineClockOf(new Date())) };
    let branches: Branch[];
    let roles: Role[];

    try {
        [branches, roles] = await Promise.all([fetchLocalized<Branch>("/api/branches"), fetchApi<Role[]>("/api/roles")]);
    } catch (error) {
        // a role changed within the token's 10 minutes
        if (error instanceof ApiError && error.status === 403) {
            return <AccessMessage title={t.dashboard.title} message={t.dashboard.noAccess} />;
        }
        throw error;
    }

    if (branches.length === 0) {
        return (
            <Empty>
                <EmptyHeader>
                    <EmptyTitle>{t.dashboard.noBranches}</EmptyTitle>
                    <EmptyDescription>{t.dashboard.noBranchesDescription}</EmptyDescription>
                </EmptyHeader>
            </Empty>
        );
    }

    // the top bar's branch, or every branch for "All branches"
    const selectedId = await getSelectedBranchId(branchParam, branches);
    const shown = selectedId === undefined ? branches : branches.filter((branch) => branch.branchId === selectedId);

    let values: BranchSummary[];
    let failed: number;
    const roleNames = localizeNames(roles, locale);

    try {
        ({ values, failed } = settledOrThrow(
            await Promise.allSettled(
                shown.map(async (branch): Promise<BranchSummary> => {
                    const [schedule, stats, gaps, periods] = await Promise.all([
                        fetchSchedule(branch.branchId, week),
                        fetchApi<DashboardResponse>(`/api/dashboard?branch_id=${branch.branchId}&from=${date}&to=${date}`),
                        fetchApi<CoverageGapRow[]>(`/api/branches/${branch.branchId}/coverage?weekStart=${week}`),
                        fetchApi<ShiftPeriodView[]>(`/api/periods?branchId=${branch.branchId}`),
                    ]);
                    return { branchId: branch.branchId, name: branch.name, day: branchDay(schedule, date, gaps, roleNames, periods), stats };
                }),
            ),
        ));
    } catch (error) {
        // every branch failed, likely on the same lapsed role as above: same message, not the error boundary
        if (error instanceof ApiError && error.status === 403) {
            return <AccessMessage title={t.dashboard.title} message={t.dashboard.noAccess} />;
        }
        throw error;
    }
    // by the stored name: `roleNames` is in the viewer's language
    const managerRoleId = roles.find((role) => role.name === MANAGER_ROLE)?.roleId;

    return (
        <div className="flex flex-col gap-4">
            <BranchesFailedAlert failed={failed} consequence={t.dashboard.failedConsequence} />
            <DayTimeline branches={values} clock={clock} date={date} week={week} managerRoleId={managerRoleId} t={t} />
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
                <div className="min-w-0 lg:col-span-2">
                    <FixList branches={values} clock={clock} date={date} week={week} managerRoleId={managerRoleId} t={t} />
                </div>
                <div className="flex min-w-0 flex-col gap-4">
                    <TasksDue branches={values} date={date} t={t} />
                    <AttendanceCounts branches={values} date={date} attendanceIn={clock.kind === "past"} t={t} />
                </div>
            </div>
        </div>
    );
}
