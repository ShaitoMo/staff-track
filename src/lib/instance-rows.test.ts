import { buildInstanceRows, daysAgoDateString, parseDateParam, todayDateString } from '@/lib/instance-rows';
import type { TaskInstanceListView } from '@/types/task-instance';
import type { TaskAssigneeView, TaskReferenceView } from '@/types/task';

function instance(overrides: {
    id: number;
    title?: string;
    description?: string | null;
    branch?: string;
    assignee?: TaskAssigneeView | null;
    reference?: TaskReferenceView | null;
    roleId?: number | null;
    recurrence?: string | null;
    status?: TaskInstanceListView['status'];
    completedBy?: { id: number; name: string } | null;
    completedAt?: string | null;
    photoId?: number | null;
    reviewedBy?: { name: string } | null;
    reviewedAt?: string | null;
}): TaskInstanceListView {
    return {
        instance_id: overrides.id,
        task_id: overrides.id,
        due_date: '2026-10-01',
        status: overrides.status ?? 'pending',
        completed_by: overrides.completedBy?.id ?? null,
        completed_by_name: overrides.completedBy?.name ?? null,
        completed_at: (overrides.completedAt ?? null) as unknown as Date | null,
        reviewed_by: overrides.reviewedBy ? 9 : null,
        reviewed_by_name: overrides.reviewedBy?.name ?? null,
        reviewed_at: (overrides.reviewedAt ?? null) as unknown as Date | null,
        latest_photo: overrides.photoId
            ? { media_id: overrides.photoId, file_path: '/uploads/x.jpg', uploaded_by: 1, server_timestamp: new Date() }
            : null,
        assignee: overrides.assignee ?? null,
        task: {
            task_id: overrides.id,
            title: overrides.title ?? 'Task',
            title_ar: null,
            description: overrides.description ?? null,
            description_ar: null,
            branch_id: 1,
            branch_name: overrides.branch ?? 'Main',
            branch_name_ar: null,
            assigned_to: overrides.assignee?.user_id ?? null,
            assigned_role_id: overrides.roleId ?? null,
            recurrence: overrides.recurrence ?? null,
            reference: overrides.reference ?? null,
        },
    };
}

const roles = [{ roleId: 3, name: 'cashier', nameAr: null }];

describe('todayDateString', () => {
    it('uses the Beirut calendar day, not the UTC one', () => {
        // 22:30 UTC on 30 Sep is already 1 Oct in Beirut (UTC+3 in summer)
        expect(todayDateString(new Date('2026-09-30T22:30:00Z'))).toBe('2026-10-01');
    });
});

describe('daysAgoDateString', () => {
    it('counts back on the Beirut calendar', () => {
        expect(daysAgoDateString(7, new Date('2026-10-08T10:00:00Z'))).toBe('2026-10-01');
    });
});

describe('parseDateParam', () => {
    const now = new Date('2026-09-30T10:00:00Z');

    it('keeps a real date', () => {
        expect(parseDateParam('2026-10-05', now)).toBe('2026-10-05');
    });

    it.each([undefined, '', 'garbage', '2026-02-31', '10/05/2026'])('falls back to today for %p', (value) => {
        expect(parseDateParam(value, now)).toBe('2026-09-30');
    });
});

