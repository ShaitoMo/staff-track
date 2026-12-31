import { attendanceFigures, isAttendanceProblem, isTaskProblem, monthRange, monthSummary, monthWindow, parseMonthParam, addMonths, taskFigures, taskOutcome } from '@/lib/profile-record'
import { buildAttendanceRows } from '@/lib/attendance-rows'
import type { ScheduleVsActualRow } from '@/types/schedule-vs-actual'
import type { TaskRecordView } from '@/types/task-record'

const TODAY = '2026-12-29'

const task = (overrides: Partial<TaskRecordView> = {}): TaskRecordView => ({
    instanceId: 1, taskId: 1, title: 'Restock', titleAr: null, branchId: 1, branchName: 'Hamra', branchNameAr: null,
    dueDate: '2026-12-10', status: 'verified', completedAt: '2026-12-10T10:00:00.000Z', recurring: true,
    selfReported: false, photoMediaId: null, ...overrides,
})
const pending = (overrides: Partial<TaskRecordView> = {}) => task({ status: 'pending', completedAt: null, ...overrides })

describe('taskOutcome', () => {
    it('reads work finished on its day as on time, and later work by the days it slipped', () => {
        expect(taskOutcome(task(), TODAY)).toEqual({ kind: 'on_time', daysLate: 0 })
        expect(taskOutcome(task({ dueDate: '2026-11-30', completedAt: '2026-12-02T10:00:00.000Z' }), TODAY)).toEqual({ kind: 'done_late', daysLate: 2 })
    })

    it('counts the day in Beirut, where half past midnight is already the next day', () => {
        // 22:30 UTC on the 10th is 00:30 on the 11th
        expect(taskOutcome(task({ completedAt: '2026-12-10T22:30:00.000Z' }), TODAY)).toEqual({ kind: 'done_late', daysLate: 1 })
    })

    it('calls unfinished work missed when it repeats, and still overdue when it can still be done', () => {
        expect(taskOutcome(pending(), TODAY).kind).toBe('missed')
        expect(taskOutcome(pending({ recurring: false }), TODAY).kind).toBe('still_overdue')
    })

    it("isn't overdue until the day after it's due", () => {
        expect(taskOutcome(pending({ dueDate: TODAY }), TODAY).kind).toBe('not_done_yet')
        expect(taskOutcome(pending({ dueDate: '2026-12-28' }), TODAY).kind).toBe('missed')
    })

    it('keeps a declined photo apart, with how late it was', () => {
        expect(taskOutcome(task({ status: 'rejected' }), TODAY)).toEqual({ kind: 'declined', daysLate: 0 })
        expect(taskOutcome(task({ status: 'rejected', completedAt: '2026-12-11T10:00:00.000Z' }), TODAY)).toEqual({ kind: 'declined', daysLate: 1 })
    })
})

describe('taskFigures', () => {
    it('counts on time out of what was due, and everything overdue', () => {
        const rows = [
            task(), // on time
            task({ completedAt: '2026-12-12T10:00:00.000Z' }), // late
            pending(), // missed
            pending({ recurring: false }), // still overdue
            task({ status: 'rejected' }), // declined on its day: due, neither on time nor overdue
            pending({ dueDate: '2026-12-30' }), // not due yet
        ]

        expect(taskFigures(rows, TODAY)).toEqual({ onTime: 1, due: 5, declined: 1, overdue: 3 })
    })

    it("leaves work people reported themselves out of the on-time figure", () => {
        expect(taskFigures([task(), task({ selfReported: true }), task({ selfReported: true, status: 'rejected' })], TODAY)).toEqual({ onTime: 1, due: 1, declined: 0, overdue: 0 })
    })

    it('counts work declined after being sent late as overdue', () => {
        expect(taskFigures([task({ status: 'rejected', completedAt: '2026-12-11T10:00:00.000Z' })], TODAY).overdue).toBe(1)
    })
})

const shift = (overrides: Partial<ScheduleVsActualRow> = {}): ScheduleVsActualRow => ({
    shift_id: 1, user_id: 5, branch_id: 1, shift_date: '2026-12-10', scheduled_start: '07:00', scheduled_end: '15:00',
    actual_clock_in: new Date('2026-12-10T05:00:00Z'), actual_clock_out: new Date('2026-12-10T13:00:00Z'), flag: 'on_time',
    incomplete_attendance_id: null, late_minutes: 0, early_leave_minutes: 0, is_late: false, left_early: false, ...overrides,
})
const noPunch = { actual_clock_in: null, actual_clock_out: null, late_minutes: null, early_leave_minutes: null, flag: 'no_show' as const }

