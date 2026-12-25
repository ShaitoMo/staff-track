import { NextRequest } from 'next/server'
import { AccessTokenPayload } from '@/types/auth'
import { RoleNotFoundError } from '@/exceptions/role-not-found-error'

// auth.ts pulls in `jose` (ESM-only); the service and logger would reach for Prisma and pino.
jest.mock('@/lib/auth', () => ({ getCurrentUser: jest.fn() }))
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }))
jest.mock('@/lib/audit', () => ({ recordAudit: jest.fn() }))
jest.mock('@/services/role-service', () => ({ RoleService: { getRoleById: jest.fn(), updateRole: jest.fn() } }))

import { getCurrentUser } from '@/lib/auth'
import { RoleService } from '@/services/role-service'
import { PATCH } from './route'

const mockedGetCurrentUser = getCurrentUser as jest.Mock
const mockedUpdateRole = RoleService.updateRole as jest.Mock

const owner: AccessTokenPayload = { userId: 1, role: 'owner', branchIds: [] }
const manager: AccessTokenPayload = { userId: 2, role: 'manager', branchIds: [1] }

function patch(body: unknown, roleId = '3') {
    const req = new NextRequest(`http://localhost/api/roles/${roleId}`, { method: 'PATCH', body: JSON.stringify(body) })
    return PATCH(req, { params: Promise.resolve({ roleId }) })
}

beforeEach(() => {
    jest.resetAllMocks()
    mockedGetCurrentUser.mockReturnValue(owner)
})

describe('PATCH /api/roles/:roleId', () => {
    it("saves the owner's Arabic name", async () => {
        const saved = { roleId: 3, name: 'butcher', nameAr: 'لحام' }
        mockedUpdateRole.mockResolvedValue(saved)

        const res = await patch({ nameAr: ' لحام ' })

        expect(res.status).toBe(200)
        expect(await res.json()).toEqual(saved)
        expect(mockedUpdateRole).toHaveBeenCalledWith(3, { nameAr: 'لحام' })
    })

    it('refuses anyone but the owner', async () => {
        mockedGetCurrentUser.mockReturnValue(manager)

        expect((await patch({ nameAr: 'لحام' })).status).toBe(403)
        expect(mockedUpdateRole).not.toHaveBeenCalled()
    })

    it('refuses a blank Arabic name, and never changes the name permissions are checked by', async () => {
        expect((await patch({ nameAr: ' ' })).status).toBe(400)
        expect((await patch({ name: 'owner' })).status).toBe(400)

        await patch({ nameAr: 'لحام', name: 'owner' })
        expect(mockedUpdateRole).toHaveBeenCalledWith(3, { nameAr: 'لحام' })
    })

    it('answers 404 for a role that is gone and 400 for a bad id', async () => {
        mockedUpdateRole.mockRejectedValue(new RoleNotFoundError())

        expect((await patch({ nameAr: 'لحام' })).status).toBe(404)
        expect((await patch({ nameAr: 'لحام' }, 'abc')).status).toBe(400)
    })
})
