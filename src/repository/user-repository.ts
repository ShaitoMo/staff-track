import { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { CreateUserInput, SafeUser, UpdateUserRecord } from '@/types/user'
import { DuplicatePhoneError } from '@/exceptions/duplicate-phone-error'
import { UserNotFoundError } from '@/exceptions/user-not-found-error'
import { InvalidRoleError } from '@/exceptions/invalid-role-error'

const SAFE_USER_SELECT = {
    userId: true,
    name: true,
    phone: true,
    roleId: true,
    isActive: true,
    createdAt: true,
    roles: { select: { roleId: true }, orderBy: { roleId: 'asc' } },
} satisfies Prisma.UserSelect

type SelectedUser = Prisma.UserGetPayload<{ select: typeof SAFE_USER_SELECT }>

function toSafeUser({ roles, ...user }: SelectedUser): SafeUser {
    return { ...user, roleIds: roles.map((role) => role.roleId) }
}

/**
 * Sets the roles to exactly this list; undefined leaves them as they are. A role they already
 * hold keeps its row, and so its assigned_at, which decides how far back its missed tasks reach them.
 */
function rolesWrite(roleIds: number[] | undefined) {
    return roleIds === undefined
        ? undefined
        : {
            deleteMany: { roleId: { notIn: roleIds } },
            createMany: { data: roleIds.map((roleId) => ({ roleId })), skipDuplicates: true },
        }
}

export class UserRepository {
    /** Each role the user holds, with when they got it. */
    static async getRoleAssignments(userId: number): Promise<{ roleId: number; assignedAt: Date }[]> {
        return db.userRole.findMany({
            where: { userId },
            select: { roleId: true, assignedAt: true },
            orderBy: { roleId: 'asc' },
        })
    }

    static async createUser(data: CreateUserInput): Promise<SafeUser> {
        try {
            return toSafeUser(await db.user.create({
                data: {
                    name: data.name,
                    phone: data.phone,
                    passwordHash: data.passwordHash,
                    roleId: data.roleId,
                    roles: { create: data.roleIds.map((roleId) => ({ roleId })) },
                },
                select: SAFE_USER_SELECT,
            }))
        } catch (error: unknown) {
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2002'
            ) {
                throw new DuplicatePhoneError()
            }
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2003'
            ) {
                throw new InvalidRoleError()
            }
            throw error
        }
    }
    /** branchIds scopes to users assigned to at least one of them; omitted, every user comes back. */
    static async getAllUsers(branchIds?: number[]): Promise<SafeUser[]> {
        const users = await db.user.findMany({
            where: UserRepository.branchScope(branchIds),
            select: SAFE_USER_SELECT,
        });
        return users.map(toSafeUser);
    }
    /** One page of getAllUsers by name (id breaks ties, so pages don't overlap), and how many match in all. */
    static async getUsersPage(branchIds: number[] | undefined, skip: number, take: number): Promise<{ items: SafeUser[], total: number }> {
        const where = UserRepository.branchScope(branchIds)
        const [items, total] = await db.$transaction([
            db.user.findMany({ where, select: SAFE_USER_SELECT, orderBy: [{ name: 'asc' }, { userId: 'asc' }], skip, take }),
            db.user.count({ where }),
        ])
        return { items: items.map(toSafeUser), total }
    }
    private static branchScope(branchIds?: number[]): Prisma.UserWhereInput | undefined {
        return branchIds !== undefined
            ? { branchLinks: { some: { branchId: { in: branchIds } } } }
            : undefined
    }
    static async getUserById(userId: number): Promise<SafeUser | null> {
        const user = await db.user.findUnique({
            where: { userId },
            select: SAFE_USER_SELECT,
        });
        return user ? toSafeUser(user) : null;
    }
    static async updateUser(userId: number, data: UpdateUserRecord): Promise<SafeUser> {
        try {
            return toSafeUser(await db.user.update({
                where: { userId },
                data: {
                    name: data.name,
                    phone: data.phone,
                    roleId: data.roleId,
                    isActive: data.isActive,
                    roles: rolesWrite(data.roleIds),
                },
                select: SAFE_USER_SELECT,
            }))
        } catch (error: unknown) {
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2002'
            ) {
                throw new DuplicatePhoneError()
            }
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2025'
            ) {
                throw new UserNotFoundError()
            }
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2003'
            ) {
                throw new InvalidRoleError()
            }
            throw error
        }
    }
    /** Login only — the one place the password hash is allowed to leave the database. */
    static async getUserByPhoneForAuth(phone: string): Promise<{
        userId: number
        passwordHash: string
        isActive: boolean
        roleName: string
        branchIds: number[]
    } | null> {
        const user = await db.user.findUnique({
            where: { phone },
            select: {
                userId: true,
                passwordHash: true,
                isActive: true,
                role: { select: { name: true } },
                branchLinks: { select: { branchId: true } },
            },
        })

        if (!user) {
            return null
        }

        return {
            userId: user.userId,
            passwordHash: user.passwordHash,
            isActive: user.isActive,
            roleName: user.role.name,
            branchIds: user.branchLinks.map((link) => link.branchId),
        }
    }

    /** Refresh only — separate from getUserByPhoneForAuth so a token refresh never touches the password hash. */
    static async getAuthContext(userId: number): Promise<{
        isActive: boolean
        roleName: string
        branchIds: number[]
        passwordChangedAt: Date | null
    } | null> {
        const user = await db.user.findUnique({
            where: { userId },
            select: {
                isActive: true,
                passwordChangedAt: true,
                role: { select: { name: true } },
                branchLinks: { select: { branchId: true } },
            },
        })

        if (!user) {
            return null
        }

        return {
            isActive: user.isActive,
            roleName: user.role.name,
            branchIds: user.branchLinks.map((link) => link.branchId),
            passwordChangedAt: user.passwordChangedAt,
        }
    }

    /** Password check only (Change password): the hash never leaves the service. */
    static async getPasswordHash(userId: number): Promise<string | null> {
        const user = await db.user.findUnique({ where: { userId }, select: { passwordHash: true } })
        return user?.passwordHash ?? null
    }

    /** Stamps the change time too: refresh refuses tokens issued before it (ADR 0001). */
    static async updatePassword(userId: number, passwordHash: string): Promise<void> {
        try {
            await db.user.update({
                where: { userId },
                data: { passwordHash, passwordChangedAt: new Date() },
            })
        } catch (error: unknown) {
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2025'
            ) {
                throw new UserNotFoundError()
            }
            throw error
        }
    }
    static async assertExists(userId: number): Promise<void> {
        const user = await UserRepository.getUserById(userId)

        if (!user) {
            throw new UserNotFoundError()
        }
    }
}
