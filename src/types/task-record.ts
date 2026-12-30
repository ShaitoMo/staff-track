import type { TaskStatus } from '@/types/task-instance';

/**
 * GET /api/users/:userId/task-record — one day's copy of a task on someone's record: it was for
 * them by name, or it was for a role and they did it. A role task nobody did is on no one's.
 */
export interface TaskRecordView {
    instanceId: number;
    taskId: number;
    title: string;
    titleAr: string | null;
    branchId: number;
    branchName: string;
    branchNameAr: string | null;
    /** 'YYYY-MM-DD'. */
    dueDate: string;
    status: TaskStatus;
    /** ISO instant; null while it isn't done. */
    completedAt: string | null;
    /** A missed copy of a repeating task is gone, while a one-off can still be done. */
    recurring: boolean;
    /** Work the person reported themselves, rather than work given to them. */
    selfReported: boolean;
    photoMediaId: number | null;
}
