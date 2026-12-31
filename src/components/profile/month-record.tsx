import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";
import { StatusBadge } from "@/components/attendance/attendance-status";
import { ShiftList } from "@/components/attendance/shift-list";
import { ShiftTable } from "@/components/attendance/shift-table";
import { TodayMark } from "@/components/layout/today-mark";
import { LinkPending } from "@/components/profile/link-pending";
import { MonthBar } from "@/components/profile/month-bar";
import { Figures, NoRows, Panel, PanelLink, PanelRow, PanelRows } from "@/components/profile/panel";
import { PastMonths } from "@/components/profile/past-months";
import { OutcomeBadge, TaskRecord } from "@/components/profile/task-record";
import { PhotoLink } from "@/components/tasks/photo-link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { fetchApi } from "@/lib/api-server";
import { AttendanceRow, buildAttendanceRows, formatMinutes } from "@/lib/attendance-rows";
import { localText } from "@/lib/bilingual";
import { formatDay, formatMonth } from "@/lib/coverage-rows";
import { isAttendanceProblem, isTaskProblem, monthRange, monthSummary, monthWindow, taskOutcome } from "@/lib/profile-record";
import { LATE_GRACE_MINUTES } from "@/lib/schedule-vs-actual";
import { TOUCH_HEIGHT } from "@/lib/touch";
import { cn } from "@/lib/utils";
import type { AttendanceFreshnessView } from "@/types/attendance";
import type { Branch } from "@/types/branch";
import type { ScheduleVsActualRow } from "@/types/schedule-vs-actual";
import type { TaskRecordView } from "@/types/task-record";

const TEXT_LINK = "text-primary underline-offset-4 hover:underline";
const ROW_LINK = cn(TEXT_LINK, "inline-flex w-fit items-center py-0.5 text-xs [@media(pointer:coarse)]:min-h-11");
const RECENT_TASKS = 5;

const attendanceHref = (row: AttendanceRow) => `/attendance?${new URLSearchParams({ branch: String(row.branchId), date: row.shiftDate })}`;

function Nothing({ children }: { children: React.ReactNode }) {
    return <p className="rounded-lg border border-border bg-card px-4 py-6 text-sm text-muted-foreground">{children}</p>;
}

/**
 * One person's month. The overview holds the figures, every issue, the latest tasks and the past
 * months; `show` swaps it for the month's full shifts or tasks.
 */
