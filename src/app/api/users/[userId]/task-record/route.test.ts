import { NextRequest } from 'next/server'
import { AccessTokenPayload } from '@/types/auth'

// auth.ts pulls in `jose` (ESM-only); the service and logger would reach for Prisma and pino.
jest.mock('@/lib/auth', () => ({ getCurrentUser: jest.fn() }))
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }))
jest.mock('@/services/task-instance-service', () => ({
    TaskInstanceService: { getTaskRecord: jest.fn() },
}))
jest.mock('@/services/user-branch-service', () => ({
    UserBranchService: { getUserBranches: jest.fn() },
}))

import { getCurrentUser } from '@/lib/auth'
import { TaskInstanceService } from '@/services/task-instance-service'
import { UserBranchService } from '@/services/user-branch-service'
import { GET } from './route'

const mockedGetCurrentUser = getCurrentUser as jest.Mock
const mockedGetRecord = TaskInstanceService.getTaskRecord as jest.Mock
const mockedGetUserBranches = UserBranchService.getUserBranches as jest.Mock

const owner: AccessTokenPayload = { userId: 1, role: 'owner', branchIds: [] }
const manager: AccessTokenPayload = { userId: 2, role: 'manager', branchIds: [1] }
const staff: AccessTokenPayload = { userId: 5, role: 'staff', branchIds: [1] }

const inBranch = { instanceId: 10, branchId: 1 }
const otherBranch = { instanceId: 11, branchId: 2 }

function call(targetUserId: number, query = '?from=2026-12-01&to=2026-12-31') {
    const req = new NextRequest(`http://localhost/api/users/${targetUserId}/task-record${query}`)
    return GET(req, { params: Promise.resolve({ userId: String(targetUserId) }) } as never)
}

beforeEach(() => {
    jest.resetAllMocks()
    mockedGetRecord.mockResolvedValue([inBranch, otherBranch])
})

describe('GET /api/users/:userId/task-record', () => {
    it('gives an owner the whole record', async () => {
        mockedGetCurrentUser.mockReturnValue(owner)

        const res = await call(5)

        expect(res.status).toBe(200)
        expect(await res.json()).toEqual([inBranch, otherBranch])
    })

    it("shows a manager only the tasks from their own branches", async () => {
        mockedGetCurrentUser.mockReturnValue(manager)
        mockedGetUserBranches.mockResolvedValue([{ branchId: 1 }, { branchId: 2 }])

        expect(await (await call(5)).json()).toEqual([inBranch])
    })

    it('holds a manager to their own branches on their own record too', async () => {
        mockedGetCurrentUser.mockReturnValue(manager)

        expect(await (await call(manager.userId)).json()).toEqual([inBranch])
    })

    it('refuses a manager who shares no branch with the person', async () => {
        mockedGetCurrentUser.mockReturnValue(manager)
        mockedGetUserBranches.mockResolvedValue([{ branchId: 2 }])

        expect((await call(5)).status).toBe(403)
        expect(mockedGetRecord).not.toHaveBeenCalled()
    })

    it('refuses staff, their own record included', async () => {
        mockedGetCurrentUser.mockReturnValue(staff)

        expect((await call(5)).status).toBe(403)
        expect(mockedGetRecord).not.toHaveBeenCalled()
    })

    it('needs both ends of the period', async () => {
        mockedGetCurrentUser.mockReturnValue(owner)

        expect((await call(5, '?from=2026-12-01')).status).toBe(400)
    })
})
