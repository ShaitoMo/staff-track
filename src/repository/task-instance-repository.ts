import { Prisma, TaskStatus } from '@prisma/client';
import { db } from '@/lib/db';
import { InvalidStatusTransitionError } from '@/exceptions/invalid-status-transition-error';
import { toDateOnlyString } from '@/types/date-only';
import { TaskInstanceDetailView, TaskInstanceListView } from '@/types/task-instance';
import { TaskRecordView } from '@/types/task-record';
import { assigneeSelect, offPathFoldersOf, taskLinksSelect, toAssigneeView, toReferenceView } from '@/repository/task-links';

/**
 * Which instances a given worker may see. A task targets either a named person or a whole role,
 * so 'this user's instances' is the union of both: instances that were for them personally, plus
 * those of tasks addressed to any role they hold at a branch they actually work at. A repeating task's
 * copies missed before they got the role are left out: that Missed list isn't theirs. An overdue
 * one-off still is (it can still be done, and may have nobody else), and so is finished work.
 */
export interface AssignedToUserFilter {
    userId: number;
    /** `since` is the Beirut day the role was given, as UTC midnight like `due_date`. */
    roles: { roleId: number; since: Date }[];
    branchIds: number[];
}

export interface TaskInstanceFilters {
    branchId?: number;
    dueDate?: Date;
    // Inclusive range, for the worker's own list (GET /users/:userId/tasks). Ignored when
    // dueDate is also given, since an exact date already answers the question a range would.
    dueFrom?: Date;
    dueTo?: Date;
    // Completed on or after this instant; never-completed instances have no completedAt, so they drop out.
    completedFrom?: Date;
    status?: TaskStatus;
    assignedToUser?: AssignedToUserFilter;
}

/** Shared by list, detail and both writes, so the response shape cannot drift between them. */
const instanceInclude = {
    task: {
        select: {
            taskId: true,
            title: true,
            titleAr: true,
            description: true,
            descriptionAr: true,
            branchId: true,
            assignedTo: true,
            assignedRoleId: true,
            recurrence: true,
            branch: { select: { name: true, nameAr: true } },
            ...taskLinksSelect,
        },
    },
    assignee: assigneeSelect,
    completer: { select: { name: true } },
    reviewer: { select: { name: true } },
    media: { orderBy: { serverTimestamp: 'desc' } },
} satisfies Prisma.TaskInstanceInclude;

type InstanceWithJoins = Prisma.TaskInstanceGetPayload<{ include: typeof instanceInclude }>;

export class TaskInstanceRepository {
    /** The worker's daily list. */
    static async getTaskInstances(filters: TaskInstanceFilters = {}): Promise<TaskInstanceListView[]> {
        const instances = await db.taskInstance.findMany({
            where: TaskInstanceRepository.buildWhere(filters),
            include: { ...instanceInclude, media: { orderBy: { serverTimestamp: 'desc' }, take: 1 } },
            orderBy: [{ dueDate: 'desc' }, { instanceId: 'asc' }],
        });

        const views = await TaskInstanceRepository.toViews(instances);

        return views.map(({ media, ...rest }) => ({ ...rest, latest_photo: media[0] ?? null }));
    }

