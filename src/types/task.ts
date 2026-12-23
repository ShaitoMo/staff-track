import {z} from "zod";
import { DateOnlySchema } from "@/types/date-only";
import { isValidRecurrence } from "@/lib/recurrence";

export const TaskSchema = z.object({
    task_id: z.number(),
    title: z.string(),
    title_ar: z.string().nullable(), // null on tasks from before it was asked for, and on self-reported ones
    description: z.string().nullable(),
    description_ar: z.string().nullable(),
    branch_id: z.number(),
    assigned_to: z.number().nullable(),
    assigned_role_id: z.number().nullable(),
    assigned_by: z.number(),
    origin: z.string(),
    is_recurring: z.boolean(),
    recurrence: z.string().nullable(),
    active: z.boolean(),
    created_at: z.date(),
});
export type Task = z.infer<typeof TaskSchema>;

/**
 * PATCH /api/tasks/:taskId — partial body, so an absent field means 'leave it alone'.
 *
 * `is_recurring` and `recurrence` must be sent together: alone, neither describes the resulting
 * schedule, so it could not be judged here and would surface later as a job generating nothing.
 * Restating the kind is required, not changing it — `updateTask` refuses an actual change.
 */
export const UpdateTaskSchema = z.object({
    title: z.string().min(1).max(255).optional(),
    title_ar: z.string().trim().min(1).max(255).optional(),
    description: z.string().nullable().optional(),
    description_ar: z.string().nullable().optional(),
    assigned_to: z.number().int().positive().nullable().optional(),
    assigned_role_id: z.number().int().positive().nullable().optional(),
    is_recurring: z.boolean().optional(),
    recurrence: z.string().min(1).nullable().optional(),
    active: z.boolean().optional(),
}).refine(data => Object.values(data).some(value => value !== undefined), {
    message: 'At least one field must be provided',
    params: { code: 'NO_FIELDS' },
}).superRefine((data, ctx) => {
    const { is_recurring: isRecurring, recurrence } = data;

    if (isRecurring === undefined && recurrence === undefined) {
        return;
    }

    if (isRecurring === undefined || recurrence === undefined) {
        ctx.addIssue({
            code: 'custom',
            path: [isRecurring === undefined ? 'is_recurring' : 'recurrence'],
            message: 'Send is_recurring and recurrence together: neither describes the resulting schedule on its own',
        });
        return;
    }

    if (isRecurring) {
        if (recurrence === null) {
            ctx.addIssue({
                code: 'custom',
                path: ['recurrence'],
                message: 'A recurring task requires a recurrence rule',
                params: { code: 'REQUIRED' },
            });
        } else if (!isValidRecurrence(recurrence)) {
            ctx.addIssue({
                code: 'custom',
                path: ['recurrence'],
                message: "Recurrence must be 'daily' or 'weekly:<days>' (e.g. 'weekly:mon,wed')",
                params: { code: 'INVALID_RECURRENCE' },
            });
        }

        return;
    }

    if (recurrence !== null) {
        ctx.addIssue({
            code: 'custom',
            path: ['recurrence'],
            message: 'A one-off task must have a null recurrence',
        });
    }
});

export type UpdateTaskInput = z.infer<typeof UpdateTaskSchema>;

/**
 * POST /api/tasks. Two either/or rules, mirroring database constraints so a bad body is a 400
 * naming the field rather than a 500 from Postgres:
 *   1. person XOR role — exactly one of assigned_to / assigned_role_id (tasks_person_xor_role)
 *   2. one-off XOR recurring — due_date alone, or a parseable recurrence alone
 */
