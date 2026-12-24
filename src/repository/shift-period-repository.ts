import { Prisma, ShiftPeriod as ShiftPeriodRow } from '@prisma/client'
import { db } from '@/lib/db'
import { CreatePeriodInput, ShiftPeriodView, UpdatePeriodInput } from '@/types/shift-period'
import { toTimeOnlyString } from '@/types/time-only'
import { BranchNotFoundError } from '@/exceptions/branch-not-found-error'
import { ShiftPeriodNotFoundError } from '@/exceptions/shift-period-not-found-error'
import { ShiftPeriodNotAtBranchError } from '@/exceptions/shift-period-not-at-branch-error'
import { ShiftPeriodInactiveError } from '@/exceptions/shift-period-inactive-error'
import { PeriodInUseError } from '@/exceptions/period-in-use-error'
import { DuplicatePeriodNameError } from '@/exceptions/duplicate-period-name-error'

/** A period whose own `defaultStart`/`defaultEnd` are still Dates — for callers (ShiftService) that
 *  need to copy them onto a shift row rather than the formatted 'HH:MM' strings ShiftPeriodView carries. */
export interface ShiftPeriodRecord {
    periodId: number
    branchId: number | null
    defaultStart: Date
    defaultEnd: Date
    active: boolean
}

export class ShiftPeriodRepository {
    /**
     * Periods available to a branch: its own, plus every chain-wide one. Only periods that are on,
     * unless `includeInactive` — that is the one switch that hides a turned-off period from the
     * schedule, coverage, the dashboard and copy-week alike.
     */
    static async getPeriodsByBranch(branchId: number, includeInactive = false): Promise<ShiftPeriodView[]> {
        const periods = await db.shiftPeriod.findMany({
            where: ShiftPeriodRepository.buildBranchWhere(branchId, includeInactive),
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        })

        return periods.map(ShiftPeriodRepository.toView)
    }

    /** One period as the API shows it — for the edit page. */
    static async getPeriodView(periodId: number): Promise<ShiftPeriodView | null> {
        const period = await db.shiftPeriod.findUnique({ where: { periodId } })

        return period ? ShiftPeriodRepository.toView(period) : null
    }

    static async getPeriodById(periodId: number): Promise<ShiftPeriodRecord | null> {
        return db.shiftPeriod.findUnique({
            where: { periodId },
            select: { periodId: true, branchId: true, defaultStart: true, defaultEnd: true, active: true },
        })
    }

    /**
     * A period that exists but is scoped to another branch cannot supply hours for a shift or
     * requirement at this one — a NULL branchId on the period is the chain-wide default and
     * matches every branch. A turned-off period can't be newly used anywhere.
     */
    static async assertAtBranch(periodId: number, branchId: number): Promise<ShiftPeriodRecord> {
        const period = await ShiftPeriodRepository.getPeriodById(periodId)

        if (!period) {
            throw new ShiftPeriodNotFoundError()
        }

        if (period.branchId !== null && period.branchId !== branchId) {
            throw new ShiftPeriodNotAtBranchError()
        }

        if (!period.active) {
            throw new ShiftPeriodInactiveError()
        }

        return period
    }

    static async createPeriod(data: CreatePeriodInput): Promise<ShiftPeriodView> {
        try {
            const period = await db.shiftPeriod.create({
                data: {
                    branchId: data.branchId ?? null,
                    name: data.name,
                    nameAr: data.nameAr,
                    defaultStart: data.defaultStart,
                    defaultEnd: data.defaultEnd,
                    sortOrder: data.sortOrder ?? 0,
                },
            })

            return ShiftPeriodRepository.toView(period)
        } catch (error: unknown) {
            if (error instanceof Prisma.PrismaClientKnownRequestError) {
                if (error.code === 'P2003') {
                    throw new BranchNotFoundError()
                }
                // the partial unique indexes: one name per branch, and one per chain-wide set, in each language
                if (error.code === 'P2002') {
                    throw ShiftPeriodRepository.duplicateName(error)
                }
            }
            throw error
        }
    }

    static async updatePeriod(periodId: number, data: UpdatePeriodInput): Promise<ShiftPeriodView> {
        try {
            const period = await db.shiftPeriod.update({
                where: { periodId },
                data: {
                    name: data.name,
                    nameAr: data.nameAr,
                    defaultStart: data.defaultStart,
                    defaultEnd: data.defaultEnd,
                    sortOrder: data.sortOrder,
                    active: data.active,
                },
            })

            return ShiftPeriodRepository.toView(period)
        } catch (error: unknown) {
            if (error instanceof Prisma.PrismaClientKnownRequestError) {
                if (error.code === 'P2025') {
                    throw new ShiftPeriodNotFoundError()
                }
                if (error.code === 'P2002') {
                    throw ShiftPeriodRepository.duplicateName(error)
                }
            }
            throw error
        }
    }

    /** Never cascades: a period a shift or coverage requirement still references is refused (409). */
    static async deletePeriod(periodId: number): Promise<void> {
        try {
            await db.shiftPeriod.delete({ where: { periodId } })
        } catch (error: unknown) {
            if (error instanceof Prisma.PrismaClientKnownRequestError) {
                if (error.code === 'P2025') {
                    throw new ShiftPeriodNotFoundError()
                }
                if (error.code === 'P2003') {
                    throw new PeriodInUseError()
                }
            }
            throw error
        }
    }

    private static buildBranchWhere(branchId: number, includeInactive: boolean): Prisma.ShiftPeriodWhereInput {
        return {
            OR: [{ branchId }, { branchId: null }],
            ...(includeInactive ? {} : { active: true }),
        }
    }

    /** `meta` lists the violated index's columns, in a shape that differs by driver. */
    private static duplicateName(error: Prisma.PrismaClientKnownRequestError): DuplicatePeriodNameError {
        return new DuplicatePeriodNameError(JSON.stringify(error.meta ?? {}).includes('name_ar') ? 'nameAr' : 'name')
    }

    private static toView(period: ShiftPeriodRow): ShiftPeriodView {
        return {
            periodId: period.periodId,
            branchId: period.branchId,
            name: period.name,
            nameAr: period.nameAr,
            defaultStart: toTimeOnlyString(period.defaultStart),
            defaultEnd: toTimeOnlyString(period.defaultEnd),
            sortOrder: period.sortOrder,
            active: period.active,
        }
    }
}
