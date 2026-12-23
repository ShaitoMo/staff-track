import { AccessMessage } from "@/components/layout/access-message";
import { TaskCards } from "@/components/tasks/task-cards";
import { TaskTable } from "@/components/tasks/task-table";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { ApiError } from "@/lib/api-client";
import { getI18n } from "@/i18n/server";
import { fetchApi, fetchLocalized } from "@/lib/api-server";
import { Branch } from "@/types/branch";
import { Role } from "@/types/role";
import { TaskViewWire } from "@/types/task";
import { buildTaskRows } from "@/lib/task-rows";

/** The task definitions (not their dated instances): streams in behind the page's Suspense boundary. */
export async function TaskDefinitions({ branchId }: { branchId?: number }) {
    const { t, locale } = await getI18n();
    let tasks: TaskViewWire[];
    let branches: Branch[];
    let roles: Role[];

    try {
        [tasks, branches, roles] = await Promise.all([
            fetchApi<TaskViewWire[]>("/api/tasks"),
            fetchLocalized<Branch>("/api/branches"),
            fetchApi<Role[]>("/api/roles"),
        ]);
    } catch (error) {
        if (error instanceof ApiError && error.status === 403) {
            return <AccessMessage title={t.tasks.title} message={t.tasks.noAccess} />;
        }
        throw error;
    }

    const rows = buildTaskRows(tasks, branches, roles, branchId, t.tasks, locale);

    return (
        <div className="flex flex-col gap-4">
            {rows.length === 0 ? (
                <Empty>
                    <EmptyHeader>
                        <EmptyTitle>{t.tasks.noTasksFound}</EmptyTitle>
                        <EmptyDescription>{branchId !== undefined ? t.tasks.branchHasNoTasks : t.tasks.noTasksYet}</EmptyDescription>
                    </EmptyHeader>
                </Empty>
            ) : (
                <>
                    <TaskTable rows={rows} />
                    <TaskCards rows={rows} />
                </>
            )}
        </div>
    );
}
