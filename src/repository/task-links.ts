import { Prisma } from '@prisma/client';
import { GuideFolderRepository } from '@/repository/guide-folder-repository';
import type { TaskAssigneeView, TaskReferenceView } from '@/types/task';

/**
 * Who and what a task points at, selected the same way by the task and task-instance reads so
 * their `assignee` / `reference` shapes, and what `active` means in them, cannot drift apart.
 */
export const taskLinksInclude = {
    assignee: { select: { userId: true, name: true, isActive: true } },
    branchSection: { select: { isActive: true, sectionType: { select: { name: true } } } },
    guideFolder: { select: { name: true } },
} satisfies Prisma.TaskInclude;

/** The same, for a `select` (which, unlike an `include`, must name the scalar ids it needs). */
export const taskLinksSelect = {
    branchSectionId: true,
    guideFolderId: true,
    ...taskLinksInclude,
} satisfies Prisma.TaskSelect;

export type TaskLinksRow = Prisma.TaskGetPayload<{ select: typeof taskLinksSelect }>;

export function toAssigneeView(task: TaskLinksRow): TaskAssigneeView | null {
    if (task.assignee === null) {
        return null;
    }

    return { user_id: task.assignee.userId, name: task.assignee.name, active: task.assignee.isActive };
}

/** `foldersOffPath`: folders that are off themselves or sit below one that is (see offPathFoldersOf). */
export function toReferenceView(task: TaskLinksRow, foldersOffPath: ReadonlySet<number>): TaskReferenceView | null {
    if (task.branchSectionId === null || task.branchSection === null) {
        return null;
    }

    const section = task.branchSection.sectionType.name;
    const folderOff = task.guideFolderId !== null && foldersOffPath.has(task.guideFolderId);

    return {
        branch_section_id: task.branchSectionId,
        folder_id: task.guideFolderId,
        name: task.guideFolder ? `${section} › ${task.guideFolder.name}` : section,
        active: task.branchSection.isActive && !folderOff,
    };
}

/** One query for a whole list: which of these tasks' folders staff can't reach. */
export async function offPathFoldersOf(tasks: TaskLinksRow[]): Promise<Set<number>> {
    const folderIds = [...new Set(tasks.flatMap((task) => task.guideFolderId ?? []))];

    return GuideFolderRepository.folderIdsOffPath(folderIds);
}
