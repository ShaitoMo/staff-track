import { NextRequest } from 'next/server'

// auth.ts pulls in `jose` (ESM-only)
jest.mock('@/lib/auth', () => ({
    ACCESS_COOKIE_NAME: 'stafftrack_access',
    REFRESH_COOKIE_NAME: 'stafftrack_refresh',
    verifyAccessToken: jest.fn(),
    verifyRefreshToken: jest.fn(),
}))
jest.mock('@/lib/audit', () => ({ recordAudit: jest.fn() }))

import { recordAudit } from '@/lib/audit'
import { verifyAccessToken, verifyRefreshToken } from '@/lib/auth'
import { POST } from './route'

const signOut = (cookie: string) => POST(new NextRequest('http://localhost/api/auth/logout', { method: 'POST', headers: { cookie } }))

beforeEach(() => jest.resetAllMocks())

describe('POST /api/auth/logout: audit', () => {
    it('records who signed out', async () => {
        (verifyAccessToken as jest.Mock).mockResolvedValue({ userId: 5 })

        expect((await signOut('stafftrack_access=a; stafftrack_refresh=r')).status).toBe(204)
        expect(recordAudit).toHaveBeenCalledWith(expect.anything(), 5, { action: 'session.signOut' })
    })

    it('still knows who it was once the short access token has lapsed', async () => {
        (verifyRefreshToken as jest.Mock).mockResolvedValue({ userId: 5 })

        await signOut('stafftrack_refresh=r')
        expect(recordAudit).toHaveBeenCalledWith(expect.anything(), 5, { action: 'session.signOut' })
    })

    it('signs out without an entry when nobody can be identified', async () => {
        expect((await signOut('')).status).toBe(204)
        expect(recordAudit).not.toHaveBeenCalled()
    })
})
