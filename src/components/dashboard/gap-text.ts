import type { Dictionary } from "@/i18n/dictionaries";
import { isolate } from "@/i18n/locales";
import type { BranchDay, DayPeriod } from "@/lib/dashboard-day";
import { slotKey } from "@/lib/schedule-grid";
import type { DashboardResponse } from "@/types/dashboard";

export interface BranchSummary {
    branchId: number;
    name: string;
    day: BranchDay;
    stats: Pick<DashboardResponse, "attendance" | "tasks">;
}

/** The schedule in edit mode, open on this period's first missing role: a shortage's, else the manager it has none of. */
export function fillHref({
    branchId,
    period,
    date,
    week,
    managerRoleId,
}: {
    branchId: number;
    period: DayPeriod;
    date: string;
    week: string;
    managerRoleId: number | undefined;
}): string {
    const roleId = period.shortages[0]?.roleId ?? managerRoleId;
    const slot = period.periodId === null ? null : [slotKey(date, period.periodId), roleId].filter((part) => part !== undefined).join(":");
    return `/schedule?${new URLSearchParams({ branch: String(branchId), week, mode: "edit", ...(slot !== null && { slot }) })}`;
}

/** 'Short: 1 manager, 1 cleaner', and 'No manager scheduled' unless the shortage already names the manager. */
export function gapText(period: DayPeriod, managerRoleId: number | undefined, t: Dictionary): string {
    const shortOfManager = period.shortages.some((item) => item.roleId === managerRoleId);

    return [
        period.shortages.length > 0
            ? t.dashboard.short(period.shortages.map((item) => `${item.short} ${isolate(item.roleName)}`).join(t.common.listSeparator))
            : null,
        period.managers.length === 0 && !shortOfManager ? t.dashboard.noManagerScheduled : null,
    ]
        .filter((part) => part !== null)
        .join(" · ");
}
