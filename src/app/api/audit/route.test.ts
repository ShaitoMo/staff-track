import { NextRequest } from 'next/server'

// auth.ts pulls in `jose` (ESM-only); the service and logger would reach for Prisma and pino.
jest.mock('@/lib/auth', () => ({ getCurrentUser: jest.fn() }))
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }))
jest.mock('@/services/audit-service', () => ({ AuditService: { getPage: jest.fn() } }))

import { getCurrentUser } from '@/lib/auth'
import { AuditService } from '@/services/audit-service'
import { GET } from './route'

const page = { items: [], total: 0, page: 1, limit: 50 }
const signInAs = (role: string) => (getCurrentUser as jest.Mock).mockReturnValue({ userId: 1, role, branchIds: [1] })
const read = (query = '') => GET(new NextRequest(`http://localhost/api/audit${query}`))

beforeEach(() => {
    jest.resetAllMocks()
    signInAs('owner');
    (AuditService.getPage as jest.Mock).mockResolvedValue(page)
})

describe('GET /api/audit', () => {
    it.each(['manager', 'cashier'])('refuses a %s', async (role) => {
        signInAs(role)

        expect((await read()).status).toBe(403)
        expect(AuditService.getPage).not.toHaveBeenCalled()
    })

    it('refuses someone who is not signed in', async () => {
        (getCurrentUser as jest.Mock).mockReturnValue(null)

        expect((await read()).status).toBe(401)
    })

    it('gives the owner the first page when nothing is asked for', async () => {
        const res = await read()

        expect(res.status).toBe(200)
        expect(await res.json()).toEqual(page)
        expect(AuditService.getPage).toHaveBeenCalledWith({ page: 1 })
    })

    it('passes every filter on', async () => {
        await read('?user_id=7&action=shift.delete&branch_id=2&from=2026-12-01&to=2026-12-05&page=3')

        expect(AuditService.getPage).toHaveBeenCalledWith({
            user_id: 7,
            action: 'shift.delete',
            branch_id: 2,
            from: new Date('2026-12-01T00:00:00.000Z'),
            to: new Date('2026-12-05T00:00:00.000Z'),
            page: 3,
        })
    })

    it.each(['action=shift.explode', 'from=2026-02-31', 'to=yesterday', 'user_id=abc', 'page=0'])('refuses %s', async (query) => {
        expect((await read(`?${query}`)).status).toBe(400)
        expect(AuditService.getPage).not.toHaveBeenCalled()
    })

    it('answers 500 when the log cannot be read', async () => {
        (AuditService.getPage as jest.Mock).mockRejectedValue(new Error('db down'))

        expect((await read()).status).toBe(500)
    })
})
