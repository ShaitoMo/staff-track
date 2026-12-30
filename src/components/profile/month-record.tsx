import Link from "next/link";
import { ShiftList } from "@/components/attendance/shift-list";
import { ShiftTable } from "@/components/attendance/shift-table";
import { TodayMark } from "@/components/layout/today-mark";
import { TaskRecord } from "@/components/profile/task-record";
import { getI18n } from "@/i18n/server";
import { fetchApi } from "@/lib/api-server";
import { AttendanceRow, buildAttendanceRows, formatMinutes } from "@/lib/attendance-rows";
import { formatDay, formatMonth } from "@/lib/coverage-rows";
import { attendanceFigures, isAttendanceProblem, isTaskProblem, monthRange, taskFigures, taskOutcome } from "@/lib/profile-record";
import { LATE_GRACE_MINUTES } from "@/lib/schedule-vs-actual";
import { cn } from "@/lib/utils";
import type { AttendanceFreshnessView } from "@/types/attendance";
import type { Branch } from "@/types/branch";
import type { ScheduleVsActualRow } from "@/types/schedule-vs-actual";
import type { TaskRecordView } from "@/types/task-record";

function Nothing({ children }: { children: React.ReactNode }) {
    return <p className="rounded-lg border border-border bg-card px-4 py-6 text-sm text-muted-foreground">{children}</p>;
}

const TEXT_LINK = "text-primary underline-offset-4 hover:underline";

const attendanceHref = (row: AttendanceRow) => `/attendance?${new URLSearchParams({ branch: String(row.branchId), date: row.shiftDate })}`;

/**
 * One person's month: the figures, then each shift and task behind them, newest first, with shifts
 * that haven't started after the ones that have. The figures
 * always cover the whole month; "problems only" narrows just the lists.
 */
