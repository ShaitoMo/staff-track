import { NextRequest, NextResponse } from 'next/server'
import { recordAudit } from '@/lib/audit'
import { requireAuthenticated, forbiddenResponse, parseJsonBody } from '@/lib/route-utils'
import { ShiftService } from '@/services/shift-service'
import { SaveScheduleDraftSchema } from '@/types/shift'
import { toDateOnlyString } from '@/types/date-only'
import { MANAGER_ROLE, OWNER_ROLE, requireBranchAccess, requireRole } from '@/lib/rbac'
import { UserNotFoundError } from '@/exceptions/user-not-found-error'
import { BranchNotFoundError } from '@/exceptions/branch-not-found-error'
import { RegisterNotFoundError } from '@/exceptions/register-not-found-error'
import { RegisterNotAtBranchError } from '@/exceptions/register-not-at-branch-error'
import { UserNotAtBranchError } from '@/exceptions/user-not-at-branch-error'
import { RoleNotHeldError } from '@/exceptions/role-not-held-error'
import { ShiftOverlapError } from '@/exceptions/shift-overlap-error'
import { RegisterOverlapError } from '@/exceptions/register-overlap-error'
import { ShiftNotFoundError } from '@/exceptions/shift-not-found-error'
import { ShiftPeriodNotFoundError } from '@/exceptions/shift-period-not-found-error'
import { ShiftPeriodNotAtBranchError } from '@/exceptions/shift-period-not-at-branch-error'
import { ShiftPeriodInactiveError } from '@/exceptions/shift-period-inactive-error'
import { logger } from '@/lib/logger'
import { appErrorResponse, internalErrorResponse } from '@/lib/error-response'

/**
 * POST /api/shifts/batch — saves the schedule grid's draft for one branch's week: every change in
 * one transaction, or none of them. Refusals map as on POST/PATCH /api/shifts, the first one
 * refused deciding the answer.
 */
export async function POST(req: NextRequest) {
    const user = requireAuthenticated(req);

    if (user instanceof NextResponse) {
        return user;
    }

    const parsed = await parseJsonBody(req, SaveScheduleDraftSchema);

    if (parsed.error) {
        return parsed.error;
    }

    try {
        requireRole(user, [OWNER_ROLE, MANAGER_ROLE])
        requireBranchAccess(user, parsed.data.branch_id)
        const items = await ShiftService.saveScheduleDraft({ ...parsed.data, created_by: user.userId });
        await recordAudit(req, user.userId, {
            action: 'schedule.saveDraft',
            branchId: parsed.data.branch_id,
            subject: { week_start: toDateOnlyString(parsed.data.week_start) },
            items,
        })
        return new NextResponse(null, { status: 204 })
    } catch (error) {
        const forbidden = forbiddenResponse(error);
        if (forbidden) {
            return forbidden;
        }
        if (error instanceof ShiftNotFoundError) {
            return appErrorResponse(error, 404)
        }
        if (error instanceof ShiftOverlapError || error instanceof RegisterOverlapError) {
            return appErrorResponse(error, 409)
        }
        if (error instanceof RegisterNotAtBranchError) {
            return appErrorResponse(error, 422)
        }
        if (
            error instanceof UserNotFoundError ||
            error instanceof BranchNotFoundError ||
            error instanceof RegisterNotFoundError ||
            error instanceof UserNotAtBranchError ||
            error instanceof RoleNotHeldError ||
            error instanceof ShiftPeriodNotFoundError ||
            error instanceof ShiftPeriodNotAtBranchError ||
            error instanceof ShiftPeriodInactiveError
        ) {
            return appErrorResponse(error, 400)
        }
        logger.error({ err: error }, 'Failed to save schedule draft')
        return internalErrorResponse('Failed to save schedule draft')
    }
}