describe('attendanceFigures', () => {
    const report = [
        shift(),
        shift({ shift_id: 2, flag: 'late', is_late: true, late_minutes: 20 }),
        // late, and left early too
        shift({ shift_id: 3, flag: 'late', is_late: true, late_minutes: 10, left_early: true, early_leave_minutes: 30 }),
        // plainly late, but nobody clocked out: late still counts, the shift isn't settled
        shift({ shift_id: 4, flag: 'missing_clock_out', is_late: true, late_minutes: 15, actual_clock_out: null, early_leave_minutes: null, incomplete_attendance_id: 9 }),
        shift({ shift_id: 5, ...noPunch }),
        // after the branch's latest punch: no data either way
        shift({ shift_id: 6, shift_date: '2026-12-20', ...noPunch }),
        // hasn't happened
        shift({ shift_id: 7, shift_date: '2026-12-30', ...noPunch }),
    ]
    const rows = buildAttendanceRows(report, [], {
        now: new Date('2026-12-29T10:00:00Z'),
        latestPunches: new Map([[1, new Date('2026-12-15T00:00:00Z')]]),
    })

    it('adds up arriving late and leaving early separately, and never calls missing data a no-show', () => {
        expect(attendanceFigures(rows, report)).toEqual({
            worked: 4, late: 3, lateMinutes: 45, leftEarly: 1, earlyMinutes: 30, noShows: 1, missingPunch: 1, notImported: 1,
        })
    })

    it('keeps slips, no-shows and missing punches among the issues', () => {
        expect(rows.filter(isAttendanceProblem).map((row) => row.shiftId)).toEqual([2, 3, 4, 5])
    })
})

describe('monthSummary', () => {
    it("tells a month with nothing to judge from a clean one", () => {
        const summarize = (report: ScheduleVsActualRow[], latest: Date | null) =>
            monthSummary(buildAttendanceRows(report, [], { now: new Date('2026-12-29T10:00:00Z'), latestPunches: new Map([[1, latest]]) }), report, [], TODAY)

        expect(summarize([shift()], new Date('2026-12-28T00:00:00Z'))).toMatchObject({ shifts: 1, tasks: 0, judged: true })
        expect(summarize([shift(noPunch)], null)).toMatchObject({ shifts: 1, judged: false })
        expect(summarize([shift({ shift_date: '2026-12-30', ...noPunch })], null)).toMatchObject({ shifts: 1, judged: false })
        expect(summarize([], null)).toMatchObject({ shifts: 0, judged: false })
    })
})

describe('monthWindow', () => {
    const recent = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']

    it('covers the six months up to this one, whichever of them is open', () => {
        expect(monthWindow('2026-12', '2026-12')).toEqual(recent)
        expect(monthWindow('2026-07', '2026-12')).toEqual(recent)
    })

    it('moves back six at a time for older months, and forward just enough for a coming one', () => {
        expect(monthWindow('2026-06', '2026-12')).toEqual(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'])
        expect(monthWindow('2025-12', '2026-12').at(-1)).toBe('2025-12')
        expect(monthWindow('2027-01', '2026-12').at(-1)).toBe('2027-01')
    })
})

it('keeps missed, overdue, late and declined tasks among the issues', () => {
    const kinds = [task(), task({ completedAt: '2026-12-12T10:00:00.000Z' }), pending(), pending({ recurring: false }), task({ status: 'rejected' }), pending({ dueDate: TODAY })]

    expect(kinds.map((row) => isTaskProblem(taskOutcome(row, TODAY)))).toEqual([false, true, true, true, true, false])
})

describe('months', () => {
    it('opens on the current month unless a real one is asked for', () => {
        expect(parseMonthParam('2026-11', TODAY)).toBe('2026-11')
        for (const value of [undefined, '2026-13', '2026-1', 'x']) expect(parseMonthParam(value, TODAY)).toBe('2026-12')
    })

    it('covers the whole month and steps over a year', () => {
        expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
        expect(addMonths('2026-12', 1)).toBe('2027-01')
        expect(addMonths('2026-01', -1)).toBe('2025-12')
    })
})
