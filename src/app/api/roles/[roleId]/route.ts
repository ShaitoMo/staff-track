import { NextRequest, NextResponse } from 'next/server'
import { RoleService } from '@/services/role-service'
import { UpdateRoleSchema } from '@/types/role'
import { recordAudit } from '@/lib/audit'
import { OWNER_ROLE, requireRole } from '@/lib/rbac'
import { RoleNotFoundError } from '@/exceptions/role-not-found-error'
import { forbiddenResponse, parseJsonBody, parseNumericId, requireAuthenticated } from '@/lib/route-utils'
import { logger } from '@/lib/logger'
import { appErrorResponse, internalErrorResponse, invalidIdResponse } from '@/lib/error-response'

/** PATCH /api/roles/:roleId — the Arabic name only; the role's own name is fixed once created. */
export async function PATCH(
    req: NextRequest,
    ctx: RouteContext<'/api/roles/[roleId]'>
) {
    const roleId = parseNumericId((await ctx.params).roleId)

    if (roleId === null) {
        return invalidIdResponse('roleId')
    }

    const user = requireAuthenticated(req)

    if (user instanceof NextResponse) {
        return user
    }

    const parsed = await parseJsonBody(req, UpdateRoleSchema)

    if (parsed.error) {
        return parsed.error
    }

    try {
        requireRole(user, [OWNER_ROLE])
        const before = await RoleService.getRoleById(roleId)
        const role = await RoleService.updateRole(roleId, parsed.data)
        await recordAudit(req, user.userId, { action: 'role.update', entityId: roleId, before, after: role })
        return NextResponse.json(role, { status: 200 })
    } catch (error) {
        const forbidden = forbiddenResponse(error)
        if (forbidden) {
            return forbidden
        }
        if (error instanceof RoleNotFoundError) {
            return appErrorResponse(error, 404)
        }
        logger.error({ err: error }, 'Failed to update role')
        return internalErrorResponse('Failed to update role')
    }
}
