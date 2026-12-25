import { NextRequest } from 'next/server'

// auth.ts pulls in `jose` (ESM-only); the services and logger would reach for Prisma and pino.
jest.mock('@/lib/auth', () => ({
    ACCESS_COOKIE_NAME: 'stafftrack_access',
    REFRESH_COOKIE_NAME: 'stafftrack_refresh',
    accessCookieOptions: { path: '/' },
    refreshCookieOptions: { path: '/' },
}))
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }))
jest.mock('@/lib/audit', () => ({ recordAudit: jest.fn(), recordFailedSignIn: jest.fn() }))
jest.mock('@/services/auth-service', () => ({ AuthService: { login: jest.fn() } }))
jest.mock('@/services/user-service', () => ({ UserService: { getUserById: jest.fn() } }))

import { recordAudit, recordFailedSignIn } from '@/lib/audit'
import { UserService } from '@/services/user-service'
import { AuthService } from '@/services/auth-service'
import { InvalidCredentialsError } from '@/exceptions/invalid-credentials-error'
import { POST } from './route'

const mockedLogin = AuthService.login as jest.Mock

const signIn = (phone: string) => POST(new NextRequest('http://localhost/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ phone, password: 'whatever1' }),
}))

beforeEach(() => jest.resetAllMocks())

describe('POST /api/auth/login: audit', () => {
    it('records a sign-in as that User', async () => {
        mockedLogin.mockResolvedValue({ accessToken: 'a', refreshToken: 'r', userId: 5 });
        (UserService.getUserById as jest.Mock).mockResolvedValue({ userId: 5, name: 'Ali' })

        expect((await signIn('70000001')).status).toBe(200)

        expect(recordAudit).toHaveBeenCalledWith(expect.anything(), 5, { action: 'session.signIn' })
    })

    it('records nothing when the sign-in fails partway', async () => {
        mockedLogin.mockResolvedValue({ accessToken: 'a', refreshToken: 'r', userId: 5 });
        (UserService.getUserById as jest.Mock).mockRejectedValue(new Error('db down'))

        expect((await signIn('70000004')).status).toBe(500)
        expect(recordAudit).not.toHaveBeenCalled()
    })

    it('records the number a failed sign-in tried', async () => {
        mockedLogin.mockRejectedValue(new InvalidCredentialsError())

        expect((await signIn('70000002')).status).toBe(401)

        expect(recordFailedSignIn).toHaveBeenCalledWith(expect.anything(), '70000002')
        expect(recordAudit).not.toHaveBeenCalled()
    })

    it('stops recording once the number is locked out, so hammering it cannot flood the log', async () => {
        mockedLogin.mockRejectedValue(new InvalidCredentialsError())

        for (let attempt = 0; attempt < 8; attempt += 1) await signIn('70000003')

        expect(recordFailedSignIn).toHaveBeenCalledTimes(5)
    })
})