describe('buildInstanceRows', () => {
    it('shows the named assignee', () => {
        const [row] = buildInstanceRows([instance({ id: 1, assignee: { user_id: 5, name: 'Bob', active: true } })], roles, 1);
        expect(row.assignee).toBe('Bob');
    });

    it('shows the pooled role when nobody is named', () => {
        const [row] = buildInstanceRows([instance({ id: 1, roleId: 3 })], roles, 1);
        expect(row.assignee).toBe('cashier');
    });

    it('falls back to the role id when the role is unknown', () => {
        const [row] = buildInstanceRows([instance({ id: 1, roleId: 99 })], roles, 1);
        expect(row.assignee).toBe('#99');
    });

    it('says Unassigned when there is neither', () => {
        const [row] = buildInstanceRows([instance({ id: 1 })], roles, 1);
        expect(row.assignee).toBe('Unassigned');
    });

    it('flags a deactivated named assignee as inactive', () => {
        const [active, inactive] = buildInstanceRows([
            instance({ id: 1, title: 'A', assignee: { user_id: 5, name: 'Bob', active: true } }),
            instance({ id: 2, title: 'B', assignee: { user_id: 6, name: 'Sam', active: false } }),
        ], roles, 1);

        expect(active.assigneeInactive).toBe(false);
        expect(inactive.assigneeInactive).toBe(true);
    });

    it('never flags a role-targeted task', () => {
        const [row] = buildInstanceRows([instance({ id: 1, roleId: 3 })], roles, 1);
        expect(row.assigneeInactive).toBe(false);
    });

    it("shows an Arabic viewer the Arabic title, description, role and reference", () => {
        const source = instance({
            id: 1, title: 'Wipe shelf 4', description: 'Top to bottom', roleId: 3,
            reference: { branch_section_id: 4, folder_id: null, name: 'Bakery', name_ar: 'المخبز', active: true },
        });
        const task = { ...source.task, branch_name_ar: 'الرئيسي', title_ar: 'مسح الرف 4', description_ar: 'من الأعلى إلى الأسفل' };

        const [row] = buildInstanceRows([{ ...source, task }], roles, 1, undefined, 'ar');

        expect(row).toMatchObject({
            title: 'مسح الرف 4', description: 'من الأعلى إلى الأسفل', assignee: 'كاشير', referenceName: 'المخبز', branchName: 'الرئيسي',
        });
    });

    it('flags an inactive shelf-guide reference, and only that', () => {
        const reference = (active: boolean): TaskReferenceView =>
            ({ branch_section_id: 4, folder_id: 9, name: 'Dairy fridge › Top shelf', name_ar: 'براد الألبان والأجبان › الرف العلوي', active });

        const [on, off, none] = buildInstanceRows([
            instance({ id: 1, title: 'A', reference: reference(true) }),
            instance({ id: 2, title: 'B', reference: reference(false) }),
            instance({ id: 3, title: 'C' }),
        ], roles, 1);

        expect([on.referenceInactive, off.referenceInactive, none.referenceInactive]).toEqual([false, true, false]);
    });

    it('sorts by branch then title without mutating the input', () => {
        const input = [
            instance({ id: 1, branch: 'North', title: 'B' }),
            instance({ id: 2, branch: 'Main', title: 'Z' }),
            instance({ id: 3, branch: 'Main', title: 'A' }),
        ];

        expect(buildInstanceRows(input, roles, 1).map((row) => row.instanceId)).toEqual([3, 2, 1]);
        expect(input.map((i) => i.instance_id)).toEqual([1, 2, 3]);
    });

    describe('review fields', () => {
        const completed = (completedById: number) =>
            instance({ id: 1, status: 'completed', completedBy: { id: completedById, name: 'Bob' }, photoId: 40 });

        it('offers review on work completed by someone else', () => {
            const [row] = buildInstanceRows([completed(5)], roles, 1);
            expect(row.canReview).toBe(true);
        });

        it("does not offer review on the viewer's own completion", () => {
            const [row] = buildInstanceRows([completed(1)], roles, 1);
            expect(row.canReview).toBe(false);
        });

        it.each(['pending', 'verified', 'rejected'] as const)('does not offer review on a %s instance', (status) => {
            const [row] = buildInstanceRows([instance({ id: 1, status, completedBy: { id: 5, name: 'Bob' } })], roles, 1);
            expect(row.canReview).toBe(false);
        });

        it('carries the completer name and the photo id', () => {
            const [row] = buildInstanceRows([completed(5)], roles, 1);
            expect(row.completedByName).toBe('Bob');
            expect(row.photoMediaId).toBe(40);
        });

        it('has neither before anyone completes it', () => {
            const [row] = buildInstanceRows([instance({ id: 1 })], roles, 1);
            expect(row.completedByName).toBeNull();
            expect(row.photoMediaId).toBeNull();
        });
    });

    describe('detail fields', () => {
        it('describes a one-off task with no recurrence', () => {
            const [row] = buildInstanceRows([instance({ id: 1 })], roles, 1);
            expect(row.schedule).toBe('One-off');
        });

        it('describes a recurring task by its rule', () => {
            const [row] = buildInstanceRows([instance({ id: 1, recurrence: 'weekly:mon,wed' })], roles, 1);
            expect(row.schedule).toBe('Weekly: Mon, Wed');
        });

        it('carries the task description through', () => {
            const [row] = buildInstanceRows([instance({ id: 1, description: 'Wipe the counters' })], roles, 1);
            expect(row.description).toBe('Wipe the counters');
        });

        it('reduces completed/reviewed timestamps to their calendar day', () => {
            const [row] = buildInstanceRows(
                [instance({
                    id: 1,
                    completedBy: { id: 5, name: 'Bob' },
                    completedAt: '2026-09-26T14:00:00.000Z',
                    reviewedBy: { name: 'Alice' },
                    reviewedAt: '2026-09-27T09:30:00.000Z',
                })],
                roles,
                1,
            );

            expect(row.completedDate).toBe('2026-09-26');
            expect(row.reviewedByName).toBe('Alice');
            expect(row.reviewedDate).toBe('2026-09-27');
        });

        it('has no reviewer before anyone reviews it', () => {
            const [row] = buildInstanceRows([instance({ id: 1 })], roles, 1);
            expect(row.reviewedByName).toBeNull();
            expect(row.reviewedDate).toBeNull();
        });
    });
});
