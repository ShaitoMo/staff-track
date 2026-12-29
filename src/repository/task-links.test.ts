// GuideFolderRepository builds a PrismaPg adapter at import time; nothing here reaches the database.
jest.mock('@/lib/db', () => ({ db: {} }));

import { TaskLinksRow, toAssigneeView, toReferenceView } from '@/repository/task-links';

const row = (overrides: Partial<TaskLinksRow> = {}): TaskLinksRow => ({
    branchSectionId: 3,
    guideFolderId: null,
    assignee: { userId: 7, name: 'Rami', isActive: true },
    branchSection: { isActive: true, sectionType: { name: 'Dairy fridge', nameAr: null } },
    guideFolder: null,
    ...overrides,
});

describe('toAssigneeView', () => {
    it('marks an active named assignee active', () => {
        expect(toAssigneeView(row().assignee)).toEqual({ user_id: 7, name: 'Rami', active: true });
    });

    it('marks a deactivated assignee inactive', () => {
        const assignee = { userId: 7, name: 'Rami', isActive: false };

        expect(toAssigneeView(row({ assignee }).assignee)).toEqual({ user_id: 7, name: 'Rami', active: false });
    });

    it('is null for a task aimed at a role', () => {
        expect(toAssigneeView(row({ assignee: null }).assignee)).toBeNull();
    });
});

describe('toReferenceView', () => {
    const noneOff = new Set<number>();

    it('is null when the task points at no shelf-guide level', () => {
        expect(toReferenceView(row({ branchSectionId: null, branchSection: null }), noneOff)).toBeNull();
    });

    it('marks a section root active while the section is on', () => {
        expect(toReferenceView(row(), noneOff)).toEqual({
            branch_section_id: 3,
            folder_id: null,
            name: 'Dairy fridge',
            name_ar: 'براد الألبان والأجبان',
            active: true,
        });
    });

    it('marks a section root inactive once the section is turned off', () => {
        const branchSection = { isActive: false, sectionType: { name: 'Dairy fridge', nameAr: null } };

        expect(toReferenceView(row({ branchSection }), noneOff)?.active).toBe(false);
    });

    it('marks a folder active when nothing on its path is off', () => {
        const folder = row({ guideFolderId: 12, guideFolder: { name: 'Top shelf', nameAr: 'رف الحليب' } });

        expect(toReferenceView(folder, noneOff)).toEqual({
            branch_section_id: 3,
            folder_id: 12,
            name: 'Dairy fridge › Top shelf',
            // the section's comes from the word library, the folder's was typed
            name_ar: 'براد الألبان والأجبان › رف الحليب',
            active: true,
        });
    });

    it('marks a folder inactive when it, or a folder above it, is off', () => {
        // 12 is in the off-path set because its parent folder was turned off, though 12 itself is on
        const folder = row({ guideFolderId: 12, guideFolder: { name: 'Top shelf', nameAr: 'رف الحليب' } });

        expect(toReferenceView(folder, new Set([12]))?.active).toBe(false);
    });

    it('marks a folder inactive when its section is off, even with every folder on', () => {
        const folder = row({
            guideFolderId: 12,
            guideFolder: { name: 'Top shelf', nameAr: 'رف الحليب' },
            branchSection: { isActive: false, sectionType: { name: 'Dairy fridge', nameAr: null } },
        });

        expect(toReferenceView(folder, noneOff)?.active).toBe(false);
    });
});
