import { NextRequest, NextResponse } from 'next/server'
import { requireAuthenticated, forbiddenResponse, parseNumericId } from '@/lib/route-utils'
import { TaskInstanceService } from '@/services/task-instance-service'
import { ScheduleVsActualFiltersSchema } from '@/types/schedule-vs-actual'
import { MANAGER_ROLE, OWNER_ROLE, requireCallerCanReachUser, requireRole } from '@/lib/rbac'
import { UserNotFoundError } from '@/exceptions/user-not-found-error'
import { logger } from '@/lib/logger'
import { appErrorResponse, internalErrorResponse, invalidIdResponse, validationErrorResponse } from '@/lib/error-response'

/**
 * GET /api/users/:userId/task-record?from=&to=
 *
 * What someone did and missed among the tasks due in the period, for their profile. Unlike
 * /users/:userId/tasks (what they can do now), it leaves out role tasks others did or nobody did,
 * and keeps the missed days of a routine stopped since. Owner and managers only; a manager sees
 * the tasks at their own branches. Both dates are required, as on schedule-vs-actual.
 */
export async function GET(
    req: NextRequest,
    ctx: RouteContext<'/api/users/[userId]/task-record'>
) {
    const { userId: userIdParam } = await ctx.params;

    const userId = parseNumericId(userIdParam);

    if (userId === null) {
        return invalidIdResponse('userId');
    }

    const user = requireAuthenticated(req);

    if (user instanceof NextResponse) {
        return user;
    }

    const searchParams = req.nextUrl.searchParams

    const validationResult = ScheduleVsActualFiltersSchema.safeParse({
        from: searchParams.get('from') ?? undefined,
        to: searchParams.get('to') ?? undefined,
    })

    if (!validationResult.success) {
        return validationErrorResponse(validationResult.error)
    }

    try {
        requireRole(user, [OWNER_ROLE, MANAGER_ROLE])
        await requireCallerCanReachUser(user, userId)

        const { from, to } = validationResult.data
        const record = await TaskInstanceService.getTaskRecord(userId, from, to)
        // sharing one branch with someone doesn't entitle a manager to their tasks at the others
        const visible = user.role === MANAGER_ROLE && user.userId !== userId
            ? record.filter((task) => user.branchIds.includes(task.branchId))
            : record

        return NextResponse.json(visible, { status: 200 });
    } catch (error) {
        const forbidden = forbiddenResponse(error);
        if (forbidden) {
            return forbidden;
        }
        if (error instanceof UserNotFoundError) {
            return appErrorResponse(error, 404)
        }
        logger.error({ err: error }, 'Failed to fetch task record');
        return internalErrorResponse('Failed to fetch task record');
    }
}
