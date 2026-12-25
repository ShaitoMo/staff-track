import { NextRequest, NextResponse } from 'next/server'
import { recordAudit } from '@/lib/audit'
import { requireAuthenticated, forbiddenResponse, parseJsonBody } from '@/lib/route-utils'
import { ShiftService } from '@/services/shift-service'
import { CopyWeekSchema } from '@/types/shift'
import { toDateOnlyString } from '@/types/date-only'
import { MANAGER_ROLE, OWNER_ROLE, requireBranchAccess, requireRole } from '@/lib/rbac'
import { BranchNotFoundError } from '@/exceptions/branch-not-found-error'
import { EmptySourceWeekError } from '@/exceptions/empty-source-week-error'
import { logger } from '@/lib/logger'
import { appErrorResponse, internalErrorResponse } from '@/lib/error-response'

/**
 * POST /api/shifts/copy-week — copies the branch's previous week onto the week starting at
 * `week_start`. Shifts that would clash or whose person has left the branch are skipped and
 * counted, not refused, so a copy answers `{ created, skipped }`. A previous week with no shifts
 * at all is refused with 409 EMPTY_SOURCE_WEEK.
 */
export async function POST(req: NextRequest) {
    const user = requireAuthenticated(req);

    if (user instanceof NextResponse) {
        return user;
    }

    const parsed = await parseJsonBody(req, CopyWeekSchema);

    if (parsed.error) {
        return parsed.error;
    }

    try {
        requireRole(user, [OWNER_ROLE, MANAGER_ROLE])
        requireBranchAccess(user, parsed.data.branch_id)
        const result = await ShiftService.copyWeek({ ...parsed.data, created_by: user.userId });
        if (result.created > 0) {
            await recordAudit(req, user.userId, {
                action: 'schedule.copyWeek',
                branchId: parsed.data.branch_id,
                subject: { weekStart: toDateOnlyString(parsed.data.week_start) },
                counts: { created: result.created, skipped: result.skipped },
            })
        }
        return NextResponse.json(result, { status: 201 })
    } catch (error) {
        const forbidden = forbiddenResponse(error);
        if (forbidden) {
            return forbidden;
        }
        if (error instanceof BranchNotFoundError) {
            return appErrorResponse(error, 400)
        }
        if (error instanceof EmptySourceWeekError) {
            return appErrorResponse(error, 409)
        }
        logger.error({ err: error }, 'Failed to copy week')
        return internalErrorResponse('Failed to copy week')
    }
}