export async function MonthRecord({
    userId,
    name,
    month,
    today,
    branches,
    onlyBranchIds,
    problemsOnly,
}: {
    userId: number;
    name: string;
    month: string;
    today: string;
    branches: Branch[];
    /** The branches a manager is held to; null for an owner. */
    onlyBranchIds: number[] | null;
    problemsOnly: boolean;
}) {
    const { t, locale } = await getI18n();
    const { from, to } = monthRange(month);
    const [allShifts, tasks] = await Promise.all([
        fetchApi<ScheduleVsActualRow[]>(`/api/users/${userId}/schedule-vs-actual?from=${from}&to=${to}`),
        fetchApi<TaskRecordView[]>(`/api/users/${userId}/task-record?from=${from}&to=${to}`),
    ]);

    // the API gives a manager all of their own shifts, those at a branch they have since left included
    const report = onlyBranchIds === null ? allShifts : allShifts.filter((row) => onlyBranchIds.includes(row.branch_id));

    // from the shifts, not the person's branches today: they may have left one since
    const shiftBranchIds = [...new Set(report.map((row) => row.branch_id))];
    const freshness = await Promise.all(
        shiftBranchIds.map((id) => fetchApi<AttendanceFreshnessView>(`/api/branches/${id}/attendance-freshness`)),
    );
    const latestPunches = new Map(
        freshness.map((branch) => [branch.branch_id, branch.latest_punch === null ? null : new Date(branch.latest_punch)]),
    );

    const shifts = buildAttendanceRows(report, [], { latestPunches, words: t.attendance.rows }).toReversed();
    const attendance = attendanceFigures(shifts, report);
    const work = taskFigures(tasks, today);
    const shownShifts = problemsOnly ? shifts.filter(isAttendanceProblem) : shifts;
    const started = shownShifts.filter((row) => row.status !== "upcoming");
    const ahead = shownShifts.filter((row) => row.status === "upcoming").toReversed();
    // newest first, so this is the last day still waiting for its data
    const waiting = shifts.find((row) => row.status === "not_imported");
    const shownTasks = problemsOnly ? tasks.filter((task) => isTaskProblem(taskOutcome(task, today))) : tasks;

    const showBranch = new Set([...shiftBranchIds, ...tasks.map((task) => task.branchId)]).size > 1;
    const branchNames = new Map(branches.map((branch) => [branch.branchId, branch.name]));
    const monthName = formatMonth(month, locale);

    const lead = (row: AttendanceRow) => (
        <>
            {formatDay(row.shiftDate, locale)}
            {row.shiftDate === today ? <TodayMark /> : null}
            {showBranch ? <span className="text-xs font-normal text-muted-foreground"><bdi>{branchNames.get(row.branchId)}</bdi></span> : null}
        </>
    );

    const fixLink = (row: AttendanceRow) =>
        row.fix === null ? null : (
            <Link
                href={attendanceHref(row)}
                aria-label={`${t.profile.fixPunch}: ${formatDay(row.shiftDate, locale)}`}
                className={cn(TEXT_LINK, "inline-flex w-fit items-center py-1 text-xs [@media(pointer:coarse)]:min-h-11")}
            >
                {t.profile.fixPunch}
            </Link>
        );

    const figures: { label: string; value: number; hint?: string }[] = [
        { label: t.profile.shiftsWorked, value: attendance.worked },
        { label: t.profile.timesLate, value: attendance.late, hint: attendance.late > 0 ? t.profile.inTotal(formatMinutes(attendance.lateMinutes, locale)) : undefined },
        { label: t.profile.leftEarly, value: attendance.leftEarly, hint: attendance.leftEarly > 0 ? t.profile.inTotal(formatMinutes(attendance.earlyMinutes, locale)) : undefined },
        { label: t.profile.noShows, value: attendance.noShows },
        { label: t.profile.tasksOnTime, value: work.onTime, hint: work.due > 0 ? t.profile.outOf(work.due, work.declined) : undefined },
        { label: t.profile.tasksOverdue, value: work.overdue, hint: work.overdue > 0 ? t.profile.overdueHint : undefined },
    ];

    return (
        <div className="flex flex-col gap-6">
            <section aria-label={t.profile.figures} className="flex flex-col gap-2">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-3 lg:grid-cols-6">
                    {figures.map(({ label, value, hint }) => (
                        <div key={label} className="flex flex-col gap-0.5">
                            <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
                            <dd className="text-lg font-semibold tabular-nums">{value}</dd>
                            {hint !== undefined ? <dd className="text-xs text-muted-foreground">{hint}</dd> : null}
                        </div>
                    ))}
                </dl>
                {attendance.missingPunch + attendance.notImported > 0 ? (
                    <p className="max-w-prose text-sm text-muted-foreground">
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
            </section>

            <section aria-labelledby="profile-attendance" className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                    <h3 id="profile-attendance" className="text-base font-medium">{t.profile.attendance}</h3>
                    <p className="max-w-prose text-sm text-muted-foreground">{t.profile.graceNote(LATE_GRACE_MINUTES)}</p>
                </div>
                {shownShifts.length === 0 ? (
                    <Nothing>{shifts.length === 0 ? t.profile.noShifts : t.profile.noShiftProblems}</Nothing>
                ) : null}
                {started.length > 0 ? (
                    <>
                        <ShiftList rows={started} today={today} lead={lead} extra={fixLink} />
                        <ShiftTable rows={started} today={today} caption={t.profile.shiftsCaption(name, monthName)} lead={lead} extra={fixLink} />
                    </>
                ) : null}
                {ahead.length > 0 ? (
                    <>
                        <h4 className="mt-1 text-sm font-medium">{t.profile.stillAhead}</h4>
                        <ShiftList rows={ahead} today={today} lead={lead} />
                        <ShiftTable rows={ahead} today={today} caption={t.profile.aheadCaption(name, monthName)} lead={lead} />
                    </>
                ) : null}
            </section>

            <section aria-labelledby="profile-tasks" className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                    <h3 id="profile-tasks" className="text-base font-medium">{t.profile.tasks}</h3>
                    <p className="max-w-prose text-sm text-muted-foreground">{t.profile.roleTasksNote}</p>
                </div>
                {shownTasks.length === 0 ? (
                    <Nothing>{tasks.length === 0 ? t.profile.noTasks : t.profile.noTaskProblems}</Nothing>
                ) : (
                    <TaskRecord tasks={shownTasks} today={today} caption={t.profile.tasksCaption(name, monthName)} showBranch={showBranch} />
                )}
            </section>
        </div>
    );
}
