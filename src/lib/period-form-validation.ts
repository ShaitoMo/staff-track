import { en, type Dictionary } from "@/i18n/dictionaries/en";
import { CreatePeriodSchema } from "@/types/shift-period";

/** The branch picker's value: a branch, every branch (chain-wide), or nothing picked yet. */
export type PeriodBranchChoice = number | "chain-wide" | null;

export interface PeriodFormInput {
    branch: PeriodBranchChoice;
    name: string;
    nameAr: string;
    defaultStart: string;
    defaultEnd: string;
    /** As typed; empty means 0, the server's default. */
    sortOrder: string;
}

export interface PeriodFormErrors {
    branch?: string;
    name?: string;
    nameAr?: string;
    defaultStart?: string;
    defaultEnd?: string;
    sortOrder?: string;
}

/** "" is 0; anything else must be a whole number. */
export function parseSortOrder(value: string): number | null {
    const trimmed = value.trim();
    if (trimmed === "") return 0;
    return /^-?\d+$/.test(trimmed) ? Number(trimmed) : null;
}

/**
 * Validates against CreatePeriodSchema (src/types/shift-period.ts) so the limits live in one place.
 * The branch is checked here: the schema reads a missing branch as chain-wide, but the form makes
 * that an explicit choice.
 */
export function validatePeriodForm(
    input: PeriodFormInput,
    messages: Dictionary["periods"]["errors"] = en.periods.errors,
): PeriodFormErrors {
    const errors: PeriodFormErrors = {};

    if (input.branch === null) {
        errors.branch = messages.branch;
    }

    const sortOrder = parseSortOrder(input.sortOrder);
    const result = CreatePeriodSchema.safeParse({
        name: input.name,
        nameAr: input.nameAr,
        defaultStart: input.defaultStart,
        defaultEnd: input.defaultEnd,
        sortOrder: sortOrder ?? undefined,
    });

    if (!result.success) {
        for (const issue of result.error.issues) {
            const field = issue.path[0];
            if (field === "name" || field === "nameAr" || field === "defaultStart" || field === "defaultEnd" || field === "sortOrder") {
                errors[field] = field === "name" && issue.code === "too_big" ? messages.nameTooLong : messages[field];
            }
        }
    }

    // not a number at all never reaches the schema, so flag it here
    if (sortOrder === null) {
        errors.sortOrder = messages.sortOrder;
    }

    return errors;
}

export function isPeriodFormValid(errors: PeriodFormErrors): boolean {
    return Object.keys(errors).length === 0;
}
