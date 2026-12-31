import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessMessage } from "@/components/layout/access-message";
import { InstanceFilters } from "@/components/tasks/instance-filters";
import { TaskDefinitions } from "@/components/tasks/task-definitions";
import { TaskInstances } from "@/components/tasks/task-instances";
import { buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { getDictionary } from "@/i18n/server";
import { fetchLocalized } from "@/lib/api-server";
import { parseDateParam } from "@/lib/instance-rows";
import { MANAGER_ROLE, OWNER_ROLE } from "@/lib/rbac";
import { CHOSEN } from "@/lib/selection";
import { getSelectedBranchId, getSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { Branch } from "@/types/branch";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getDictionary()).tasks.title };
}

export default async function TasksPage({
    searchParams,
}: {
    searchParams: Promise<{ view?: string; branch?: string; date?: string; status?: string }>;
}) {
    const [{ view, branch, date: dateParam, status }, session, t] = await Promise.all([searchParams, getSession(), getDictionary()]);

    // staff would otherwise see the management chrome (Add task, view tabs) above the inner 403
    if (session?.role !== OWNER_ROLE && session?.role !== MANAGER_ROLE) {
        return <AccessMessage title={t.tasks.title} message={t.tasks.noAccess} />;
    }

    // a failed read leaves every branch selected; the views below then show their own access message
    const branches = await fetchLocalized<Branch>("/api/branches").catch((): Branch[] => []);
    const branchId = await getSelectedBranchId(branch, branches);
    const showInstances = view === "instances";
    const date = parseDateParam(dateParam);
    // the dashboard's "Review" opens on just these; any other status is ignored
    const onlyToReview = showInstances && status === "completed";
    const allQuery = new URLSearchParams({ view: "instances", date, ...(branchId !== undefined && { branch: String(branchId) }) });

    return (
        <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
                <h1 className="text-xl font-semibold">{t.tasks.title}</h1>
                <Link href="/tasks/new" className={buttonVariants({ size: "sm" })}>
                    {t.tasks.addTask}
                </Link>
            </div>
            <nav className="flex gap-2">
                <Link
                    href="/tasks"
                    aria-current={showInstances ? undefined : "page"}
                    className={cn(buttonVariants({ variant: "outline", size: "sm" }), !showInstances && CHOSEN)}
                >
                    {t.tasks.tabTasks}
                </Link>
                <Link
                    href="/tasks?view=instances"
                    aria-current={showInstances ? "page" : undefined}
                    className={cn(buttonVariants({ variant: "outline", size: "sm" }), showInstances && CHOSEN)}
                >
                    {t.tasks.tabInstances}
                </Link>
            </nav>
            {showInstances ? <InstanceFilters date={date} branchId={branchId} /> : null}
            {onlyToReview ? (
                <p className="text-sm text-muted-foreground">
                    {t.tasks.onlyToReview}{" "}
                    <Link href={`/tasks?${allQuery}`} className="text-primary underline-offset-4 hover:underline">
                        {t.tasks.showAll}
                    </Link>
                </p>
            ) : null}
            {/* Keyed so a new date/branch/view shows the fallback instead of keeping the old content on screen. */}
            <Suspense
                key={`${showInstances}-${date}-${branchId}-${onlyToReview}`}
                fallback={
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Spinner /> {t.tasks.loading}
                    </div>
                }
            >
                {showInstances ? <TaskInstances date={date} branchId={branchId} onlyToReview={onlyToReview} /> : <TaskDefinitions branchId={branchId} />}
            </Suspense>
        </div>
    );
}
