import { z } from 'zod'

const NameArSchema = z.string().trim().min(2).max(50)

export const BranchValidateSchema = z.object({
    branchId: z.number().int().positive(),
    name: z.string().min(3).max(50),
    nameAr: NameArSchema.nullable(), // null on branches from before it was asked for
    location: z.string().min(3).max(100).optional(),
})

export type Branch = z.infer<typeof BranchValidateSchema>

/** Both languages are required for a new branch. */
export const CreateBranchSchema = BranchValidateSchema.omit({ branchId: true }).extend({ nameAr: NameArSchema })

export type CreateBranchInput = z.infer<typeof CreateBranchSchema>

export const BranchUpdateSchema = z.object({
    name: z.string().min(3).max(50).optional(),
    nameAr: NameArSchema.optional(),
    location: z.string().min(3).max(100).optional(),
}).refine(data => Object.values(data).some(value => value !== undefined), {
    message: 'At least one field must be provided',
    params: { code: 'NO_FIELDS' },
})

export type BranchUpdateInput = z.infer<typeof BranchUpdateSchema>
