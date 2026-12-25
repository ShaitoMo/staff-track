import { Prisma, CoverageRequirement as CoverageRequirementRow, Role as RoleRow, ShiftPeriod as ShiftPeriodRow } from '@prisma/client'
import { db } from '@/lib/db'
import { CoverageRequirementView, CreateCoverageRequirementInput, UpdateCoverageRequirementInput } from '@/types/coverage-requirement'
import { toTimeOnlyString } from '@/types/time-only'
import { CoverageRequirementNotFoundError } from '@/exceptions/coverage-requirement-not-found-error'
import { DuplicateCoverageRequirementError } from '@/exceptions/duplicate-coverage-requirement-error'

type RequirementWithRelations = CoverageRequirementRow & { role: RoleRow; period: ShiftPeriodRow }

export type CoverageRequirementRecord = Pick<CoverageRequirementRow, 'branchId' | 'roleId' | 'periodId' | 'requiredCount'>

export class CoverageRequirementRepository {
    /**
     * For a branch's roles × periods grid: role and period expanded, ordered for a stable render.
     * A turned-off period's requirements are left out, so they stop counting as shortages; they
     * come back if the period is turned on again.
     */
    static async getRequirementsByBranch(branchId: number): Promise<CoverageRequirementView[]> {
        const requirements = await db.coverageRequirement.findMany({
            where: { branchId, period: { active: true } },
            include: { role: true, period: true },
            orderBy: [{ periodId: 'asc' }, { roleId: 'asc' }],
        })

        return requirements.map(CoverageRequirementRepository.toView)
    }

    static async createRequirement(data: CreateCoverageRequirementInput): Promise<CoverageRequirementView> {
        try {
            const requirement = await db.coverageRequirement.create({
                data: {
                    branchId: data.branchId,
                    roleId: data.roleId,
                    periodId: data.periodId,
                    requiredCount: data.requiredCount,
                },
                include: { role: true, period: true },
            })

            return CoverageRequirementRepository.toView(requirement)
        } catch (error: unknown) {
            // The service has already checked branch/role/period existence and the branch match, so
            // the only thing left that can still fail here is the (branchId, roleId, periodId)
            // uniqueness — a duplicate is refused, never silently upserted.
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                throw new DuplicateCoverageRequirementError()
            }
            throw error
        }
    }

    /** The row's own columns: a route guard needs its branch before an edit, the audit log the rest. */
    static async getRequirementById(requirementId: number): Promise<CoverageRequirementRecord | null> {
        return db.coverageRequirement.findUnique({
            where: { requirementId },
            select: { branchId: true, roleId: true, periodId: true, requiredCount: true },
        })
    }

    static async updateRequirement(
        requirementId: number,
        data: UpdateCoverageRequirementInput,
    ): Promise<CoverageRequirementView> {
        try {
            const requirement = await db.coverageRequirement.update({
                where: { requirementId },
                data: { requiredCount: data.requiredCount },
                include: { role: true, period: true },
            })

            return CoverageRequirementRepository.toView(requirement)
        } catch (error: unknown) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
                throw new CoverageRequirementNotFoundError()
            }
            throw error
        }
    }

    static async deleteRequirement(requirementId: number): Promise<void> {
        try {
            await db.coverageRequirement.delete({ where: { requirementId } })
        } catch (error: unknown) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
                throw new CoverageRequirementNotFoundError()
            }
            throw error
        }
    }

    private static toView(requirement: RequirementWithRelations): CoverageRequirementView {
        return {
            requirementId: requirement.requirementId,
            branchId: requirement.branchId,
            requiredCount: requirement.requiredCount,
            role: {
                roleId: requirement.role.roleId,
                name: requirement.role.name,
            },
            period: {
                periodId: requirement.period.periodId,
                branchId: requirement.period.branchId,
                name: requirement.period.name,
                nameAr: requirement.period.nameAr,
                defaultStart: toTimeOnlyString(requirement.period.defaultStart),
                defaultEnd: toTimeOnlyString(requirement.period.defaultEnd),
                sortOrder: requirement.period.sortOrder,
                active: requirement.period.active,
            },
        }
    }
}