export const CreateTaskSchema = z.object({
    title: z.string().min(1).max(255),
    title_ar: z.string().trim().min(1).max(255).optional(), // required below unless self-reported
    description: z.string().nullable().optional(),
    description_ar: z.string().nullable().optional(),
    branch_id: z.number().int().positive(),
    assigned_to: z.number().int().positive().nullable().optional(),
    assigned_role_id: z.number().int().positive().nullable().optional(),
    origin: z.enum(['assigned', 'self']).default('assigned'),
    is_recurring: z.boolean().default(false),
    due_date: DateOnlySchema.nullable().optional(),
    recurrence: z.string().min(1).nullable().optional(),
    // shelf-guide reference (FR12g): a section's root, or a folder in it; createTask checks both are live at the branch
    branch_section_id: z.number().int().positive().nullable().optional(),
    guide_folder_id: z.number().int().positive().nullable().optional(),
}).superRefine((data, ctx) => {
    // staff report their own work in whichever language they write; a manager's task is read by everyone
    if (data.origin === 'assigned' && data.title_ar === undefined) {
        ctx.addIssue({
            code: 'custom',
            path: ['title_ar'],
            message: 'An assigned task needs its title in Arabic too',
            params: { code: 'REQUIRED' },
        });
    }

    const hasFolder = data.guide_folder_id !== null && data.guide_folder_id !== undefined;
    const hasSection = data.branch_section_id !== null && data.branch_section_id !== undefined;

    if (hasFolder && !hasSection) {
        ctx.addIssue({
            code: 'custom',
            path: ['branch_section_id'],
            message: 'A guide folder needs its branch_section_id',
            params: { code: 'FOLDER_NEEDS_SECTION' },
        });
    }

    const hasAssignee = data.assigned_to !== null && data.assigned_to !== undefined;
    const hasRole = data.assigned_role_id !== null && data.assigned_role_id !== undefined;

    if (hasAssignee === hasRole) {
        ctx.addIssue({
            code: 'custom',
            path: ['assigned_to'],
            message: 'Provide exactly one of assigned_to or assigned_role_id',
            params: { code: 'ASSIGNEE_XOR_ROLE' },
        });
    }

    const hasDueDate = data.due_date !== null && data.due_date !== undefined;
    const hasRecurrence = data.recurrence !== null && data.recurrence !== undefined;

    if (data.is_recurring) {
        if (!hasRecurrence) {
            ctx.addIssue({
                code: 'custom',
                path: ['recurrence'],
                message: 'A recurring task requires a recurrence rule',
                params: { code: 'REQUIRED' },
            });
        } else if (!isValidRecurrence(data.recurrence as string)) {
            ctx.addIssue({
                code: 'custom',
                path: ['recurrence'],
                message: "Recurrence must be 'daily' or 'weekly:<days>' (e.g. 'weekly:mon,wed')",
                params: { code: 'INVALID_RECURRENCE' },
            });
        }

        if (hasDueDate) {
            ctx.addIssue({
                code: 'custom',
                path: ['due_date'],
                message: 'A recurring task must not carry a due_date; its dates come from the recurrence',
            });
        }

        return;
    }

    if (!hasDueDate) {
        ctx.addIssue({
            code: 'custom',
            path: ['due_date'],
            message: 'A one-off task requires a due_date',
            params: { code: 'REQUIRED' },
        });
    }

    if (hasRecurrence) {
        ctx.addIssue({
            code: 'custom',
            path: ['recurrence'],
            message: 'A one-off task must have a null recurrence',
        });
    }
});

/** assigned_by is session-derived — the route merges it in after CreateTaskSchema validates the rest. */
export type CreateTaskInput = z.infer<typeof CreateTaskSchema> & { assigned_by: number };

/** What a client sends to POST /api/tasks: `due_date` is still the 'YYYY-MM-DD' string, not the parsed Date. */
export type CreateTaskBody = z.input<typeof CreateTaskSchema>;

/** A Task as it arrives over JSON — TaskSchema types created_at as a Date for the service layer, but the wire carries an ISO string. */
export type TaskWire = Omit<Task, 'created_at'> & { created_at: string };

/** Named person a task targets; `active` is false once they're deactivated, so a Manager knows to reassign. */
export interface TaskAssigneeView {
    user_id: number;
    name: string;
    active: boolean;
}

/**
 * The shelf-guide level a task points at. `active` is false when staff can't open it: its
 * section, the folder itself, or any folder above it is turned off.
 */
export interface TaskReferenceView {
    branch_section_id: number;
    folder_id: number | null;
    name: string; // 'Dairy fridge', or 'Dairy fridge › Top shelf' for a folder
    name_ar: string; // the same path in Arabic, each part falling back on its own
    active: boolean;
}

/** GET /api/tasks and /api/tasks/:taskId: the task plus who and what it points at, each with its active state. */
export type TaskView = Task & {
    assignee: TaskAssigneeView | null;
    reference: TaskReferenceView | null;
};

export type TaskViewWire = Omit<TaskView, 'created_at'> & { created_at: string };
