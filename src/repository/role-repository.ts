import { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { Role, CreateRoleInput, UpdateRoleInput } from '@/types/role'
import { DuplicateRoleNameError } from '@/exceptions/duplicate-role-name-error'
import { RoleNotFoundError } from '@/exceptions/role-not-found-error'

const ROLE_SELECT = { roleId: true, name: true, nameAr: true } satisfies Prisma.RoleSelect

export class RoleRepository {
    static async getAllRoles(): Promise<Role []> {
        const roles = await db.role.findMany({
            select: ROLE_SELECT,
            orderBy: { roleId: 'asc' },
        })
        return roles
    }
    /** Case-insensitive: "Manager" beside "manager" would look the same and hold none of its permissions. */
    static async nameTaken(name: string): Promise<boolean> {
        const match = await db.role.findFirst({ where: { name: { equals: name, mode: 'insensitive' } }, select: { roleId: true } })
        return match !== null
    }
    static async createRole(role: CreateRoleInput): Promise<Role> {
        try {
            const newRole = await db.role.create({
                data: {
                    name: role.name,
                    nameAr: role.nameAr,
                },
                select: ROLE_SELECT,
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
    static async updateRole(roleId: number, data: UpdateRoleInput): Promise<Role> {
        try {
            return await db.role.update({ where: { roleId }, data: { nameAr: data.nameAr }, select: ROLE_SELECT })
        } catch (error: unknown) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
                throw new RoleNotFoundError()
            }
            throw error
        }
    }
    static async getRoleById(roleId: number): Promise<Role | null> {
        const role = await db.role.findUnique({
            where: {   
                roleId: roleId,
            },
            select: ROLE_SELECT,
        })
        return role
    }
    static async getRolesByIds(roleIds: number[]): Promise<Role[]> {
        return db.role.findMany({
            where: { roleId: { in: roleIds } },
            select: ROLE_SELECT,
        })
    }
}
