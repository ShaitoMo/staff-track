import { Prisma, TaskStatus } from '@prisma/client';

// The module builds a PrismaPg adapter at import time; the tests below never reach the database,
// so an empty stand-in keeps the suite from needing DATABASE_URL.
jest.mock('@/lib/db', () => ({ db: {} }));

import { db } from '@/lib/db';
import { InvalidStatusTransitionError } from '@/exceptions/invalid-status-transition-error';
import { TaskInstanceRepository, TaskInstanceFilters } from '@/repository/task-instance-repository';

/** `buildWhere` is private; element access is the standard way to reach it without widening the API. */
const buildWhere = (filters: TaskInstanceFilters = {}): Prisma.TaskInstanceWhereInput =>
    TaskInstanceRepository['buildWhere'](filters);

/** The OR over who the instance is for: personal, or one arm per role the person holds. */
const assignmentArms = (where: Prisma.TaskInstanceWhereInput): Prisma.TaskInstanceWhereInput[] =>
    ((where.AND as Prisma.TaskInstanceWhereInput[])[0].OR) as Prisma.TaskInstanceWhereInput[];

const SINCE = new Date('2026-12-01T00:00:00Z');

/** A repeating task's copies left pending before this day: the Missed list from before they held the role. */
const missedBefore = (since: Date) => ({
    NOT: { status: TaskStatus.pending, dueDate: { lt: since }, task: { recurrence: { not: null } } },
});

/** What every list query carries: cancelled work is hidden, finished work is not. */
const CANCELLATION_OR = [
    { status: { not: TaskStatus.pending } },
    { task: { active: true } },
];

describe('buildWhere — cancellation', () => {
    it('hides pending instances of inactive tasks on an unfiltered query', () => {
        expect(buildWhere().OR).toEqual(CANCELLATION_OR);
    });

    it('applies the same rule whatever else is being filtered on', () => {
        const filters: TaskInstanceFilters[] = [
            { branchId: 1 },
            { status: TaskStatus.completed },
            { dueDate: new Date('2026-08-13T00:00:00Z') },
            { assignedToUser: { userId: 7, roles: [{ roleId: 2, since: SINCE }], branchIds: [1] } },
        ];

        for (const filter of filters) {
            expect(buildWhere(filter).OR).toEqual(CANCELLATION_OR);
        }
    });

    it('keeps completed, verified and rejected history reachable', () => {
        // the first arm is what spares them: only `pending` is ever conditional on task.active
        const [historyArm] = buildWhere().OR as Prisma.TaskInstanceWhereInput[];

        expect(historyArm).toEqual({ status: { not: TaskStatus.pending } });
    });

    it('does not collide with the assignment OR, which sits in its own AND', () => {
        const where = buildWhere({ assignedToUser: { userId: 7, roles: [{ roleId: 2, since: SINCE }], branchIds: [1, 4] } });

        // two separate ORs, ANDed: the cancellation rule, and who the instance is for
        expect(where.OR).toEqual(CANCELLATION_OR);
        expect(assignmentArms(where)).toEqual([
            { assignedTo: 7 },
            { assignedTo: null, task: { assignedRoleId: 2, branchId: { in: [1, 4] } }, ...missedBefore(SINCE) },
        ]);
    });
});

