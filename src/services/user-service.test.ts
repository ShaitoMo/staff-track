import bcrypt from 'bcrypt'

// The repositories build a Prisma adapter at import time; rbac (role names) reaches one too.
jest.mock('@/lib/db', () => ({ db: {} }))
jest.mock('@/repository/user-repository', () => ({
    UserRepository: { getPasswordHash: jest.fn(), updatePassword: jest.fn(), createUser: jest.fn(), updateUser: jest.fn(), getUserById: jest.fn() },
}))
jest.mock('@/repository/role-repository', () => ({
    RoleRepository: { getRolesByIds: jest.fn() },
}))

import { UserRepository } from '@/repository/user-repository'
import { RoleRepository } from '@/repository/role-repository'
import { UserService } from '@/services/user-service'
import { IncorrectPasswordError } from '@/exceptions/incorrect-password-error'
import { UserNotFoundError } from '@/exceptions/user-not-found-error'
import { InvalidRoleError } from '@/exceptions/invalid-role-error'

const mockedGetHash = UserRepository.getPasswordHash as jest.Mock
const mockedUpdate = UserRepository.updatePassword as jest.Mock

beforeEach(async () => {
    jest.resetAllMocks()
    mockedGetHash.mockResolvedValue(await bcrypt.hash('old-secret', 4))
})

describe('UserService.changeOwnPassword', () => {
    it('saves a hash of the new password when the current one is right', async () => {
        await UserService.changeOwnPassword(7, 'old-secret', 'new-secret')

        expect(mockedUpdate).toHaveBeenCalledTimes(1)
        const [userId, savedHash] = mockedUpdate.mock.calls[0]
        expect(userId).toBe(7)
        expect(await bcrypt.compare('new-secret', savedHash)).toBe(true)
    })

    it('refuses a wrong current password and saves nothing', async () => {
        await expect(UserService.changeOwnPassword(7, 'guess', 'new-secret')).rejects.toThrow(IncorrectPasswordError)
        expect(mockedUpdate).not.toHaveBeenCalled()
    })

    it('reports a user that no longer exists', async () => {
        mockedGetHash.mockResolvedValue(null)

        await expect(UserService.changeOwnPassword(7, 'old-secret', 'new-secret')).rejects.toThrow(UserNotFoundError)
    })
})

const ROLES = [
    { roleId: 1, name: 'owner' },
    { roleId: 2, name: 'manager' },
    { roleId: 3, name: 'cashier' },
    { roleId: 4, name: 'cleaner' },
    { roleId: 5, name: 'butcher' },
]

const ziad = { name: 'Ziad', phone: '71100105', password: 'secret-pass' }

function rolesFound() {
    ;(RoleRepository.getRolesByIds as jest.Mock).mockImplementation(async (ids: number[]) => ROLES.filter((role) => ids.includes(role.roleId)))
}

describe('UserService.createUser roles', () => {
    beforeEach(rolesFound)

    it('saves every role ticked, once each', async () => {
        await UserService.createUser({ ...ziad, roleIds: [5, 3, 4, 3] })

        expect((UserRepository.createUser as jest.Mock).mock.calls[0][0].roleIds).toEqual([3, 4, 5])
    })

    it.each([
        ['manager over any staff role', [4, 2, 3], 2],
        ['owner over manager', [2, 1], 1],
        ['the lowest role id among staff roles', [5, 4], 4],
    ])('gives access by the strongest role held: %s', async (_label, roleIds, expected) => {
        await UserService.createUser({ ...ziad, roleIds })

        expect((UserRepository.createUser as jest.Mock).mock.calls[0][0].roleId).toBe(expected)
    })

    it('refuses a role that does not exist and creates no one', async () => {
        await expect(UserService.createUser({ ...ziad, roleIds: [3, 99] })).rejects.toThrow(InvalidRoleError)
        expect(UserRepository.createUser).not.toHaveBeenCalled()
    })
})

describe('UserService.updateUser roles', () => {
    beforeEach(rolesFound)

    it('replaces the roles and moves access with them', async () => {
        ;(UserRepository.getUserById as jest.Mock).mockResolvedValue({ userId: 9, roleId: 4, roleIds: [4] })

        await UserService.updateUser(9, { roleIds: [4, 2] })

        expect(UserRepository.updateUser).toHaveBeenCalledWith(9, { roleIds: [2, 4], roleId: 2 })
    })

    it('keeps the role that decides access while it stays ticked, so adding a role takes nothing away', async () => {
        ;(UserRepository.getUserById as jest.Mock).mockResolvedValue({ userId: 9, roleId: 4, roleIds: [4] })

        await UserService.updateUser(9, { roleIds: [4, 3] })

        expect(UserRepository.updateUser).toHaveBeenCalledWith(9, { roleIds: [3, 4], roleId: 4 })
    })

    it('leaves the roles alone when none are sent', async () => {
        await UserService.updateUser(9, { name: 'Ziad S' })

        expect(UserRepository.updateUser).toHaveBeenCalledWith(9, { name: 'Ziad S' })
    })
})
