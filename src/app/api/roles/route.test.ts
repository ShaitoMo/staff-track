import { NextRequest } from 'next/server'

// auth.ts pulls in `jose` (ESM-only); the service and logger would reach for Prisma and pino.
jest.mock('@/lib/auth', () => ({ getCurrentUser: jest.fn() }))
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }))
jest.mock('@/lib/audit', () => ({ recordAudit: jest.fn() }))
jest.mock('@/services/role-service', () => ({ RoleService: { createRole: jest.fn() } }))

import { getCurrentUser } from '@/lib/auth'
import { RoleService } from '@/services/role-service'
import { POST } from './route'

const createRole = RoleService.createRole as jest.Mock

const post = (body: unknown) => POST(new NextRequest('http://localhost/api/roles', { method: 'POST', body: JSON.stringify(body) }))

beforeEach(() => {
    jest.resetAllMocks()
    ;(getCurrentUser as jest.Mock).mockReturnValue({ userId: 1, role: 'owner', branchIds: [] })
})

describe('POST /api/roles', () => {
    it('creates a role named in both languages', async () => {
        createRole.mockResolvedValue({ roleId: 9, name: 'butcher', nameAr: 'لحام' })

        expect((await post({ name: 'butcher', nameAr: 'لحام' })).status).toBe(201)
        expect(createRole).toHaveBeenCalledWith({ name: 'butcher', nameAr: 'لحام' })
    })

    it('refuses a role without its Arabic name', async () => {
        const res = await post({ name: 'butcher' })

        expect(res.status).toBe(400)
        expect((await res.json()).fields).toEqual([{ path: 'nameAr', code: 'REQUIRED' }])
        expect(createRole).not.toHaveBeenCalled()
    })
})