export async function MonthRecord({
    userId,
    name,
    month,
    today,
    branches,
    onlyBranchIds,
    show,
}: {
    userId: number;
    name: string;
    month: string;
    today: string;
    branches: Branch[];
    /** The branches a manager is held to; null for an owner. */
    onlyBranchIds: number[] | null;
    show: "overview" | "attendance" | "tasks";
}) {
    const { t, locale } = await getI18n();
    const thisMonth = today.slice(0, 7);
    const shownMonths = monthWindow(month, thisMonth);
    const range = `from=${monthRange(shownMonths[0]).from}&to=${monthRange(shownMonths[shownMonths.length - 1]).to}`;
    const [allShifts, allTasks] = await Promise.all([
        fetchApi<ScheduleVsActualRow[]>(`/api/users/${userId}/schedule-vs-actual?${range}`),
        fetchApi<TaskRecordView[]>(`/api/users/${userId}/task-record?${range}`),
    ]);

    // the API gives a manager all of their own shifts, those at a branch they have since left included
    const report = onlyBranchIds === null ? allShifts : allShifts.filter((row) => onlyBranchIds.includes(row.branch_id));

    // from the shifts, not the person's branches today: they may have left one since
    const freshness = await Promise.all(
        [...new Set(report.map((row) => row.branch_id))].map((id) => fetchApi<AttendanceFreshnessView>(`/api/branches/${id}/attendance-freshness`)),
    );
    const latestPunches = new Map(
        freshness.map((branch) => [branch.branch_id, branch.latest_punch === null ? null : new Date(branch.latest_punch)]),
    );
    const rows = buildAttendanceRows(report, [], { latestPunches, words: t.attendance.rows }).toReversed();

    const shifts = rows.filter((row) => row.shiftDate.startsWith(month));
    const tasks = allTasks.filter((task) => task.dueDate.startsWith(month));
    const showBranch = new Set([...shifts.map((row) => row.branchId), ...tasks.map((task) => task.branchId)]).size > 1;
    const branchNames = new Map(branches.map((branch) => [branch.branchId, branch.name]));
    const branchNote = (branchId: number) => (showBranch ? <span><bdi>{branchNames.get(branchId)}</bdi></span> : null);
    const monthName = formatMonth(month, locale);
    const href = (to: string, view = show) => `/users/${userId}?${new URLSearchParams({ month: to, ...(view === "overview" ? {} : { show: view }) })}`;

    const bar = (heading: string) => (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 className="text-lg font-semibold">{heading}</h2>
            <MonthBar month={month} thisMonth={thisMonth} href={href} />
        </div>
    );

    const fixLink = (row: AttendanceRow) =>
        row.fix === null ? null : (
            <Link href={attendanceHref(row)} aria-label={`${t.profile.fixPunch}: ${formatDay(row.shiftDate, locale)}`} className={ROW_LINK}>
                {t.profile.fixPunch}
            </Link>
        );

    if (show !== "overview") {
        const lead = (row: AttendanceRow) => (
            <>
                {formatDay(row.shiftDate, locale)}
                {row.shiftDate === today ? <TodayMark /> : null}
                <span className="text-xs font-normal text-muted-foreground">{branchNote(row.branchId)}</span>
            </>
        );
        const started = shifts.filter((row) => row.status !== "upcoming");
        const ahead = shifts.filter((row) => row.status === "upcoming").toReversed();

        return (
            <div className="flex flex-col gap-4">
                <Link href={href(month, "overview")} scroll={false} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-fit", TOUCH_HEIGHT)}>
                    <LinkPending><ArrowLeftIcon className="rtl:rotate-180" /></LinkPending>
                    {t.profile.backToOverview}
                </Link>
                {bar(show === "attendance" ? t.profile.attendance : t.profile.tasks)}
                <p className="max-w-prose text-sm text-muted-foreground">
                    {show === "attendance" ? t.profile.graceNote(LATE_GRACE_MINUTES) : t.profile.roleTasksNote}
                </p>
                {show === "tasks" ? (
                    tasks.length === 0 ? (
                        <Nothing>{t.profile.noTasks}</Nothing>
                    ) : (
                        <TaskRecord tasks={tasks} today={today} caption={t.profile.tasksCaption(name, monthName)} showBranch={showBranch} />
                    )
                ) : (
                    <>
                        {shifts.length === 0 ? <Nothing>{t.profile.noShifts}</Nothing> : null}
                        {started.length > 0 ? (
                            <>
                                <ShiftList rows={started} today={today} lead={lead} extra={fixLink} />
                                <ShiftTable rows={started} today={today} caption={t.profile.shiftsCaption(name, monthName)} lead={lead} extra={fixLink} />
                            </>
                        ) : null}
                        {ahead.length > 0 ? (
                            <>
                                <h3 className="mt-1 text-sm font-medium">{t.profile.stillAhead}</h3>
                                <ShiftList rows={ahead} today={today} lead={lead} />
                                <ShiftTable rows={ahead} today={today} caption={t.profile.aheadCaption(name, monthName)} lead={lead} />
                            </>
                        ) : null}
                    </>
                )}
            </div>
        );
    }

    const summaries = shownMonths.map((of) => ({
        month: of,
        summary: monthSummary(
            rows.filter((row) => row.shiftDate.startsWith(of)),
            report.filter((row) => row.shift_date.startsWith(of)),
            allTasks.filter((task) => task.dueDate.startsWith(of)),
            today,
        ),
    }));
    // someone new has no months before their first one
    const history = summaries.slice(summaries.findIndex(({ month: of, summary }) => of === month || summary.shifts + summary.tasks > 0));
    const { attendance, work } = summaries[shownMonths.indexOf(month)].summary;
    // newest first, so this is the last day still waiting for its data
    const waiting = shifts.find((row) => row.status === "not_imported");

    const taskRow = (task: TaskRecordView, withPhoto: boolean): PanelRow => {
        const title = localText(task.title, task.titleAr, locale);
        const day = formatDay(task.dueDate, locale);
        return {
            key: `task-${task.instanceId}`,
            title: <bdi>{title}</bdi>,
            detail: (
                <>
                    <span>{day}</span>
                    {branchNote(task.branchId)}
                    {task.selfReported ? <span>{t.profile.selfReported}</span> : null}
                    {withPhoto && task.photoMediaId !== null ? <PhotoLink mediaId={task.photoMediaId} item={`${title}, ${day}`} className={ROW_LINK} /> : null}
                </>
            ),
            result: <OutcomeBadge outcome={taskOutcome(task, today)} t={t} />,
        };
    };
    const shiftRow = (row: AttendanceRow): PanelRow => ({
        key: `shift-${row.shiftId}`,
        title: formatDay(row.shiftDate, locale),
        detail: (
            <>
                {row.clockIn !== null || row.clockOut !== null ? (
                    <span className="tabular-nums">
                        {t.attendance.in} {row.clockIn ?? "—"} · {t.attendance.out} {row.clockOut ?? "—"}
                    </span>
                ) : null}
                <span className="tabular-nums">
                    {t.attendance.scheduledLower} <bdi dir="ltr" className="whitespace-nowrap">{row.scheduled}</bdi>
                </span>
                {branchNote(row.branchId)}
                {fixLink(row)}
            </>
        ),
        // a plain slip is amber here; anything else keeps Attendance's own badge
        result: (row.status === "late" || row.status === "left_early") && row.detail !== null
            ? <Badge variant="warning" className="h-auto min-h-5 whitespace-normal">{row.detail.charAt(0).toUpperCase() + row.detail.slice(1)}</Badge>
            : <StatusBadge status={row.status} detail={row.detail} />,
    });

    const issues = [
        ...shifts.filter(isAttendanceProblem).map((row) => ({ date: row.shiftDate, row: shiftRow(row) })),
        ...tasks.filter((task) => isTaskProblem(taskOutcome(task, today))).map((task) => ({ date: task.dueDate, row: taskRow(task, true) })),
    ].toSorted((a, b) => b.date.localeCompare(a.date));
    const reached = tasks.filter((task) => task.dueDate <= today);
    const recent = (reached.length > 0 ? reached : tasks).slice(0, RECENT_TASKS);

    return (
        <div className="flex flex-col gap-4">
            {bar(t.profile.monthlyRecord)}

            <div className="grid items-stretch gap-4 lg:grid-cols-2">
                <Panel id="profile-attendance" title={t.profile.attendance} aside={shifts.length > 0 ? <PanelLink href={href(month, "attendance")}>{t.profile.allShifts(shifts.length)}</PanelLink> : null}>
                    <Figures
                        items={[
                            { label: t.profile.shiftsWorked, value: attendance.worked },
                            { label: t.profile.timesLate, value: attendance.late, hint: attendance.late > 0 ? formatMinutes(attendance.lateMinutes, locale) : undefined },
                            { label: t.profile.leftEarly, value: attendance.leftEarly, hint: attendance.leftEarly > 0 ? formatMinutes(attendance.earlyMinutes, locale) : undefined },
                            { label: t.profile.noShows, value: attendance.noShows },
                        ]}
                    />
                    {attendance.missingPunch + attendance.notImported > 0 ? (
                        <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
                            {attendance.missingPunch > 0 ? <>{t.profile.missingPunch(attendance.missingPunch)} </> : null}
                            {waiting !== undefined ? (
                                <>
                                    {t.profile.waitingForData(attendance.notImported)}{" "}
                                    <Link href={attendanceHref(waiting)} className={TEXT_LINK}>{t.profile.openAttendance}</Link>
                                    {". "}
                                </>
                            ) : null}
                            {t.profile.notNoShows}
                        </p>
                    ) : null}
                </Panel>
                <Panel id="profile-tasks" title={t.profile.tasks} aside={tasks.length > 0 ? <PanelLink href={href(month, "tasks")}>{t.profile.allTasks(tasks.length)}</PanelLink> : null}>
                    <Figures
                        items={[
                            {
                                label: t.profile.onTime,
                                value: (
                                    <bdi dir="ltr">
                                        {work.onTime}
                                        {work.due > 0 ? <span className="text-base font-medium text-muted-foreground">/{work.due}</span> : null}
                                    </bdi>
                                ),
                            },
                            { label: t.profile.overdue, value: work.overdue, hint: work.overdue > 0 ? t.profile.overdueHint : undefined },
                            { label: t.profile.declined, value: work.declined },
                        ]}
                    />
                </Panel>
            </div>

            <div className="grid items-start gap-4 lg:grid-cols-2">
                <Panel
                    id="profile-issues"
                    title={t.profile.issues}
                    aside={issues.length > 0 ? <span className="text-sm text-muted-foreground">{t.profile.issueCount(issues.length)}</span> : null}
                >
                    {issues.length === 0 ? <NoRows>{t.profile.noIssues}</NoRows> : <PanelRows rows={issues.map(({ row }) => row)} />}
                </Panel>
                <Panel id="profile-recent" title={t.profile.recentTasks}>
                    {recent.length === 0 ? <NoRows>{t.profile.noTasks}</NoRows> : <PanelRows rows={recent.map((task) => taskRow(task, false))} />}
                </Panel>
            </div>

            <Panel id="profile-months" title={t.profile.pastMonths}>
                <PastMonths months={history} month={month} href={(to) => href(to, "overview")} />
            </Panel>
        </div>
    );
}
