import { ShiftRepository, ShiftFilters, OverlapQuery, RegisterOverlapQuery, NewShiftRow, ShiftClient } from '@/repository/shift-repository'
import { ShiftPeriodRepository } from '@/repository/shift-period-repository'
import { UserRepository } from '@/repository/user-repository'
import { BranchRepository } from '@/repository/branch-repository'
import { RegisterRepository } from '@/repository/register-repository'
import { UserBranchRepository } from '@/repository/user-branch-repository'
import {
    BranchScheduleQueryInput,
    BranchScheduleView,
    CopyWeekInput,
    CopyWeekResult,
    CreateShiftInput,
    SaveScheduleDraftInput,
    ShiftChange,
    ShiftFiltersInput,
    ShiftView,
    UpdateShiftInput,
} from '@/types/shift'
import { DateOnlySchema, toDateOnlyString } from '@/types/date-only'
import { TimeOnlySchema } from '@/types/time-only'
import { ShiftNotFoundError } from '@/exceptions/shift-not-found-error'
import { RegisterNotFoundError } from '@/exceptions/register-not-found-error'
import { RegisterNotAtBranchError } from '@/exceptions/register-not-at-branch-error'
import { UserNotAtBranchError } from '@/exceptions/user-not-at-branch-error'
import { ShiftOverlapError } from '@/exceptions/shift-overlap-error'
import { RegisterOverlapError } from '@/exceptions/register-overlap-error'
import { BranchNotFoundError } from '@/exceptions/branch-not-found-error'
import { RoleNotHeldError } from '@/exceptions/role-not-held-error'
import { EmptySourceWeekError } from '@/exceptions/empty-source-week-error'
import { addDays } from '@/lib/recurrence'

const DAYS_PER_WEEK = 7

/** One booked span in a copy batch: 'YYYY-MM-DD' and 'HH:MM' strings, which compare correctly as text. */
interface BookedSpan {
    userId: number
    registerId: number | null
    shiftDate: string
    startTime: string
    endTime: string
}

export class ShiftService {
    static async getShiftById(shiftId: number): Promise<ShiftView | null> {
        return ShiftRepository.getShiftById(shiftId)
    }

    static async getShifts(filters: ShiftFiltersInput): Promise<ShiftView[]> {
        const repositoryFilters: ShiftFilters = {
            branchId: filters.branch_id,
            userId: filters.user_id,
            registerId: filters.register_id,
            from: filters.from,
            to: filters.to,
        }

        return ShiftRepository.getShifts(repositoryFilters)
    }

    /** The week from `week_start` at one branch, names resolved, for anyone who works there. */
    static async getBranchSchedule(branchId: number, query: BranchScheduleQueryInput): Promise<BranchScheduleView> {
        const [branch, periods, shifts] = await Promise.all([
            BranchRepository.getBranchById(branchId),
            ShiftPeriodRepository.getPeriodsByBranch(branchId),
            ShiftRepository.getBranchScheduleShifts(branchId, query.week_start, addDays(query.week_start, DAYS_PER_WEEK - 1)),
        ])

        if (!branch) {
            throw new BranchNotFoundError()
        }

        return {
            branch_id: branch.branchId,
            branch_name: branch.name,
            branch_name_ar: branch.nameAr,
            periods: periods.map((period) => ({ period_id: period.periodId, name: period.name, name_ar: period.nameAr })),
            shifts,
        }
    }

    /**
     * Schedules a shift. Checks run before the insert since the DB either can't make them at all
     * (the overlap) or makes them in a shape no client can act on (a raw FK violation). Branch is
     * settled first — everything after it is relative to it.
     */
    static async createShift(data: CreateShiftInput): Promise<ShiftView> {
        await BranchRepository.assertExists(data.branch_id)
        await ShiftService.assertUserWorksAtBranch(data.user_id, data.branch_id)
        await ShiftService.assertHoldsRole(data.user_id, data.role_id)
        await ShiftService.assertRegisterAtBranch(data.register_id, data.branch_id)

        const span = await ShiftService.resolveSpan(data)

        await ShiftService.assertNoDoubleBooking({
            userId: data.user_id,
            shiftDate: data.shift_date,
            startTime: span.startTime,
            endTime: span.endTime,
        })
        await ShiftService.assertRegisterFree(data.register_id, {
            shiftDate: data.shift_date,
            startTime: span.startTime,
            endTime: span.endTime,
        })

        return ShiftRepository.createShift(data, span)
    }