    /**
     * One person's record of the tasks due from `from` to `to`, newest first (see TaskRecordView).
     * A stopped routine's missed days still count; a one-off called off before it was done doesn't.
     */
    static async getTaskRecord(userId: number, from: Date, to: Date): Promise<TaskRecordView[]> {
        const instances = await db.taskInstance.findMany({
            where: {
                dueDate: { gte: from, lte: to },
                AND: [
                    { OR: [{ assignedTo: userId }, { assignedTo: null, completedBy: userId }] },
                    { OR: [{ status: { not: TaskStatus.pending } }, { task: { active: true } }, { task: { isRecurring: true } }] },
                ],
            },
            select: {
                instanceId: true,
                taskId: true,
                dueDate: true,
                status: true,
                completedAt: true,
                task: {
                    select: {
                        title: true,
                        titleAr: true,
                        branchId: true,
                        isRecurring: true,
                        origin: true,
                        branch: { select: { name: true, nameAr: true } },
                    },
                },
                media: { select: { mediaId: true }, orderBy: { serverTimestamp: 'desc' }, take: 1 },
            },
            orderBy: [{ dueDate: 'desc' }, { instanceId: 'asc' }],
        });

        return instances.map(({ task, ...instance }) => ({
            instanceId: instance.instanceId,
            taskId: instance.taskId,
            title: task.title,
            titleAr: task.titleAr,
            branchId: task.branchId,
            branchName: task.branch.name,
            branchNameAr: task.branch.nameAr,
            dueDate: toDateOnlyString(instance.dueDate),
            status: instance.status,
            completedAt: instance.completedAt?.toISOString() ?? null,
            recurring: task.isRecurring,
            selfReported: task.origin === 'self',
            photoMediaId: instance.media[0]?.mediaId ?? null,
        }));
    }

    static async getTaskInstanceById(instanceId: number): Promise<TaskInstanceDetailView | null> {
        const instance = await db.taskInstance.findUnique({
            where: { instanceId },
            include: instanceInclude,
        });

        return instance ? TaskInstanceRepository.toDetailView(instance) : null;
    }

    /** Minimal read used by the service to decide permission and status before a write. */
    static async getInstanceForWrite(instanceId: number) {
        return db.taskInstance.findUnique({
            where: { instanceId },
            select: {
                instanceId: true,
                status: true,
                completedBy: true,
                assignedTo: true,
                task: {
                    select: {
                        taskId: true,
                        branchId: true,
                        assignedRoleId: true,
                        active: true,
                    },
                },
            },
        });
    }

    /**
     * Records a completion: the media row and the status change land together or not at all.
     *
     * The status change is conditional on the row still being pending. The service checked that
     * a moment ago, but two requests can both pass that check; only one can win this write, and
     * the loser's transaction rolls back (taking its media row with it) with a 409-mapped error.
     */
    static async completeInstance(params: {
        instanceId: number;
        completedBy: number;
        filePath: string;
        completedAt: Date;
    }): Promise<TaskInstanceDetailView> {
        const { instanceId, completedBy, filePath, completedAt } = params;

        const instance = await db.$transaction(async (tx) => {
            const claimed = await tx.taskInstance.updateMany({
                where: { instanceId, status: TaskStatus.pending },
                data: { status: TaskStatus.completed, completedBy, completedAt },
            });

            if (claimed.count === 0) {
                throw await TaskInstanceRepository.lostRace(tx, instanceId, TaskStatus.completed);
            }

            await tx.media.create({
                data: {
                    taskInstanceId: instanceId,
                    filePath,
                    uploadedBy: completedBy,
                    serverTimestamp: completedAt,
                },
            });

            return tx.taskInstance.findUniqueOrThrow({
                where: { instanceId },
                include: instanceInclude,
            });
        });

        return TaskInstanceRepository.toDetailView(instance);
    }

    /** Conditional on `completed` for the same reason as completeInstance: approve racing decline, or a double click, must not both land. */
    static async reviewInstance(params: {
        instanceId: number;
        decision: typeof TaskStatus.verified | typeof TaskStatus.rejected;
        reviewedBy: number;
        reviewedAt: Date;
    }): Promise<TaskInstanceDetailView> {
        const { instanceId, decision, reviewedBy, reviewedAt } = params;

        const instance = await db.$transaction(async (tx) => {
            const claimed = await tx.taskInstance.updateMany({
                where: { instanceId, status: TaskStatus.completed },
                data: { status: decision, reviewedBy, reviewedAt },
            });

            if (claimed.count === 0) {
                throw await TaskInstanceRepository.lostRace(tx, instanceId, decision);
            }

            return tx.taskInstance.findUniqueOrThrow({
                where: { instanceId },
                include: instanceInclude,
            });
        });

        return TaskInstanceRepository.toDetailView(instance);
    }

