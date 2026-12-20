import { db } from '@/lib/db'

export interface ScheduledShiftRoleRow {
    shiftDate: Date
    periodId: number
    roleId: number
    userId: number
}

export class CoverageRepository {
    /**
     * Every shift scheduled from a period at this branch across the whole week, in one query, with
     * the role each one is worked as — stored on the shift, so changing someone's roles later
     * doesn't rewrite past weeks. `userId` is carried through so the read side can still count
     * distinct workers rather than distinct shift rows.
     */
    static async getScheduledShiftsByBranch(
        branchId: number,
        from: Date,
        to: Date,
    ): Promise<ScheduledShiftRoleRow[]> {
        const shifts = await db.shift.findMany({
            where: {
                branchId,
                periodId: { not: null },
                shiftDate: { gte: from, lte: to },
            },
            select: {
                shiftDate: true,
                periodId: true,
                userId: true,
                roleId: true,
            },
        })

        return shifts.map((shift) => ({
            shiftDate: shift.shiftDate,
            // narrowed by the periodId: { not: null } filter above
            periodId: shift.periodId as number,
            roleId: shift.roleId,
            userId: shift.userId,
        }))
    }
}