    /**
     * Edits a shift, re-running the create-path checks against the row as it will stand, not the
     * request. Each check is skipped when nothing it depends on changed, except the register: it's
     * re-checked when the branch moves, since a register the request didn't mention would
     * otherwise be silently dropped — refused instead (422), client sends `register_id` explicitly.
     */
    static async updateShift(shiftId: number, data: UpdateShiftInput): Promise<ShiftView> {
        const before = await ShiftRepository.getShiftById(shiftId)

        if (!before) {
            throw new ShiftNotFoundError()
        }

        const userId = data.user_id ?? before.user_id
        const branchId = data.branch_id ?? before.branch_id
        const registerId = data.register_id !== undefined ? data.register_id : before.register_id

        if (data.branch_id !== undefined) {
            await BranchRepository.assertExists(branchId)
        }

        // Either side of this pair can be the one that moved, and a worker who is fine at their
        // own branch may not be at another.
        if (data.user_id !== undefined || data.branch_id !== undefined) {
            await ShiftService.assertUserWorksAtBranch(userId, branchId)
        }

        if (data.user_id !== undefined || data.role_id !== undefined) {
            await ShiftService.assertHoldsRole(userId, data.role_id ?? before.role_id)
        }

        if (data.branch_id !== undefined || data.register_id !== undefined) {
            await ShiftService.assertRegisterAtBranch(registerId, branchId)
        }

        // `end_time` cannot arrive without `start_time` (UpdateShiftSchema pairs them), so with
        // the worker these three are the whole question of whether the booking moved.
        if (data.user_id !== undefined || data.shift_date !== undefined || data.start_time !== undefined) {
            await ShiftService.assertNoDoubleBooking({
                userId,
                ...ShiftService.mergeSpan(before, data),
                excludeShiftId: shiftId,
            })
        }

        // The register, or when it's held, decides whether it's free; who holds it doesn't.
        if (data.register_id !== undefined || data.shift_date !== undefined || data.start_time !== undefined) {
            await ShiftService.assertRegisterFree(registerId, {
                ...ShiftService.mergeSpan(before, data),
                excludeShiftId: shiftId,
            })
        }

        return ShiftRepository.updateShift(shiftId, data)
    }

    static async deleteShift(shiftId: number): Promise<void> {
        return ShiftRepository.deleteShift(shiftId)
    }

    /**
     * Saves the schedule grid's draft: every change or none. What can't change while saving (who
     * works at the branch and holds which role, which registers and periods stand there) is checked
     * first. Then one transaction, under the week's lock, replays the changes in the order made,
     * each checked against the week as the earlier ones left it, since each was allowed against that
     * week in the draft. Any refusal escapes the transaction and rolls it all back.
     *
     * Removing or moving a shift someone deleted meanwhile counts as done, so it can't block the
     * rest. A shift at another branch is refused as not found: the caller's access is to this one.
     *
     * Answers with each shift touched, as it stood before the save and after it, for the audit log.
     */
    static async saveScheduleDraft(data: SaveScheduleDraftInput & { created_by: number }): Promise<ShiftChange[]> {
        const branchId = data.branch_id
        await BranchRepository.assertExists(branchId)

        const spans = new Map<number, { startTime: Date; endTime: Date }>()
        for (const change of data.changes) {
            if (change.kind === 'add') {
                await ShiftService.assertUserWorksAtBranch(change.user_id, branchId)
                await ShiftService.assertHoldsRole(change.user_id, change.role_id)
                const period = await ShiftPeriodRepository.assertAtBranch(change.period_id, branchId)
                spans.set(change.ref, { startTime: period.defaultStart, endTime: period.defaultEnd })
            }
            if (change.kind !== 'remove') {
                await ShiftService.assertRegisterAtBranch(change.register_id, branchId)
            }
        }

        return ShiftRepository.withScheduleLock(branchId, data.week_start, async (tx) => {
            const created = new Map<number, number>()
            const real = (shiftId: number) => created.get(shiftId) ?? shiftId
            const touched = new Map<number, ShiftChange>()
            // a shift changed twice keeps where it started and where it ended up
            const note = (shiftId: number, before: ShiftView | null, after: ShiftView | null) =>
                touched.set(shiftId, { before: touched.has(shiftId) ? touched.get(shiftId)!.before : before, after })

            for (const change of data.changes) {
                if (change.kind === 'add') {
                    const span = spans.get(change.ref)!
                    const slot = { shiftDate: change.shift_date, ...span }
                    await ShiftService.assertNoDoubleBooking({ userId: change.user_id, ...slot }, tx)
                    await ShiftService.assertRegisterFree(change.register_id, slot, tx)
                    const shift = await ShiftRepository.createShift(
                        { ...change, branch_id: branchId, created_by: data.created_by },
                        span,
                        tx,
                    )
                    created.set(change.ref, shift.shift_id)
                    note(shift.shift_id, null, shift)
                    continue
                }

                const shiftId = real(change.shift_id)
                const before = await ShiftRepository.getShiftById(shiftId, tx)
                if (!before) continue
                if (before.branch_id !== branchId) throw new ShiftNotFoundError()

                if (change.kind === 'remove') {
                    await ShiftRepository.deleteShift(shiftId, tx)
                    note(shiftId, before, null)
                } else {
                    await ShiftService.assertRegisterFree(
                        change.register_id,
                        { ...ShiftService.mergeSpan(before, {}), excludeShiftId: shiftId },
                        tx,
                    )
                    note(shiftId, before, await ShiftRepository.updateShift(shiftId, { register_id: change.register_id }, tx))
                }
            }

            // one added then removed in the same draft never existed
            return [...touched.values()].filter(({ before, after }) => before !== null || after !== null)
        })
    }

