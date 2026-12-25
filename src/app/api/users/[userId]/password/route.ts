import { NextRequest, NextResponse } from 'next/server'
import { UserService } from '@/services/user-service'
import { UserBranchService } from '@/services/user-branch-service'
import { AuthService } from '@/services/auth-service'
import { UpdatePasswordSchema } from '@/types/user'
import { AccessTokenPayload } from '@/types/auth'
import { recordAudit } from '@/lib/audit'
import { MANAGER_ROLE, OWNER_ROLE, requireAnyBranchAccess, requireRole } from '@/lib/rbac'
import { ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME, accessCookieOptions, refreshCookieOptions } from '@/lib/auth'
import { clearLoginAttempts, isLoginLocked, recordFailedLogin } from '@/lib/login-rate-limit'
import { UserNotFoundError } from '@/exceptions/user-not-found-error'
import { IncorrectPasswordError } from '@/exceptions/incorrect-password-error'
import { requireAuthenticated, forbiddenResponse, parseNumericId } from '@/lib/route-utils'
import { logger } from '@/lib/logger'
import { appErrorResponse, errorResponse, internalErrorResponse, invalidIdResponse, invalidJsonResponse, unauthenticatedResponse, validationErrorResponse } from '@/lib/error-response'

/**
 * PUT /api/users/:userId/password — Change password when it's your own (current password required,
 * this device gets fresh cookies), Reset password when it's someone else's (owner, or a manager
 * sharing one of their branches). Either way every other session is signed out (ADR 0001).
 */
export async function PUT(
    req: NextRequest,
    ctx: RouteContext<'/api/users/[userId]/password'>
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

    let body
    try {
        body = await req.json();
    } catch {
        return invalidJsonResponse()
    }

    const validationResult = UpdatePasswordSchema.safeParse(body);

    if (!validationResult.success) {
        return validationErrorResponse(validationResult.error, body)
    }

    const { password, currentPassword } = validationResult.data

    try {
        if (user.userId === userId) {
            return await changeOwnPassword(req, userId, currentPassword, password)
        }

        await requireCanReset(user, userId)
        await UserService.resetPassword(userId, password);
        await liftLockout(userId)
        await recordAudit(req, user.userId, { action: 'user.resetPassword', entityId: userId, subject: { userId } })
        return new NextResponse(null, { status: 204 });
    } catch (error) {
        const forbidden = forbiddenResponse(error);
        if (forbidden) {
            return forbidden;
        }
        if (error instanceof UserNotFoundError) {
            return appErrorResponse(error, 404)
        }
        logger.error({ err: error }, 'Failed to update password')
        return internalErrorResponse('Failed to update password')
    }
}

/** Someone else's password: owner, or a manager sharing one of the target's branches (the owner has none, so stays out of reach). */
async function requireCanReset(caller: AccessTokenPayload, targetUserId: number): Promise<void> {
    requireRole(caller, [OWNER_ROLE, MANAGER_ROLE])
    const targetBranches = await UserBranchService.getBranchesByUser(targetUserId)
    requireAnyBranchAccess(caller, targetBranches.map((branch) => branch.branchId))
}

/** A reset is how a locked-out User gets back in, so it ends their lockout too; otherwise the new password is refused for 15 minutes. */
async function liftLockout(userId: number): Promise<void> {
    const target = await UserService.getUserById(userId)
    if (target) {
        clearLoginAttempts(target.phone)
    }
}

/**
 * Wrong guesses share the login lockout (keyed by phone), so a borrowed signed-in phone can't brute-force it here instead.
 * The attempt is counted before the (slow) password check and cleared on success: counting only after a failure let
 * requests sent all at once pass the lock check together.
 */
async function changeOwnPassword(req: NextRequest, userId: number, currentPassword: string | undefined, password: string): Promise<NextResponse> {
    if (currentPassword === undefined) {
        return errorResponse(400, 'VALIDATION_FAILED', 'Current password is required', { fields: [{ path: 'currentPassword', code: 'REQUIRED' }] })
    }

    const self = await UserService.getUserById(userId)

    if (!self) {
        throw new UserNotFoundError()
    }

    // deactivated, but the access token hasn't run out yet: refuse before anything changes
    if (!self.isActive) {
        return unauthenticatedResponse()
    }

    if (isLoginLocked(self.phone)) {
        return errorResponse(429, 'TOO_MANY_ATTEMPTS', 'Too many failed attempts. Try again later.')
    }

    // check and count with no await between them, so parallel requests can't all slip past the check
    recordFailedLogin(self.phone)

    try {
        await UserService.changeOwnPassword(userId, currentPassword, password)
    } catch (error) {
        if (error instanceof IncorrectPasswordError) {
            return appErrorResponse(error, 400)
        }
        throw error
    }

    clearLoginAttempts(self.phone)
    await recordAudit(req, userId, { action: 'user.changePassword', entityId: userId, subject: { userId } })
    const session = await AuthService.startSession(userId)

    // deactivated between the check and now: the password changed, but they can't sign in any more
    if (session === null) {
        return unauthenticatedResponse()
    }

    const res = new NextResponse(null, { status: 204 })
    res.cookies.set(ACCESS_COOKIE_NAME, session.accessToken, accessCookieOptions)
    res.cookies.set(REFRESH_COOKIE_NAME, session.refreshToken, refreshCookieOptions)
    return res
}
