import { z } from 'zod';
import { DateOnlySchema } from '@/types/date-only';
import type { TaskAssigneeView, TaskReferenceView } from '@/types/task';

/** Mirrors the task_status enum; spelled out so this layer stays free of Prisma. */
export const TASK_STATUSES = ['pending', 'completed', 'verified', 'rejected'] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

// ---------- Query filters (GET /api/task-instances) ----------

/** Coerces string query parameters to numbers; all filters optional. */
export const TaskInstanceFiltersSchema = z.object({
    user_id: z.coerce.number().int().positive().optional(),
    branch_id: z.coerce.number().int().positive().optional(),
    date: DateOnlySchema.optional(),
    status: z.enum(TASK_STATUSES).optional(),
});

export type TaskInstanceFiltersInput = z.infer<typeof TaskInstanceFiltersSchema>;

/**
 * GET /api/users/:userId/tasks — the user comes from the path, so only the date window and
 * status survive from TaskInstanceFiltersSchema; due_from/due_to bound due_date inclusively.
 * completed_from keeps instances completed on or after that day, whatever their due date — what
 * a "recently done" list means.
 */
export const UserTaskInstanceFiltersSchema = z.object({
    due_from: DateOnlySchema.optional(),
    due_to: DateOnlySchema.optional(),
    completed_from: DateOnlySchema.optional(),
    status: z.enum(TASK_STATUSES).optional(),
}).superRefine((data, ctx) => {
    const { due_from: dueFrom, due_to: dueTo } = data;

    // a date that failed the format check never reaches here as a Date
    if (!(dueFrom instanceof Date) || !(dueTo instanceof Date)) {
        return;
    }

    if (dueTo < dueFrom) {
        ctx.addIssue({
            code: 'custom',
            path: ['due_to'],
            message: 'due_to must be on or after due_from',
            params: { code: 'END_BEFORE_START' },
        });
    }
});

export type UserTaskInstanceFiltersInput = z.infer<typeof UserTaskInstanceFiltersSchema>;

// ---------- Write payloads ----------

/**
 * PATCH /api/task-instances/:id/complete — the key of a photo already uploaded to the bucket via
 * POST .../photo-upload; the acting user is the session.
 */
export const CompleteTaskInstanceSchema = z.object({
    photo_key: z.string().min(1).max(200),
});

export type CompleteTaskInstanceInput = z.infer<typeof CompleteTaskInstanceSchema>;

/** POST /api/task-instances/:id/photo-upload response — where the browser PUTs the compressed photo. */
export interface PhotoUploadView {
    key: string;
    upload_url: string;
}

/** PATCH /api/task-instances/:id/review — the acting user is the session, not a request field. */
export const ReviewTaskInstanceSchema = z.object({
    decision: z.enum(['verified', 'rejected']),
});

export type ReviewTaskInstanceInput = z.infer<typeof ReviewTaskInstanceSchema>;

// ---------- Response shapes ----------

/**
 * `current` on a 409 INSTANCE_ALREADY_COMPLETED: who completed it first and when, so the row can
 * update in place instead of showing an error.
 */
export const CompletedInstanceStateSchema = z.object({
    status: z.enum(TASK_STATUSES),
    completed_by_name: z.string().nullable(),
    completed_at: z.string().nullable(),
});

export type CompletedInstanceState = z.infer<typeof CompletedInstanceStateSchema>;

export interface MediaView {
    media_id: number;
    file_path: string;
    uploaded_by: number;
    server_timestamp: Date;
}

interface TaskInstanceBase {
    instance_id: number;
    task_id: number;
    due_date: string;
    status: TaskStatus;
    completed_by: number | null;
    completed_by_name: string | null;
    completed_at: Date | null;
    reviewed_by: number | null;
    reviewed_by_name: string | null;
    reviewed_at: Date | null;
    task: {
        task_id: number;
        title: string;
        title_ar: string | null;
        description: string | null;
        description_ar: string | null;
        branch_id: number;
        branch_name: string;
        branch_name_ar: string | null;
        assigned_to: number | null;
        assigned_role_id: number | null;
        recurrence: string | null;
        /** The shelf-guide level showing how it should look: a section's root (folder_id null) or a folder in it. */
        reference: TaskReferenceView | null;
    };
    /** Named person this day was for, who may differ from the task's own `assigned_to` once it's reassigned; null when it was for a whole role. */
    assignee: TaskAssigneeView | null;
}

/** List row: only the newest photo, to keep the daily list light. */
export interface TaskInstanceListView extends TaskInstanceBase {
    latest_photo: MediaView | null;
}

/** Detail row: every photo, newest first. */
export interface TaskInstanceDetailView extends TaskInstanceBase {
    media: MediaView[];
}
