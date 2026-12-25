import { RoleRepository } from '@/repository/role-repository'
import { DuplicateRoleNameError } from '@/exceptions/duplicate-role-name-error'
import { Role, CreateRoleInput, UpdateRoleInput } from '@/types/role'

export class RoleService {
    static async getAllRoles(): Promise<Role[]> {
        return RoleRepository.getAllRoles()
    }

    static async getRoleById(roleId: number): Promise<Role | null> {
        return RoleRepository.getRoleById(roleId)
    }

    static async createRole(data: CreateRoleInput): Promise<Role> {
        if (await RoleRepository.nameTaken(data.name)) {
            throw new DuplicateRoleNameError()
        }
        return RoleRepository.createRole(data)
    }

    static async updateRole(roleId: number, data: UpdateRoleInput): Promise<Role> {
        return RoleRepository.updateRole(roleId, data)
    }
}
