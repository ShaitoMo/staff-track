import { buildTaskRows } from '@/lib/task-rows';
import type { TaskAssigneeView, TaskReferenceView, TaskViewWire } from '@/types/task';

function task(overrides: {
    id: number;
    assignee?: TaskAssigneeView | null;
    roleId?: number | null;
    reference?: TaskReferenceView | null;
}): TaskViewWire {
    return {
        task_id: overrides.id,
        title: `Task ${overrides.id}`,
        title_ar: null,
        description: null,
        description_ar: null,
        branch_id: 1,
        assigned_to: overrides.assignee?.user_id ?? null,
        assigned_role_id: overrides.roleId ?? null,
        assigned_by: 1,
        origin: 'assigned',
        is_recurring: false,
        recurrence: null,
        active: true,
        created_at: '2026-11-01T00:00:00.000Z',
        assignee: overrides.assignee ?? null,
        reference: overrides.reference ?? null,
    };
}

const branches = [{ branchId: 1, name: 'Main' }];
const roles = [{ roleId: 3, name: 'cashier', nameAr: null }];
const reference = (active: boolean): TaskReferenceView =>
    ({ branch_section_id: 4, folder_id: 9, name: 'Dairy fridge › Top shelf', name_ar: 'براد الألبان والأجبان › الرف العلوي', active });

describe('buildTaskRows', () => {
    it('names the assignee from the task itself and flags one since deactivated', () => {
        const [on, off] = buildTaskRows([
            task({ id: 1, assignee: { user_id: 5, name: 'Bob', active: true } }),
            task({ id: 2, assignee: { user_id: 6, name: 'Sam', active: false } }),
        ], branches, roles);

        expect([on.assignee, on.assigneeInactive]).toEqual(['Bob', false]);
        expect([off.assignee, off.assigneeInactive]).toEqual(['Sam', true]);
    });

    it('shows the role for a role-targeted task and never flags it', () => {
        const [row] = buildTaskRows([task({ id: 1, roleId: 3 })], branches, roles);

        expect([row.assignee, row.assigneeInactive]).toEqual(['cashier', false]);
    });

    it('carries the reference name and flags it only when inactive', () => {
        const [on, off, none] = buildTaskRows([
            task({ id: 1, reference: reference(true) }),
            task({ id: 2, reference: reference(false) }),
            task({ id: 3 }),
        ], branches, roles);

        expect([on.referenceName, on.referenceInactive]).toEqual(['Dairy fridge › Top shelf', false]);
        expect([off.referenceName, off.referenceInactive]).toEqual(['Dairy fridge › Top shelf', true]);
        expect([none.referenceName, none.referenceInactive]).toEqual([null, false]);
    });

    it('shows an Arabic viewer the Arabic title, role and reference', () => {
        const [row] = buildTaskRows([{ ...task({ id: 1, roleId: 3, reference: reference(true) }), title_ar: 'مسح الرف 4' }], branches, roles, undefined, undefined, 'ar');

        expect([row.title, row.assignee, row.referenceName]).toEqual(['مسح الرف 4', 'كاشير', 'براد الألبان والأجبان › الرف العلوي']);
    });

    it('keeps only the chosen branch when one is given', () => {
        const other = { ...task({ id: 2 }), branch_id: 2 };

        const rows = buildTaskRows([task({ id: 1 }), other], branches, roles, 1);

        expect(rows.map((row) => row.taskId)).toEqual([1]);
    });
});