    /** The error for a conditional write that matched nothing: someone else changed the status first, so report what it is now. */
    private static async lostRace(
        tx: Prisma.TransactionClient,
        instanceId: number,
        attempted: TaskStatus,
    ): Promise<InvalidStatusTransitionError> {
        const current = await tx.taskInstance.findUnique({ where: { instanceId }, select: { status: true } });

        return new InvalidStatusTransitionError(current?.status ?? TaskStatus.pending, attempted);
    }

    /**
     * Inserts one instance per date, skipping ones that already exist (ON CONFLICT DO NOTHING on
     * UNIQUE (task_id, due_date)) — what makes the top-up job idempotent across reruns. Returns
     * how many rows were new.
     */
    static async createInstances(
        { taskId, assignedTo }: { taskId: number; assignedTo: number | null },
        dueDates: Date[],
        client: Prisma.TransactionClient = db,
    ): Promise<number> {
        if (dueDates.length === 0) {
            return 0;
        }

        const result = await client.taskInstance.createMany({
            data: dueDates.map((dueDate) => ({ taskId, assignedTo, dueDate })),
            skipDuplicates: true,
        });

        return result.count;
    }

    /**
     * Hands a reassigned task's outstanding work to its new target. A recurring task's copies from
     * before `today` are misses that stay with whoever they were for; a one-off moves whatever its
     * due date, since it can still be done.
     */
    static async reassignPendingInstances(
        { taskId, isRecurring, assignedTo }: { taskId: number; isRecurring: boolean; assignedTo: number | null },
        today: Date,
        client: Prisma.TransactionClient = db,
    ): Promise<void> {
        await client.taskInstance.updateMany({
            where: { taskId, status: TaskStatus.pending, ...(isRecurring ? { dueDate: { gte: today } } : {}) },
            data: { assignedTo },
        });
    }

    /**
     * Removes pending instances of deactivated *recurring* tasks — cancelled work the per-task
     * diff never visits (inactive tasks are absent from getActiveRecurringTasks). Pending-only, so
     * nothing with a photo, completer or review decision is touched. Recurring-only is load-bearing:
     * deleting is safe because the insert pass regenerates the window on reactivation, but a
     * one-off's single instance is never recreated, so deleting it would strand the task with none.
     * One-off cancellation instead relies on the inactive-gated read filter and completion guard.
     * Rows before `from` were missed before the task was stopped, and stay as that record.
     * Returns how many rows were removed.
     */
    static async deleteCancelledPendingInstances(from: Date): Promise<number> {
        const result = await db.taskInstance.deleteMany({
            where: {
                status: TaskStatus.pending,
                dueDate: { gte: from },
                task: { isRecurring: true, active: false },
            },
        });

        return result.count;
    }

    /**
     * The task's own pending instances from `from` onwards, for the reconcile diff. Bounded there
     * deliberately: rows before `from` are overdue work-not-done, and the diff must never be able
     * to delete that record.
     */
    static async getPendingInstancesFrom(
        taskId: number,
        from: Date,
    ): Promise<{ instanceId: number; dueDate: Date }[]> {
        return db.taskInstance.findMany({
            where: { taskId, status: TaskStatus.pending, dueDate: { gte: from } },
            select: { instanceId: true, dueDate: true },
            orderBy: { dueDate: 'asc' },
        });
    }

    /**
     * Deletes the given instances, re-asserting `pending` at delete time: a completion landing
     * between the diff's read and this write would otherwise lose its photo.
     */
    static async deletePendingInstancesByIds(instanceIds: number[]): Promise<number> {
        if (instanceIds.length === 0) {
            return 0;
        }

        const result = await db.taskInstance.deleteMany({
            where: { instanceId: { in: instanceIds }, status: TaskStatus.pending },
        });

        return result.count;
    }