describe('buildWhere — filters', () => {
    it('omits the task relation filter entirely when nothing constrains the task', () => {
        expect(buildWhere({ status: TaskStatus.pending }).task).toBeUndefined();
    });

    it('passes dueDate and status straight through', () => {
        const dueDate = new Date('2026-08-13T00:00:00Z');
        const where = buildWhere({ dueDate, status: TaskStatus.pending });

        expect(where.dueDate).toBe(dueDate);
        expect(where.status).toBe(TaskStatus.pending);
    });

    it('leaves dueDate and status unset when not supplied, so they do not narrow the query', () => {
        const where = buildWhere({ branchId: 1 });

        expect(where.dueDate).toBeUndefined();
        expect(where.status).toBeUndefined();
    });

    it('bounds completion time from below, independent of the due date', () => {
        const completedFrom = new Date('2026-08-06T00:00:00Z');
        const where = buildWhere({ completedFrom });

        expect(where.completedAt).toEqual({ gte: completedFrom });
        expect(where.dueDate).toBeUndefined();
    });

    it('leaves completedAt unset when completedFrom is not supplied', () => {
        expect(buildWhere({ branchId: 1 }).completedAt).toBeUndefined();
    });

    it('scopes to a branch', () => {
        expect(buildWhere({ branchId: 3 }).task).toEqual({ branchId: 3 });
    });

    it('reads a role assignment as role-plus-branch, never role alone', () => {
        const where = buildWhere({ assignedToUser: { userId: 7, roles: [{ roleId: 2, since: SINCE }], branchIds: [1, 4] } });
        const [, roleArm] = assignmentArms(where);

        // a role-targeted task only reaches people who work at that task's branch
        expect(roleArm.task).toEqual({ assignedRoleId: 2, branchId: { in: [1, 4] } });
    });

    it("leaves out a repeating task's copies missed before the person got that role", () => {
        const cleanerSince = new Date('2026-12-15T00:00:00Z');
        const where = buildWhere({
            assignedToUser: {
                userId: 7,
                roles: [{ roleId: 2, since: SINCE }, { roleId: 5, since: cleanerSince }],
                branchIds: [1],
            },
        });
        const [, cashierArm, cleanerArm] = assignmentArms(where);

        // each role keeps its own start day: a newer role doesn't pull in its older missed work
        expect(cashierArm.NOT).toEqual(missedBefore(SINCE).NOT);
        expect(cleanerArm).toEqual({ assignedTo: null, task: { assignedRoleId: 5, branchId: { in: [1] } }, ...missedBefore(cleanerSince) });
    });

    it('keeps overdue one-off work and finished work from before the role, so neither loses its last owner', () => {
        const [, roleArm] = assignmentArms(
            buildWhere({ assignedToUser: { userId: 7, roles: [{ roleId: 2, since: SINCE }], branchIds: [1] } }),
        );

        // only pending copies of repeating tasks are cut: a one-off (recurrence null) still due, and
        // anything completed or reviewed under an earlier spell of the role, stay on the list
        expect(roleArm.dueDate).toBeUndefined();
        expect(roleArm.NOT).toEqual({
            status: TaskStatus.pending,
            dueDate: { lt: SINCE },
            task: { recurrence: { not: null } },
        });
    });

    it('gives a user attached to no branch an empty branch list rather than an open one', () => {
        const where = buildWhere({ assignedToUser: { userId: 7, roles: [{ roleId: 2, since: SINCE }], branchIds: [] } });
        const [, roleArm] = assignmentArms(where);

        expect(roleArm.task).toEqual({ assignedRoleId: 2, branchId: { in: [] } });
    });

    it('combines a branch scope and an assignment scope under one task filter', () => {
        const where = buildWhere({
            branchId: 3,
            assignedToUser: { userId: 7, roles: [{ roleId: 2, since: SINCE }], branchIds: [3] },
        });

        expect(where.task).toEqual({ branchId: 3 });
        expect(assignmentArms(where)).toEqual([
            { assignedTo: 7 },
            { assignedTo: null, task: { assignedRoleId: 2, branchId: { in: [3] } }, ...missedBefore(SINCE) },
        ]);
    });
});