    /**
     * Copies a branch's previous week onto the week starting at `week_start`, each shift seven days
     * forward, as the same role. A shift is skipped, not refused, when its person is no longer active
     * at the branch or no longer holds its role, would clash with something already booked (at any
     * branch), or its register is already held at that time — so a second run copies nothing,
     * even one running at the same moment (see ShiftRepository.copyIntoWeek). A shift from a period
     * takes that period's current hours, as one added by hand would; a custom-hours shift keeps its own,
     * and so does one whose period has since been turned off — copied as custom hours, not onto it.
     * A previous week with no shifts at all is refused (EmptySourceWeekError).
     */
    static async copyWeek(data: CopyWeekInput & { created_by: number }): Promise<CopyWeekResult> {
        const targetFrom = data.week_start

        const [, source, staff, periods, registers] = await Promise.all([
            BranchRepository.assertExists(data.branch_id),
            ShiftRepository.getShifts({
                branchId: data.branch_id,
                from: addDays(targetFrom, -DAYS_PER_WEEK),
                to: addDays(targetFrom, -1),
            }),
            UserRepository.getAllUsers([data.branch_id]),
            ShiftPeriodRepository.getPeriodsByBranch(data.branch_id),
            RegisterRepository.getRegistersByBranch(data.branch_id),
        ])

        if (source.length === 0) {
            throw new EmptySourceWeekError()
        }

        const rolesOf = new Map(staff.filter((user) => user.isActive).map((user) => [user.userId, user.roleIds]))
        // Registers can't be deleted or moved today, but if one ever leaves the branch the shift
        // is still worth copying — just without a register, rather than failing the whole copy on the FK.
        const branchRegisters = new Set(registers.map((register) => register.registerId))
        const candidates = source
            .filter((shift) => rolesOf.get(shift.user_id)?.includes(shift.role_id))
            .map((shift) => (shift.register_id === null || branchRegisters.has(shift.register_id)
                ? shift
                : { ...shift, register_id: null }))
        const userIds = [...new Set(candidates.map((shift) => shift.user_id))]
        const registerIds = [...new Set(candidates.flatMap((shift) => (shift.register_id === null ? [] : [shift.register_id])))]

        if (userIds.length === 0) {
            return { created: 0, skipped: source.length }
        }

        const hours = new Map(periods.map((period) => [period.periodId, { start: period.defaultStart, end: period.defaultEnd }]))
        const created = await ShiftRepository.copyIntoWeek(
            { branchId: data.branch_id, from: targetFrom, to: addDays(targetFrom, DAYS_PER_WEEK - 1), userIds, registerIds },
            (booked) => ShiftService.planCopy(candidates, booked, hours, data.created_by),
        )

        return { created, skipped: source.length - created }
    }

    /** The rows a copy inserts: each candidate a week later, in its period's current hours, minus anything that would clash. */
    private static planCopy(
        candidates: ShiftView[],
        alreadyBooked: ShiftView[],
        hours: Map<number, { start: string; end: string }>,
        createdBy: number,
    ): NewShiftRow[] {
        const booked: BookedSpan[] = alreadyBooked.map((shift) => ({
            userId: shift.user_id,
            registerId: shift.register_id,
            shiftDate: shift.shift_date,
            startTime: shift.start_time,
            endTime: shift.end_time,
        }))
        const rows: NewShiftRow[] = []

        for (const shift of candidates) {
            const shiftDate = addDays(DateOnlySchema.parse(shift.shift_date), DAYS_PER_WEEK)
            const periodHours = shift.period_id === null ? undefined : hours.get(shift.period_id)
            const span: BookedSpan = {
                userId: shift.user_id,
                registerId: shift.register_id,
                shiftDate: toDateOnlyString(shiftDate),
                startTime: periodHours?.start ?? shift.start_time,
                endTime: periodHours?.end ?? shift.end_time,
            }

            if (booked.some((other) => ShiftService.spansClash(other, span))) {
                continue
            }

            booked.push(span)
            rows.push({
                userId: shift.user_id,
                roleId: shift.role_id,
                branchId: shift.branch_id,
                registerId: shift.register_id,
                // `hours` only holds periods that are on, so a turned-off period's shift lands as custom hours
                periodId: periodHours === undefined ? null : shift.period_id,
                shiftDate,
                startTime: TimeOnlySchema.parse(span.startTime),
                endTime: TimeOnlySchema.parse(span.endTime),
                createdBy,
            })
        }

        return rows
    }

