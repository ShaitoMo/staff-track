import { Prisma } from '@prisma/client';
import type { Locale } from '@/i18n/locales';
import { GuideFolderRepository } from '@/repository/guide-folder-repository';
import { localText } from '@/lib/bilingual';
import type { TaskAssigneeView, TaskReferenceView } from '@/types/task';

/** What an `assignee` shows, on a task and on each of its instances. */
export const assigneeSelect = { select: { userId: true, name: true, isActive: true } } satisfies Prisma.UserDefaultArgs;

/**
 * Who and what a task points at, selected the same way by the task and task-instance reads so
 * their `assignee` / `reference` shapes, and what `active` means in them, cannot drift apart.
 */
export const taskLinksInclude = {
    assignee: assigneeSelect,
    branchSection: { select: { isActive: true, sectionType: { select: { name: true, nameAr: true } } } },
    guideFolder: { select: { name: true, nameAr: true } },
} satisfies Prisma.TaskInclude;

/** The same, for a `select` (which, unlike an `include`, must name the scalar ids it needs). */
export const taskLinksSelect = {
    branchSectionId: true,
    guideFolderId: true,
    ...taskLinksInclude,
} satisfies Prisma.TaskSelect;

export type TaskLinksRow = Prisma.TaskGetPayload<{ select: typeof taskLinksSelect }>;

export function toAssigneeView(assignee: TaskLinksRow['assignee']): TaskAssigneeView | null {
    if (assignee === null) {
        return null;
    }

    return { user_id: assignee.userId, name: assignee.name, active: assignee.isActive };
}

/** `foldersOffPath`: folders that are off themselves or sit below one that is (see offPathFoldersOf). */
export function toReferenceView(task: TaskLinksRow, foldersOffPath: ReadonlySet<number>): TaskReferenceView | null {
    if (task.branchSectionId === null || task.branchSection === null) {
        return null;
    }

    // section, then folder: each part resolved on its own, so one missing translation doesn't lose the other
    const parts = [task.branchSection.sectionType, ...(task.guideFolder ? [task.guideFolder] : [])];
    const pathIn = (locale: Locale) => parts.map((part) => localText(part.name, part.nameAr, locale)).join(' › ');
    const folderOff = task.guideFolderId !== null && foldersOffPath.has(task.guideFolderId);

    return {
        branch_section_id: task.branchSectionId,
        folder_id: task.guideFolderId,
        name: pathIn('en'),
        name_ar: pathIn('ar'),
        active: task.branchSection.isActive && !folderOff,
    };
}

/** One query for a whole list: which of these tasks' folders staff can't reach. */
export async function offPathFoldersOf(tasks: TaskLinksRow[]): Promise<Set<number>> {
    const folderIds = [...new Set(tasks.flatMap((task) => task.guideFolderId ?? []))];

    return GuideFolderRepository.folderIdsOffPath(folderIds);
}
