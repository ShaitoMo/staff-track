import bcrypt from "bcrypt";
import { User, SafeUser, UpdateUserInput } from "@/types/user";
import { UserRepository } from "@/repository/user-repository";
import { RoleRepository } from "@/repository/role-repository";
import { InvalidRoleError } from "@/exceptions/invalid-role-error";
import { MANAGER_ROLE, OWNER_ROLE } from "@/lib/rbac";
import { IncorrectPasswordError } from "@/exceptions/incorrect-password-error";
import { UserNotFoundError } from "@/exceptions/user-not-found-error";

const SALT_ROUNDS = 10;

export class UserService {
    static async createUser(data: User): Promise<SafeUser> {
        const passwordHash = await bcrypt.hash(data.password, SALT_ROUNDS);
        const user = await UserRepository.createUser({
            name: data.name,
            phone: data.phone,
            passwordHash,
            ...await UserService.resolveRoles(data.roleIds),
        });
        return user;
    }
    /**
     * The roles to save, once each and in id order, plus the one that decides access: owner if held,
     * then manager, then the one they already had while it's still held, otherwise the lowest role
     * id. It only decides access: shifts, coverage and tasks read every role held. Any role that
     * doesn't exist refuses the lot.
     */
    private static async resolveRoles(roleIds: number[], currentRoleId?: number): Promise<{ roleIds: number[], roleId: number }> {
        const unique = [...new Set(roleIds)].sort((a, b) => a - b);
        const roles = await RoleRepository.getRolesByIds(unique);
        if (roles.length !== unique.length) {
            throw new InvalidRoleError();
        }

        const access = roles.find((role) => role.name === OWNER_ROLE)
            ?? roles.find((role) => role.name === MANAGER_ROLE);
        const kept = currentRoleId !== undefined && unique.includes(currentRoleId) ? currentRoleId : undefined;
        return { roleIds: unique, roleId: access?.roleId ?? kept ?? unique[0] };
    }
    static async getAllUsers(branchIds?: number[]): Promise<SafeUser[]> {
        return UserRepository.getAllUsers(branchIds);
    }
    /** `page` counts from 1; a page past the end comes back with no items, not an error. */
    static async getUsersPage(branchIds: number[] | undefined, page: number, limit: number): Promise<{ items: SafeUser[], total: number }> {
        return UserRepository.getUsersPage(branchIds, (page - 1) * limit, limit);
    }
    static async getUserById(userId: number): Promise<SafeUser | null> {
        return UserRepository.getUserById(userId);
    }
    static async updateUser(userId: number, data: UpdateUserInput): Promise<SafeUser> {
        if (data.roleIds === undefined) {
            return UserRepository.updateUser(userId, data);
        }
        const existing = await UserRepository.getUserById(userId);
        if (!existing) {
            throw new UserNotFoundError();
        }
        return UserRepository.updateUser(userId, { ...data, ...await UserService.resolveRoles(data.roleIds, existing.roleId) });
    }
    /** Reset password: an owner or manager sets it for someone else, no current password needed. */
    static async resetPassword(userId: number, password: string): Promise<void> {
        const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
        await UserRepository.updatePassword(userId, passwordHash);
    }
    /** Change password: the User replaces their own, proving it's them with the current one. */
    static async changeOwnPassword(userId: number, currentPassword: string, newPassword: string): Promise<void> {
        const currentHash = await UserRepository.getPasswordHash(userId);
        if (currentHash === null) {
            throw new UserNotFoundError();
        }
        if (!(await bcrypt.compare(currentPassword, currentHash))) {
            throw new IncorrectPasswordError();
        }
        await UserService.resetPassword(userId, newPassword);
    }
}