describe('completeInstance and reviewInstance — conditional writes', () => {
    /** A transaction client whose conditional update matches `matched` rows. */
    function fakeTransaction(matched: number, currentStatus: TaskStatus = TaskStatus.completed) {
        const tx = {
            taskInstance: {
                updateMany: jest.fn().mockResolvedValue({ count: matched }),
                findUnique: jest.fn().mockResolvedValue({ status: currentStatus }),
                findUniqueOrThrow: jest.fn().mockResolvedValue({
                    instanceId: 1,
                    taskId: 1,
                    dueDate: new Date('2026-10-01T00:00:00Z'),
                    status: TaskStatus.completed,
                    completedBy: 5,
                    completedAt: null,
                    reviewedBy: null,
                    reviewedAt: null,
                    completer: { name: 'Bob' },
                    reviewer: null,
                    assignee: { userId: 5, name: 'Bob', isActive: true },
                    media: [],
                    task: {
                        taskId: 1, title: 'T', description: null, branchId: 1, assignedTo: null,
                        assignedRoleId: 3, recurrence: null, branch: { name: 'Main', nameAr: null }, assignee: { userId: 8, name: 'Sara', isActive: true },
                        branchSectionId: null, guideFolderId: null, branchSection: null, guideFolder: null,
                    },
                }),
            },
            media: { create: jest.fn() },
        };

        (db as unknown as { $transaction: unknown }).$transaction = jest.fn(
            async (run: (client: typeof tx) => unknown) => run(tx),
        );

        return tx;
    }

    const complete = () =>
        TaskInstanceRepository.completeInstance({
            instanceId: 1, completedBy: 5, filePath: '/uploads/x.jpg', completedAt: new Date(),
        });

    const review = () =>
        TaskInstanceRepository.reviewInstance({
            instanceId: 1, decision: TaskStatus.verified, reviewedBy: 9, reviewedAt: new Date(),
        });

    it('completes a pending instance, writing the media row and returning the completer name', async () => {
        const tx = fakeTransaction(1);

        const view = await complete();

        expect(tx.taskInstance.updateMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: { instanceId: 1, status: TaskStatus.pending } }),
        );
        expect(tx.media.create).toHaveBeenCalledTimes(1);
        expect(view.completed_by_name).toBe('Bob');
    });

    it('names who that day was assigned to, not who the task has moved to since', async () => {
        fakeTransaction(1);

        expect((await complete()).assignee).toEqual({ user_id: 5, name: 'Bob', active: true });
    });

    it('refuses a completion that lost the race, and writes no media row', async () => {
        const tx = fakeTransaction(0, TaskStatus.completed);

        await expect(complete()).rejects.toThrow(InvalidStatusTransitionError);
        expect(tx.media.create).not.toHaveBeenCalled();
    });

    it('reviews only a completed instance', async () => {
        const tx = fakeTransaction(1);

        await review();

        expect(tx.taskInstance.updateMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: { instanceId: 1, status: TaskStatus.completed } }),
        );
    });

    it('refuses a review that lost the race, reporting the status it found', async () => {
        fakeTransaction(0, TaskStatus.rejected);

        await expect(review()).rejects.toMatchObject({
            name: 'InvalidStatusTransitionError',
            from: TaskStatus.rejected,
            to: TaskStatus.verified,
        });
    });
});

describe('history of a reassigned or stopped task', () => {
    const TODAY = new Date('2026-12-29T00:00:00Z');
    const updateMany = jest.fn();
    const deleteMany = jest.fn();

    beforeEach(() => {
        updateMany.mockReset().mockResolvedValue({ count: 0 });
        deleteMany.mockReset().mockResolvedValue({ count: 0 });
        (db as unknown as { taskInstance: unknown }).taskInstance = { updateMany, deleteMany };
    });

    it("moves only a repeating task's unfinished copies from today on, so past misses stay put", async () => {
        await TaskInstanceRepository.reassignPendingInstances({ taskId: 1, isRecurring: true, assignedTo: 9 }, TODAY);

        expect(updateMany).toHaveBeenCalledWith({
            where: { taskId: 1, status: TaskStatus.pending, dueDate: { gte: TODAY } },
            data: { assignedTo: 9 },
        });
    });

    it('moves an unfinished one-off whatever its due date, since it can still be done', async () => {
        await TaskInstanceRepository.reassignPendingInstances({ taskId: 1, isRecurring: false, assignedTo: 9 }, TODAY);

        expect(updateMany).toHaveBeenCalledWith({
            where: { taskId: 1, status: TaskStatus.pending },
            data: { assignedTo: 9 },
        });
    });

    it("keeps a stopped task's past misses, deleting only copies due from today on", async () => {
        await TaskInstanceRepository.deleteCancelledPendingInstances(TODAY);

        expect(deleteMany).toHaveBeenCalledWith({
            where: { status: TaskStatus.pending, dueDate: { gte: TODAY }, task: { isRecurring: true, active: false } },
        });
    });
});

describe("getTaskRecord — whose tasks count", () => {
    const from = new Date('2026-12-01T00:00:00Z');
    const to = new Date('2026-12-31T00:00:00Z');

    it("asks for the person's own days, stopped repeating tasks included, plus role work they did", async () => {
        const findMany = jest.fn().mockResolvedValue([]);
        (db as unknown as { taskInstance: unknown }).taskInstance = { findMany };

        await TaskInstanceRepository.getTaskRecord(7, from, to);

        expect(findMany.mock.calls[0][0].where).toEqual({
            dueDate: { gte: from, lte: to },
            AND: [
                { OR: [{ assignedTo: 7 }, { assignedTo: null, completedBy: 7 }] },
                // a one-off called off before it was done isn't a miss; a stopped routine's past days are
                { OR: [{ status: { not: TaskStatus.pending } }, { task: { active: true } }, { task: { isRecurring: true } }] },
            ],
        });
    });
});
