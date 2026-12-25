import { NextRequest, NextResponse } from 'next/server'
import { recordAudit } from '@/lib/audit'
import { ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME, verifyAccessToken } from '@/lib/auth'
import { AuthService } from '@/services/auth-service'

/** POST /api/auth/logout — clears both cookies; nothing server-side to revoke since tokens are stateless. */
export async function POST(req: NextRequest) {
    const userId = await signedInUserId(req)

    if (userId !== null) {
        await recordAudit(req, userId, { action: 'session.signOut' })
    }

    const res = new NextResponse(null, { status: 204 })
    res.cookies.delete(ACCESS_COOKIE_NAME)
    res.cookies.delete(REFRESH_COOKIE_NAME)
    return res
}

/**
 * This path is public, so proxy.ts stamps no identity on it. Null when the session had already ended
 * (lapsed, or closed by a password change or deactivation), and when that can't be checked: signing out must still work.
 */
async function signedInUserId(req: NextRequest): Promise<number | null> {
    const access = req.cookies.get(ACCESS_COOKIE_NAME)?.value
    const refresh = req.cookies.get(REFRESH_COOKIE_NAME)?.value
    const current = access ? await verifyAccessToken(access) : null

    if (current || !refresh) {
        return current?.userId ?? null
    }

    const renewed = await AuthService.refresh(refresh).catch(() => null)
    return renewed ? (await verifyAccessToken(renewed))?.userId ?? null : null
}
