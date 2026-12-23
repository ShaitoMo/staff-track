import { en, type Dictionary } from "@/i18n/dictionaries/en";
import { CreateRoleSchema } from "@/types/role";

export interface RoleFormErrors {
    name?: string;
    nameAr?: string;
}

/** Validates the trimmed names against CreateRoleSchema (src/types/role.ts) so the limits live in one place. */
export function validateRoleForm(
    input: { name: string; nameAr: string },
    messages: Dictionary["roles"]["errors"] = en.roles.errors,
): RoleFormErrors {
    const result = CreateRoleSchema.safeParse({ name: input.name.trim(), nameAr: input.nameAr });
    const invalid = new Set(result.error?.issues.map((issue) => issue.path[0]));

    return {
        ...(invalid.has("name") && { name: messages.name }),
        ...(invalid.has("nameAr") && { nameAr: messages.nameAr }),
    };
}

export function isRoleFormValid(errors: RoleFormErrors): boolean {
    return Object.keys(errors).length === 0;
}
