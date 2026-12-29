import { Prisma } from "@prisma/client";
import { CreateTaskInput, Task, TaskView, UpdateTaskInput } from "../types/task";
import { db } from "@/lib/db";
import { TaskInstanceRepository } from "@/repository/task-instance-repository";
import { TaskNotFoundError } from "@/exceptions/task-not-found-error";
import { InvalidTaskAssignmentError } from "@/exceptions/invalid-task-assignment-error";
import { offPathFoldersOf, taskLinksInclude, toAssigneeView, toReferenceView } from "@/repository/task-links";

type TaskWithLinks = Prisma.TaskGetPayload<{ include: typeof taskLinksInclude }>;

export class TasksRepository {
    static async getAllTasks(): Promise<TaskView[]> {
        const tasks = await db.task.findMany({ include: taskLinksInclude });
        return TasksRepository.toViews(tasks);
    }

    /**
     * Creates a task and its instances atomically: a task whose instance insert failed would be
     * invisible to every worker, since workers only ever see instances.
     */
    static async createTask(data: CreateTaskInput, dueDates: Date[]): Promise<Task> {
        try {
            return await db.$transaction(async (tx) => {
                const task = await tx.task.create({
                    data: {
                        title: data.title,
                        titleAr: data.title_ar ?? null,
                        description: data.description ?? null,
                        descriptionAr: data.description_ar ?? null,
                        branchId: data.branch_id,
                        assignedTo: data.assigned_to ?? null,
                        assignedRoleId: data.assigned_role_id ?? null,
                        assignedBy: data.assigned_by,
                        origin: data.origin,
                        isRecurring: data.is_recurring,
                        recurrence: data.recurrence ?? null,
                        branchSectionId: data.branch_section_id ?? null,
                        guideFolderId: data.guide_folder_id ?? null,
                    },
                });

                await TaskInstanceRepository.createInstances(task, dueDates, tx);

                return TasksRepository.toTask(task);
            });
        } catch (error: unknown) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
                throw new InvalidTaskAssignmentError()
            }
            throw error
        }
    }

    /** Recurring tasks the top-up job should keep stocked with instances. */
    static async getActiveRecurringTasks(): Promise<Task[]> {
        const tasks = await db.task.findMany({
            where: { active: true, isRecurring: true, recurrence: { not: null } },
            orderBy: { taskId: 'asc' },
        });

        return tasks.map(TasksRepository.toTask);
    }

    static async getTaskById(taskId: number): Promise<TaskView | null> {
        const task = await db.task.findUnique({
            where: { taskId },
            include: taskLinksInclude,
        });

        if (!task) {
            return null;
        }

        const [view] = await TasksRepository.toViews([task]);
        return view;
    }

    /** `today` is where a reassignment starts: instances due before it keep who they were for. */
    static async updateTask(taskId: number, data: UpdateTaskInput, today: Date): Promise<Task> {
        try {
            return await db.$transaction(async (tx) => {
                const task = await tx.task.update({
                    where: { taskId },
                    data: {
                        title: data.title,
                        titleAr: data.title_ar,
                        description: data.description,
                        descriptionAr: data.description_ar,
                        assignedTo: data.assigned_to,
                        assignedRoleId: data.assigned_role_id,
                        isRecurring: data.is_recurring,
                        recurrence: data.recurrence,
                        active: data.active,
                    },
                });

                if (data.assigned_to !== undefined) {
                    await TaskInstanceRepository.reassignPendingInstances(task, today, tx);
                }

                return TasksRepository.toTask(task);
            });
        } catch (error: unknown) {
            if (error instanceof Prisma.PrismaClientKnownRequestError) {
                if (error.code === 'P2025') {
                    throw new TaskNotFoundError()
                }
                if (error.code === 'P2003') {
                    throw new InvalidTaskAssignmentError()
                }
            }
            throw error
        }
    }

    /** One off-path folder query for the whole batch. */
    private static async toViews(tasks: TaskWithLinks[]): Promise<TaskView[]> {
        const foldersOff = await offPathFoldersOf(tasks);

        return tasks.map((task) => ({
            ...TasksRepository.toTask(task),
            assignee: toAssigneeView(task.assignee),
            reference: toReferenceView(task, foldersOff),
        }));
    }

    private static toTask(task: {
        taskId: number;
        title: string;
        titleAr: string | null;
        description: string | null;
        descriptionAr: string | null;
        branchId: number;
        assignedTo: number | null;
        assignedRoleId: number | null;
        assignedBy: number;
        origin: string;
        isRecurring: boolean;
        recurrence: string | null;
        active: boolean;
        createdAt: Date;
    }): Task {
        return {
            task_id: task.taskId,
            title: task.title,
            title_ar: task.titleAr,
            description: task.description,
            description_ar: task.descriptionAr,
            branch_id: task.branchId,
            assigned_to: task.assignedTo,
            assigned_role_id: task.assignedRoleId,
            assigned_by: task.assignedBy,
            origin: task.origin,
            is_recurring: task.isRecurring,
            recurrence: task.recurrence,
            active: task.active,
            created_at: task.createdAt,
        };
    }
}
