import { NextRequest, NextResponse } from 'next/server'
import { BranchService } from '@/services/branch-service'
import { BranchUpdateSchema } from '@/types/branch'
import { recordAudit } from '@/lib/audit'
import { MANAGER_ROLE, OWNER_ROLE, requireBranchAccess, requireRole } from '@/lib/rbac'
import { BranchNotFoundError } from '@/exceptions/branch-not-found-error'
import { DuplicateBranchNameError } from '@/exceptions/duplicate-branch-name-error'
import { requireAuthenticated, forbiddenResponse, parseJsonBody, parseNumericId } from '@/lib/route-utils'
import { logger } from '@/lib/logger'
import { appErrorResponse, internalErrorResponse, invalidIdResponse } from '@/lib/error-response'

export async function GET(
    req: NextRequest,
    ctx: RouteContext<'/api/branches/[branchId]'>
) {
    const { branchId: branchIdParam } = await ctx.params;

    const branchId = parseNumericId(branchIdParam);

    if (branchId === null) {
        return invalidIdResponse('branchId');
    }

    const user = requireAuthenticated(req);

    if (user instanceof NextResponse) {
        return user;
    }

    try {
        requireRole(user, [OWNER_ROLE, MANAGER_ROLE]);
        requireBranchAccess(user, branchId);

        const branch = await BranchService.getBranchById(branchId);

        if (!branch) {
            return appErrorResponse(new BranchNotFoundError(), 404);
        }

        return NextResponse.json(branch, { status: 200 });
    } catch (error) {
        const forbidden = forbiddenResponse(error);
        if (forbidden) {
            return forbidden;
        }
        logger.error({ err: error }, 'Failed to fetch branch');
        return internalErrorResponse('Failed to fetch branch');
    }
}

export async function PATCH(
    req: NextRequest,
    ctx: RouteContext<'/api/branches/[branchId]'>
) {
    const { branchId: branchIdParam } = await ctx.params;

    const branchId = parseNumericId(branchIdParam);

    if (branchId === null) {
        return invalidIdResponse('branchId');
    }

    const user = requireAuthenticated(req);

    if (user instanceof NextResponse) {
        return user;
    }

    const parsed = await parseJsonBody(req, BranchUpdateSchema);

    if (parsed.error) {
        return parsed.error;
    }

    try {
        requireRole(user, [OWNER_ROLE]);

        const before = await BranchService.getBranchById(branchId);
        const branch = await BranchService.updateBranch(branchId, parsed.data);
        await recordAudit(req, user.userId, { action: 'branch.update', entityId: branchId, before, after: branch })
        return NextResponse.json(branch, { status: 200 });
    } catch (error) {
        const forbidden = forbiddenResponse(error);
        if (forbidden) {
            return forbidden;
        }
        if (error instanceof BranchNotFoundError) {
            return appErrorResponse(error, 404)
        }
        if (error instanceof DuplicateBranchNameError) {
            return appErrorResponse(error, 409)
        }
        logger.error({ err: error }, 'Failed to update branch')
        return internalErrorResponse('Failed to update branch')
    }
}
