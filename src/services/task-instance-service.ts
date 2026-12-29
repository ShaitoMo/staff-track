import {
    TaskInstanceRepository,
    TaskInstanceFilters,
    AssignedToUserFilter,
} from '@/repository/task-instance-repository';
import { TaskRecordView } from '@/types/task-record';
import { UserRepository } from '@/repository/user-repository';
import { UserBranchRepository } from '@/repository/user-branch-repository';
import { createPhotoUploadUrl, deletePhoto, verifyUploadedPhoto } from '@/lib/storage';
import { assertTransition } from '@/lib/task-status';
import { machineDayOf } from '@/lib/machine-time';
import { MANAGER_ROLE, OWNER_ROLE } from '@/lib/rbac';
import {
    TaskInstanceDetailView,
    TaskInstanceFiltersInput,
    TaskInstanceListView,
    UserTaskInstanceFiltersInput,
} from '@/types/task-instance';
import { TaskInstanceNotFoundError } from '@/exceptions/task-instance-not-found-error';
import { NotAssignedToTaskError, NotBranchManagerError, SelfReviewError } from '@/exceptions/forbidden-error';
import { InactiveTaskError } from '@/exceptions/inactive-task-error';
import { InvalidStatusTransitionError } from '@/exceptions/invalid-status-transition-error';
import { UserNotFoundError } from '@/exceptions/user-not-found-error';

type InstanceForWrite = NonNullable<
    Awaited<ReturnType<typeof TaskInstanceRepository.getInstanceForWrite>>
>;

export class TaskInstanceService {
    static async getTaskInstances(filters: TaskInstanceFiltersInput): Promise<TaskInstanceListView[]> {
        const repositoryFilters: TaskInstanceFilters = {
            branchId: filters.branch_id,
            dueDate: filters.date,
            status: filters.status,
        };

        if (filters.user_id !== undefined) {
            const assignedToUser = await TaskInstanceService.resolveAssignedToUser(filters.user_id);

            // an unknown user is asking about nobody's tasks, not everybody's
            if (!assignedToUser) {
                return [];
            }

            repositoryFilters.assignedToUser = assignedToUser;
        }

        return TaskInstanceRepository.getTaskInstances(repositoryFilters);
    }

    /**
     * GET /users/:userId/tasks — one worker's own list (FR: personal + claimable role tasks).
     *
     * Unlike getTaskInstances' user_id filter, the user comes from the path here, so an unknown
     * one is a 404 rather than a quietly empty list.
     */
    static async getTaskInstancesForUser(
        userId: number,
        filters: UserTaskInstanceFiltersInput,
    ): Promise<TaskInstanceListView[]> {
        const assignedToUser = await TaskInstanceService.resolveAssignedToUser(userId);

        if (!assignedToUser) {
            throw new UserNotFoundError();
        }

        return TaskInstanceRepository.getTaskInstances({
            status: filters.status,
            dueFrom: filters.due_from,
            dueTo: filters.due_to,
            completedFrom: filters.completed_from,
            assignedToUser,
        });
    }

    /** GET /users/:userId/task-record — what one person did and missed among the tasks due in the period. */
    static async getTaskRecord(userId: number, from: Date, to: Date): Promise<TaskRecordView[]> {
        if (!(await UserRepository.getUserById(userId))) {
            throw new UserNotFoundError();
        }

        return TaskInstanceRepository.getTaskRecord(userId, from, to);
    }

    /**
     * The "who is this" half of a task-instance list: null for an unknown user, otherwise the
     * filter that reaches both their personal tasks and their role's tasks at branches they work.
     *
     * A user attached to no branch gets `branchIds: []`, which Prisma's `branchId: { in: [] }`
     * matches against nothing — so role-targeted tasks correctly disappear for them, while a task
     * assigned to them by name (the other arm of buildWhere's OR) is untouched by branchIds and
     * still shows. Intentional: a worker's personal assignments do not depend on being linked to
     * any branch at all.
     */
    private static async resolveAssignedToUser(userId: number): Promise<AssignedToUserFilter | null> {
        const user = await UserRepository.getUserById(userId);

        if (!user) {
            return null;
        }

        const [roleAssignments, branchLinks] = await Promise.all([
            UserRepository.getRoleAssignments(user.userId),
            UserBranchRepository.getUserBranches({ userId: user.userId }),
        ]);

        return {
            userId: user.userId,
            roles: roleAssignments.map(({ roleId, assignedAt }) => ({ roleId, since: machineDayOf(assignedAt) })),
            branchIds: branchLinks.map((link) => link.branchId),
        };
    }

    static async getTaskInstanceById(instanceId: number): Promise<TaskInstanceDetailView | null> {
        return TaskInstanceRepository.getTaskInstanceById(instanceId);
    }

