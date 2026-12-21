import { request } from "@/lib/api-client";
import type { CopyWeekResult } from "@/types/shift";
import type { WireChange } from "@/lib/schedule-draft";

/** The schedule grid's draft for one branch's week, saved whole or not at all. */
export async function saveScheduleDraft(branchId: number, weekStart: string, changes: WireChange[]): Promise<void> {
    await request("/api/shifts/batch", {
        method: "POST",
        json: { branch_id: branchId, week_start: weekStart, changes },
    });
}

export async function copyWeek(branchId: number, weekStart: string): Promise<CopyWeekResult> {
    const res = await request("/api/shifts/copy-week", {
        method: "POST",
        json: { branch_id: branchId, week_start: weekStart },
    });
    return res.json();
}
