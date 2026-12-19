import { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { Role, CreateRoleInput } from '@/types/role'
import { DuplicateRoleNameError } from '@/exceptions/duplicate-role-name-error'
export class RoleRepository {
    static async getAllRoles(): Promise<Role []> {
        const roles = await db.role.findMany({
            select: {
                roleId: true,
                name: true,
            },
            orderBy: { roleId: 'asc' },
        })
        return roles
    }
    static async createRole(role: CreateRoleInput): Promise<Role> {
        try {
            const newRole = await db.role.create({
                data: {
                    name: role.name,
                },
            })
            return newRole
        } catch (error: unknown) {
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2002'
            ) {
                throw new DuplicateRoleNameError()
            }
            throw error
        }

    }
    static async getRoleById(roleId: number): Promise<Role | null> {
        const role = await db.role.findUnique({
            where: {   
                roleId: roleId,
            },
            select: {
                roleId: true,
                name: true,
            },
        })
        return role
    }
    static async getRolesByIds(roleIds: number[]): Promise<Role[]> {
        return db.role.findMany({
            where: { roleId: { in: roleIds } },
            select: { roleId: true, name: true },
        })
    }
}