    /**
     * Step one of completion: the same permission and status checks as completeInstance run before
     * an upload URL is handed out, so nobody can put files in the bucket for a task they can't complete.
     */
    static async createPhotoUpload(params: {
        instanceId: number;
        userId: number;
    }): Promise<{ key: string; uploadUrl: string }> {
        const { instanceId, userId } = params;

        const instance = await TaskInstanceService.loadForWrite(instanceId);

        await TaskInstanceService.assertMayComplete(instance, userId);
        assertTransition(instance.status, 'completed');

        return createPhotoUploadUrl(instanceId);
    }

    /**
     * Step two: the photo is already in the bucket under `photoKey`. Permission and status are
     * checked again (they may have changed since the upload URL was issued), then the key is
     * verified to be this instance's and really uploaded. If the database write fails, the
     * object is deleted rather than left orphaned.
     */
    static async completeInstance(params: {
        instanceId: number;
        completedBy: number;
        photoKey: string;
    }): Promise<TaskInstanceDetailView> {
        const { instanceId, completedBy, photoKey } = params;

        const instance = await TaskInstanceService.loadForWrite(instanceId);

        await TaskInstanceService.assertMayComplete(instance, completedBy);
        assertTransition(instance.status, 'completed');

        await verifyUploadedPhoto(photoKey, instanceId);

        try {
            return await TaskInstanceRepository.completeInstance({
                instanceId,
                completedBy,
                filePath: photoKey,
                // the server clock is the only accepted source: neither the request body nor the
                // photo's EXIF data can be trusted to say when the work actually happened
                completedAt: new Date(),
            });
        } catch (error) {
            // the upload already happened; if the DB update fails, don't leave it behind unreferenced.
            // Except on a lost race: a concurrent request with the same key (a retry, a second tab)
            // may be the one that won, and its media row now points at this object.
            if (!(error instanceof InvalidStatusTransitionError)) {
                await deletePhoto(photoKey);
            }
            throw error;
        }
    }

    /**
     * Review is not gated on the task still being active, deliberately. An instance that was
     * already `completed` when its task was deactivated must keep its route to verified or
     * rejected, or the photo sits there forever with nobody able to sign it off.
     */
    static async reviewInstance(params: {
        instanceId: number;
        decision: 'verified' | 'rejected';
        reviewedBy: number;
    }): Promise<TaskInstanceDetailView> {
        const { instanceId, decision, reviewedBy } = params;

        const instance = await TaskInstanceService.loadForWrite(instanceId);

        await TaskInstanceService.assertMayReview(reviewedBy, instance.task.branchId);

        if (instance.completedBy !== null && instance.completedBy === reviewedBy) {
            throw new SelfReviewError();
        }

        assertTransition(instance.status, decision);

        return TaskInstanceRepository.reviewInstance({
            instanceId,
            decision,
            reviewedBy,
            reviewedAt: new Date(),
        });
    }

    /** Reads the instance once and makes 'it exists' true for every check that follows. */
    private static async loadForWrite(instanceId: number): Promise<InstanceForWrite> {
        const instance = await TaskInstanceRepository.getInstanceForWrite(instanceId);

        if (!instance) {
            throw new TaskInstanceNotFoundError();
        }

        return instance;
    }

    /**
     * An instance is for a named person or, through its task, a whole role: person → only they may complete it; role →
     * an active holder at the task's branch may. A deactivated task accepts no completions — the
     * read filter hides its pending instances, but hiding isn't enforcing against a stale id.
     */
    private static async assertMayComplete(
        instance: InstanceForWrite,
        completedBy: number,
    ): Promise<void> {
        const { assignedTo } = instance;
        const { assignedRoleId, branchId, active } = instance.task;

        if (!active) {
            throw new InactiveTaskError();
        }

        if (assignedTo !== null) {
            if (assignedTo !== completedBy) {
                throw new NotAssignedToTaskError();
            }
            return;
        }

        const user = await UserRepository.getUserById(completedBy);

        if (!user || !user.isActive || assignedRoleId === null || !user.roleIds.includes(assignedRoleId)) {
            throw new NotAssignedToTaskError();
        }

        if (!(await TaskInstanceService.worksAtBranch(completedBy, branchId))) {
            throw new NotAssignedToTaskError('You do not work at the branch this task belongs to');
        }
    }

    /** Review requires an active owner (any branch) or manager (their own) — closes TO-BE-REVIEWED.md §1a. */
    private static async assertMayReview(userId: number, branchId: number): Promise<void> {
        const context = await UserRepository.getAuthContext(userId);

        if (!context || !context.isActive) {
            throw new NotBranchManagerError();
        }

        if (context.roleName !== OWNER_ROLE && context.roleName !== MANAGER_ROLE) {
            throw new NotBranchManagerError('Only a manager may review a task instance');
        }

        if (context.roleName !== OWNER_ROLE && !context.branchIds.includes(branchId)) {
            throw new NotBranchManagerError('You are not attached to the branch this task belongs to');
        }
    }

    private static async worksAtBranch(userId: number, branchId: number): Promise<boolean> {
        const links = await UserBranchRepository.getUserBranches({ userId, branchId });
        return links.length > 0;
    }
}
