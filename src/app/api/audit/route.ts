import { NextRequest, NextResponse } from 'next/server'
import { internalErrorResponse, validationErrorResponse } from '@/lib/error-response'
import { logger } from '@/lib/logger'
import { OWNER_ROLE, requireRole } from '@/lib/rbac'
import { forbiddenResponse, requireAuthenticated } from '@/lib/route-utils'
import { AuditService } from '@/services/audit-service'
import { AuditQuerySchema } from '@/types/audit'

/** GET /api/audit?user_id=&action=&branch_id=&from=&to=&page= — the audit log, newest first, 50 a page. Owner only. */
export async function GET(req: NextRequest) {
    const user = requireAuthenticated(req)

    if (user instanceof NextResponse) {
        return user
    }

    const query = Object.fromEntries(req.nextUrl.searchParams)
    const validationResult = AuditQuerySchema.safeParse(query)

    if (!validationResult.success) {
        return validationErrorResponse(validationResult.error, query)
    }

    try {
        requireRole(user, [OWNER_ROLE])
        return NextResponse.json(await AuditService.getPage(validationResult.data), { status: 200 })
    } catch (error) {
        const forbidden = forbiddenResponse(error)
        if (forbidden) {
            return forbidden
        }
        logger.error({ err: error }, 'Failed to read the audit log')
        return internalErrorResponse('Failed to read the audit log')
    }
}