    private static buildWhere(filters: TaskInstanceFilters): Prisma.TaskInstanceWhereInput {
        const { branchId, dueDate, dueFrom, dueTo, completedFrom, status, assignedToUser } = filters;

        const task: Prisma.TaskWhereInput = {};

        if (branchId !== undefined) {
            task.branchId = branchId;
        }

        // the role arms filter on the instance as well as the task, so the OR sits on the instance
        const assignment: Prisma.TaskInstanceWhereInput[] = assignedToUser
            ? [{
                OR: [
                    { assignedTo: assignedToUser.userId },
                    ...assignedToUser.roles.map(({ roleId, since }) => ({
                        // a day that was one person's stays theirs after the task moves to a role
                        assignedTo: null,
                        task: { assignedRoleId: roleId, branchId: { in: assignedToUser.branchIds } },
                        // what splitMissed (lib/staff-home.ts) calls missed, from before this role was theirs
                        NOT: { status: TaskStatus.pending, dueDate: { lt: since }, task: { recurrence: { not: null } } },
                    })),
                ],
            }]
            : [];

        return {
            dueDate: dueDate ?? (dueFrom !== undefined || dueTo !== undefined
                ? { gte: dueFrom, lte: dueTo }
                : undefined),
            completedAt: completedFrom !== undefined ? { gte: completedFrom } : undefined,
            status,
            ...(Object.keys(task).length > 0 ? { task } : {}),
            ...(assignment.length > 0 ? { AND: assignment } : {}),
            // A deactivated task's outstanding work is cancelled, so its pending instances drop
            // out of the list. Anything already completed stays: the photo and the sign-off are
            // the record of work that did happen, and a flag flipped today cannot unmake that.
            OR: [
                { status: { not: TaskStatus.pending } },
                { task: { active: true } },
            ],
        };
    }

    /** Maps a batch with one off-path folder query for all of it, not one per row. */
    private static async toViews(instances: InstanceWithJoins[]): Promise<TaskInstanceDetailView[]> {
        const foldersOff = await offPathFoldersOf(instances.map((instance) => instance.task));

        return instances.map((instance) => TaskInstanceRepository.toView(instance, foldersOff));
    }

    private static async toDetailView(instance: InstanceWithJoins): Promise<TaskInstanceDetailView> {
        const [view] = await TaskInstanceRepository.toViews([instance]);
        return view;
    }

    private static toView(instance: InstanceWithJoins, foldersOff: ReadonlySet<number>): TaskInstanceDetailView {
        return {
            instance_id: instance.instanceId,
            task_id: instance.taskId,
            due_date: toDateOnlyString(instance.dueDate),
            status: instance.status,
            completed_by: instance.completedBy,
            completed_by_name: instance.completer?.name ?? null,
            completed_at: instance.completedAt,
            reviewed_by: instance.reviewedBy,
            reviewed_by_name: instance.reviewer?.name ?? null,
            reviewed_at: instance.reviewedAt,
            task: {
                task_id: instance.task.taskId,
                title: instance.task.title,
                title_ar: instance.task.titleAr,
                description: instance.task.description,
                description_ar: instance.task.descriptionAr,
                branch_id: instance.task.branchId,
                branch_name: instance.task.branch.name,
                branch_name_ar: instance.task.branch.nameAr,
                assigned_to: instance.task.assignedTo,
                assigned_role_id: instance.task.assignedRoleId,
                recurrence: instance.task.recurrence,
                reference: toReferenceView(instance.task, foldersOff),
            },
            assignee: toAssigneeView(instance.assignee),
            media: instance.media.map((media) => ({
                media_id: media.mediaId,
                file_path: media.filePath,
                uploaded_by: media.uploadedBy,
                server_timestamp: media.serverTimestamp,
            })),
        };
    }
}
