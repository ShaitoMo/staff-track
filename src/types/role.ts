import { z } from 'zod'
export const RoleValidateSchema = z.object({
    roleId: z.number().int().positive(),
    name: z.string().min(3).max(50),
    nameAr: z.string().trim().min(2).max(50).nullable(), // null on roles from before it was asked for
})
export type Role = z.infer<typeof RoleValidateSchema>

/** Both languages are required for a new role. */
export const CreateRoleSchema = RoleValidateSchema.omit({ roleId: true }).extend({
    nameAr: RoleValidateSchema.shape.nameAr.unwrap(),
})

export type CreateRoleInput = z.infer<typeof CreateRoleSchema>

/** Only the Arabic name: `name` is what permissions are checked by, so it stays as created. */
export const UpdateRoleSchema = CreateRoleSchema.pick({ nameAr: true })

export type UpdateRoleInput = z.infer<typeof UpdateRoleSchema>