    /**
     * Same person or same register, same day, overlapping half-open spans — the rules
     * assertNoDoubleBooking and assertRegisterFree apply in SQL. Two shifts with no register don't share one.
     */
    private static spansClash(a: BookedSpan, b: BookedSpan): boolean {
        const samePerson = a.userId === b.userId
        const sameRegister = a.registerId !== null && a.registerId === b.registerId

        return (samePerson || sameRegister)
            && a.shiftDate === b.shiftDate
            && a.startTime < b.endTime
            && a.endTime > b.startTime
    }

    /**
     * The span to test for clashes: whichever of date/times the request moved, over stored values
     * for the rest. Parses ShiftView's string fields back through the same schemas that anchored
     * them, so the epoch-day/UTC-midnight conventions stay in one place — re-deriving them here is
     * how a comparison ends up a day out.
     */
    private static mergeSpan(
        before: ShiftView,
        data: UpdateShiftInput,
    ): { shiftDate: Date; startTime: Date; endTime: Date } {
        return {
            shiftDate: data.shift_date ?? DateOnlySchema.parse(before.shift_date),
            startTime: data.start_time ?? TimeOnlySchema.parse(before.start_time),
            endTime: data.end_time ?? TimeOnlySchema.parse(before.end_time),
        }
    }

    /**
     * The span to store: the period's defaults when `period_id` is given, copied onto the row (not
     * read live) so editing a period later can't retroactively change what a past shift meant.
     * Otherwise the caller's own times. CreateShiftSchema guarantees exactly one source is present.
     */
    private static async resolveSpan(data: CreateShiftInput): Promise<{ startTime: Date; endTime: Date }> {
        if (data.period_id === undefined) {
            return { startTime: data.start_time as Date, endTime: data.end_time as Date }
        }

        const period = await ShiftPeriodRepository.assertAtBranch(data.period_id, data.branch_id)

        return { startTime: period.defaultStart, endTime: period.defaultEnd }
    }

    /**
     * Scheduling someone where they don't work (mirrors TaskService.createTask's assignee rule) —
     * `user_branches` is the one place that says where work can be given. Doubles as the existence
     * check on `user_id`: a missing user and a missing link are the same answer here.
     */
    private static async assertUserWorksAtBranch(userId: number, branchId: number): Promise<void> {
        const links = await UserBranchRepository.getUserBranches({ userId, branchId })

        if (links.length === 0) {
            throw new UserNotAtBranchError('user_id')
        }
    }

    /** A shift is worked as one of the person's roles. A role that doesn't exist isn't held either. */
    private static async assertHoldsRole(userId: number, roleId: number): Promise<void> {
        const user = await UserRepository.getUserById(userId)

        if (!user?.roleIds.includes(roleId)) {
            throw new RoleNotHeldError()
        }
    }

    /** A register is optional — NULL on any shift that is not a cashier's — but if named it has to
     * stand at the shift's own branch. */
    private static async assertRegisterAtBranch(
        registerId: number | null | undefined,
        branchId: number,
    ): Promise<void> {
        if (registerId === null || registerId === undefined) {
            return
        }

        const register = await RegisterRepository.getRegisterById(registerId)

        if (!register) {
            throw new RegisterNotFoundError()
        }

        if (register.branchId !== branchId) {
            throw new RegisterNotAtBranchError()
        }
    }

    /**
     * Refuses a second shift over the same hours for the same person — branch isn't part of the
     * question, since a worker can't be at two branches at once. Read-then-write in two statements,
     * so two racing requests can both insert; closing that needs a Postgres exclusion constraint on
     * (user_id, shift_date, timespan), which the schema doesn't have yet.
     */
    private static async assertNoDoubleBooking(query: OverlapQuery, client?: ShiftClient): Promise<void> {
        const overlapping = await ShiftRepository.getOverlappingShifts(query, client)

        if (overlapping.length > 0) {
            throw new ShiftOverlapError()
        }
    }

    /**
     * Refuses a second person on a register over the same hours — a register is one checkout
     * station. A shift with no register has nothing to hold. Same read-then-write race as
     * assertNoDoubleBooking.
     */
    private static async assertRegisterFree(
        registerId: number | null | undefined,
        span: Omit<RegisterOverlapQuery, 'registerId'>,
        client?: ShiftClient,
    ): Promise<void> {
        if (registerId === null || registerId === undefined) {
            return
        }

        const overlapping = await ShiftRepository.getOverlappingShifts({ registerId, ...span }, client)

        if (overlapping.length > 0) {
            throw new RegisterOverlapError()
        }
    }
}
