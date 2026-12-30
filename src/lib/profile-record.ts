import type { AttendanceRow, AttendanceStatus } from '@/lib/attendance-rows';
import { machineDayOf } from '@/lib/machine-time';
import { toDateOnlyString } from '@/types/date-only';
import type { ScheduleVsActualRow } from '@/types/schedule-vs-actual';
import type { TaskRecordView } from '@/types/task-record';

const MS_PER_DAY = 86_400_000;

// ---------- Tasks ----------

export type TaskOutcomeKind = 'on_time' | 'done_late' | 'missed' | 'still_overdue' | 'declined' | 'not_done_yet';

export interface TaskOutcome {
    kind: TaskOutcomeKind;
    /** Whole days between the due day and the day it was done, in Beirut; 0 when on time or not done. */
    daysLate: number;
}

/** How a task turned out. Tasks have a due day but no due time, so one due today isn't overdue until tomorrow. */
export function taskOutcome(task: TaskRecordView, today: string): TaskOutcome {
    if (task.status === 'pending') {
        if (task.dueDate >= today) return { kind: 'not_done_yet', daysLate: 0 };
        return { kind: task.recurring ? 'missed' : 'still_overdue', daysLate: 0 };
    }

    const daysLate = task.completedAt === null ? 0 : daysBetween(task.dueDate, new Date(task.completedAt));

    if (task.status === 'rejected') return { kind: 'declined', daysLate };
    return { kind: daysLate > 0 ? 'done_late' : 'on_time', daysLate };
}

function daysBetween(dueDate: string, completedAt: Date): number {
    const due = Date.parse(`${dueDate}T00:00:00.000Z`);
    return Math.max(0, Math.round((machineDayOf(completedAt).getTime() - due) / MS_PER_DAY));
}

const isOverdue = ({ kind, daysLate }: TaskOutcome) => kind === 'missed' || kind === 'still_overdue' || daysLate > 0;

export const isTaskProblem = (outcome: TaskOutcome) => isOverdue(outcome) || outcome.kind === 'declined';

export interface TaskFigures {
    onTime: number;
    due: number;
    /** Out of `due`: neither on time nor, unless it was also sent late, overdue. */
    declined: number;
    overdue: number;
}

/** Self-reported work is left out of on time, declined and due: someone reporting their own work would raise their own figure. */
export function taskFigures(tasks: TaskRecordView[], today: string): TaskFigures {
    const outcomes = tasks.map((task) => ({ selfReported: task.selfReported, outcome: taskOutcome(task, today) }));
    const due = outcomes.filter(({ selfReported, outcome }) => !selfReported && outcome.kind !== 'not_done_yet');

    return {
        onTime: due.filter(({ outcome }) => outcome.kind === 'on_time').length,
        due: due.length,
        declined: due.filter(({ outcome }) => outcome.kind === 'declined').length,
        overdue: outcomes.filter(({ outcome }) => isOverdue(outcome)).length,
    };
}

// ---------- Attendance ----------

export interface AttendanceFigures {
    worked: number;
    late: number;
    lateMinutes: number;
    leftEarly: number;
    earlyMinutes: number;
    noShows: number;
    /** Neither of these two is ever counted as a no-show: a punch is missing, or the clock data isn't in yet. */
    missingPunch: number;
    notImported: number;
}

const MISSING_PUNCH: AttendanceStatus[] = ['missing_clock_in', 'missing_clock_out'];

/** `rows` are `report` built for display: they know which shifts can't be judged yet, the report has the minutes. */
export function attendanceFigures(rows: AttendanceRow[], report: ScheduleVsActualRow[]): AttendanceFigures {
    const late = report.filter((row) => row.is_late);
    const leftEarly = report.filter((row) => row.left_early);

    return {
        worked: rows.filter((row) => row.clockIn !== null || row.clockOut !== null).length,
        late: late.length,
        lateMinutes: late.reduce((total, row) => total + (row.late_minutes ?? 0), 0),
        leftEarly: leftEarly.length,
        earlyMinutes: leftEarly.reduce((total, row) => total + (row.early_leave_minutes ?? 0), 0),
        noShows: rows.filter((row) => row.status === 'no_show').length,
        missingPunch: rows.filter((row) => MISSING_PUNCH.includes(row.status)).length,
        notImported: rows.filter((row) => row.status === 'not_imported').length,
    };
}

const PROBLEMS: AttendanceStatus[] = ['no_show', ...MISSING_PUNCH];

export const isAttendanceProblem = (row: AttendanceRow) => row.isLate || row.leftEarly || PROBLEMS.includes(row.status);

// ---------- One month ----------

export interface MonthSummary {
    /** Everything scheduled or due, judged or not. */
    shifts: number;
    tasks: number;
    /** Whether any shift could be judged: without one, zero late shifts isn't a clean month. */
    judged: boolean;
    attendance: AttendanceFigures;
    work: TaskFigures;
}

const UNJUDGED: AttendanceStatus[] = ['not_imported', 'not_in_yet', 'upcoming', ...MISSING_PUNCH];

export function monthSummary(rows: AttendanceRow[], report: ScheduleVsActualRow[], tasks: TaskRecordView[], today: string): MonthSummary {
    return {
        shifts: rows.length,
        tasks: tasks.length,
        // a slip counts even while the shift's other punch is missing
        judged: rows.some((row) => row.isLate || row.leftEarly || !UNJUDGED.includes(row.status)),
        attendance: attendanceFigures(rows, report),
        work: taskFigures(tasks, today),
    };
}

// ---------- Months ----------

const MONTHS_SHOWN = 6;

/** The six months the past-months table covers, oldest first: up to this month, or the earlier six that hold `month`. */
export function monthWindow(month: string, thisMonth: string): string[] {
    const number = (value: string) => Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7));
    const back = number(thisMonth) - number(month);
    const end = back < 0 ? month : addMonths(thisMonth, -Math.floor(back / MONTHS_SHOWN) * MONTHS_SHOWN);

    return Array.from({ length: MONTHS_SHOWN }, (_, index) => addMonths(end, index - MONTHS_SHOWN + 1));
}

/** The 'YYYY-MM' a `?month=` param asks for; anything else means the month `today` is in. */
export function parseMonthParam(value: string | undefined, today: string): string {
    return value !== undefined && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : today.slice(0, 7);
}

/** The month `by` months after `month`. */
export function addMonths(month: string, by: number): string {
    const [year, number] = month.split('-').map(Number);
    return toDateOnlyString(new Date(Date.UTC(year, number - 1 + by, 1))).slice(0, 7);
}

/** The month's first and last day. */
export function monthRange(month: string): { from: string; to: string } {
    const [year, number] = month.split('-').map(Number);
    return { from: `${month}-01`, to: toDateOnlyString(new Date(Date.UTC(year, number, 0))) };
}
