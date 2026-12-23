import { en, type Dictionary } from "@/i18n/dictionaries/en";
import type { Locale } from "@/i18n/locales";
import { localText } from "@/lib/bilingual";
import { describeRecurrence } from "@/lib/recurrence-label";
import type { Branch } from "@/types/branch";
import type { Role } from "@/types/role";
import type { TaskViewWire } from "@/types/task";

/** One task definition as the Tasks table and cards show it. */
export interface TaskRow {
    taskId: number;
    title: string;
    branchName: string;
    assignee: string;
    /** A named assignee since deactivated; a role-targeted task is never flagged. */
    assigneeInactive: boolean;
    /** The shelf-guide level it points at; null when it has none. */
    referenceName: string | null;
    /** The reference is turned off somewhere on its path, so staff can't open it in the guide. */
    referenceInactive: boolean;
    schedule: string;
    active: boolean;
}

/** Narrowed to `branchId` when one is chosen; a role-targeted task shows the role it is pooled under. */
export function buildTaskRows(
    tasks: TaskViewWire[],
    branches: Pick<Branch, "branchId" | "name">[],
    roles: Role[],
    branchId?: number,
    words: Dictionary["tasks"] = en.tasks,
    locale: Locale = "en",
): TaskRow[] {
    const branchNames = new Map(branches.map((branch) => [branch.branchId, branch.name]));
    const roleNames = new Map(roles.map((role) => [role.roleId, localText(role.name, role.nameAr, locale)]));

    function assigneeName(task: TaskViewWire): string {
        if (task.assignee !== null) {
            return task.assignee.name;
        }
        if (task.assigned_role_id !== null) {
            return roleNames.get(task.assigned_role_id) ?? `#${task.assigned_role_id}`;
        }
        return words.unassigned;
    }

    return tasks
        .filter((task) => branchId === undefined || task.branch_id === branchId)
        .map((task) => ({
            taskId: task.task_id,
            title: localText(task.title, task.title_ar, locale),
            branchName: branchNames.get(task.branch_id) ?? `#${task.branch_id}`,
            assignee: assigneeName(task),
            assigneeInactive: task.assignee?.active === false,
            referenceName: (locale === "ar" ? task.reference?.name_ar : task.reference?.name) ?? null,
            referenceInactive: task.reference?.active === false,
            schedule: describeRecurrence(task.recurrence, words.recurrence),
            active: task.active,
        }));
}
