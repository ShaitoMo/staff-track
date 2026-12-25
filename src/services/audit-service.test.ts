jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }));
jest.mock('@/repository/audit-repository', () => ({
    AuditRepository: { create: jest.fn(), getNames: jest.fn(), findUserIdByPhone: jest.fn(), deleteBefore: jest.fn(), findPage: jest.fn() },
}));

import { logger } from '@/lib/logger';
import { AuditNameIds, AuditRepository } from '@/repository/audit-repository';
import { AuditService } from '@/services/audit-service';
import { AuditDetails } from '@/types/audit';

const create = AuditRepository.create as jest.MockedFunction<typeof AuditRepository.create>;
const getNames = AuditRepository.getNames as jest.MockedFunction<typeof AuditRepository.getNames>;
const findUserIdByPhone = AuditRepository.findUserIdByPhone as jest.MockedFunction<typeof AuditRepository.findUserIdByPhone>;
const deleteBefore = AuditRepository.deleteBefore as jest.MockedFunction<typeof AuditRepository.deleteBefore>;

const SARA = { userId: 2, ip: '10.0.0.1' };
const NAMES: Record<string, Record<number, [string, string | null]>> = {
    user: { 2: ['Sara', null], 7: ['Ali', null], 8: ['Nour', null] },
    branch: { 1: ['Hamra', 'الحمرا'] },
    role: { 3: ['cashier', 'كاشير'], 4: ['stocker', null] },
    period: { 10: ['Morning', 'صباحي'] },
};

const shift = {
    shift_id: 5, user_id: 7, role_id: 3, branch_id: 1, register_id: null, period_id: 10,
    shift_date: '2026-12-28', start_time: '08:00', end_time: '16:00',
    created_by: 9, created_at: new Date('2026-12-01T00:00:00Z'), updated_at: new Date('2026-12-01T00:00:00Z'),
};

const written = () => create.mock.calls[0][0];
const details = (): AuditDetails => written().details;

beforeEach(() => {
    jest.resetAllMocks();
    getNames.mockImplementation(async (ids: AuditNameIds) => {
        const found: Awaited<ReturnType<typeof AuditRepository.getNames>> = {};
        for (const [kind, set] of Object.entries(ids)) {
            found[kind as keyof AuditNameIds] = new Map([...set].flatMap((id) => {
                const names = NAMES[kind]?.[id];
                return names ? [[id, { name: names[0], nameAr: names[1] }] as const] : [];
            }));
        }
        return found;
    });
});

describe('AuditService.record', () => {
    it('records who, where, and only what changed on an edit', async () => {
        await AuditService.record({
            action: 'shift.update',
            entityId: 5,
            before: shift,
            after: { ...shift, start_time: '09:00', updated_at: new Date('2026-12-25T10:00:00Z') },
        }, SARA);

        expect(written()).toMatchObject({
            action: 'shift.update', entityId: 5, ip: '10.0.0.1',
            userId: 2, userName: 'Sara', branchId: 1, branchName: 'Hamra', branchNameAr: 'الحمرا',
        });
        expect(details().changes).toEqual([{ field: 'startTime', from: '08:00', to: '09:00' }]);
        expect(details().subject).toMatchObject({
            userId: { id: 7, name: 'Ali', nameAr: null },
            shiftDate: '2026-12-28',
            startTime: '08:00',
        });
    });

    it('keeps the name each id had, in both languages', async () => {
        await AuditService.record({
            action: 'user.update',
            entityId: 7,
            before: { userId: 7, name: 'Ali', roleIds: [3] },
            after: { userId: 7, name: 'Ali', roleIds: [3, 4] },
        }, SARA);

        const cashier = { id: 3, name: 'cashier', nameAr: 'كاشير' };
        expect(details().changes).toEqual([
            { field: 'roleIds', from: [cashier], to: [cashier, { id: 4, name: 'stocker', nameAr: null }] },
        ]);
    });

    it('records the values of something new, and leaves out the empty ones', async () => {
        await AuditService.record({ action: 'branch.create', entityId: 1, after: { branchId: 1, name: 'Hamra', nameAr: null } }, SARA);

        expect(details().changes).toContainEqual({ field: 'name', to: 'Hamra' });
        expect(details().changes.map((change) => change.field)).not.toContain('nameAr');
    });

    it('records what was removed on a delete', async () => {
        await AuditService.record({ action: 'shift.delete', entityId: 5, before: shift }, SARA);

        expect(details().changes).toContainEqual({ field: 'startTime', from: '08:00' });
        expect(details().changes).toContainEqual({ field: 'periodId', from: { id: 10, name: 'Morning', nameAr: 'صباحي' } });
    });

    it('still names an id whose row is already gone, by its number', async () => {
        await AuditService.record({ action: 'shift.delete', entityId: 5, before: { ...shift, user_id: 99 } }, SARA);

        expect(details().subject.userId).toEqual({ id: 99, name: null, nameAr: null });
    });

    it('compares instants by value, and stores them as ISO strings', async () => {
        const punch = { attendance_id: 1, user_id: 7, branch_id: 1, clock_in: new Date('2026-12-24T06:40:00Z'), clock_out: null };

        await AuditService.record({
            action: 'attendance.update',
            entityId: 1,
            before: punch,
            after: { ...punch, clock_in: new Date('2026-12-24T06:40:00Z'), clock_out: new Date('2026-12-24T14:00:00Z') },
        }, SARA);

        expect(details().changes).toEqual([{ field: 'clockOut', from: null, to: '2026-12-24T14:00:00.000Z' }]);
    });

    it('records a value filled in for the first time, which a view may give as undefined', async () => {
        await AuditService.record({
            action: 'branch.update',
            entityId: 1,
            before: { branchId: 1, name: 'Hamra', location: undefined },
            after: { branchId: 1, name: 'Hamra', location: 'Main street' },
        }, SARA);

        expect(details().changes).toEqual([{ field: 'location', from: null, to: 'Main street' }]);
    });

    it('does not report a field only one of the two views has', async () => {
        await AuditService.record({ action: 'task.update', entityId: 1, before: { title: 'Old', due_date: '2026-12-28' }, after: { title: 'New' } }, SARA);

        expect(details().changes).toEqual([{ field: 'title', from: 'Old', to: 'New' }]);
    });

    it('writes nothing when an edit changed nothing', async () => {
        await AuditService.record({ action: 'shift.update', entityId: 5, before: shift, after: { ...shift, updated_at: new Date() } }, SARA);

        expect(create).not.toHaveBeenCalled();
    });

    it('keeps an action that touched other rows, even when its own row stayed the same', async () => {
        const folder = { folderId: 3, name: 'Milk', isActive: true };

        await AuditService.record({ action: 'folder.reactivate', entityId: 3, before: folder, after: folder, counts: { folders: 2, images: 0 } }, SARA);

        expect(details().counts).toEqual({ folders: 2, images: 0 });
    });

    it('never stores a field outside the allowlist, such as a password', async () => {
        await AuditService.record({
            action: 'user.create',
            entityId: 7,
            after: { userId: 7, name: 'Ali', password: 'secret123', passwordHash: '$2b$10$abc' },
        }, SARA);

        expect(JSON.stringify(written())).not.toMatch(/secret123|\$2b\$/);
    });

    it('names the people and periods inside scheduling rules', async () => {
        await AuditService.record({
            action: 'schedule.updateRules',
            branchId: 1,
            before: { keepApart: [], periodLimits: [] },
            after: { keepApart: [[7, 8]], periodLimits: [{ userId: 7, periodIds: [10] }] },
        }, SARA);

        const ali = { id: 7, name: 'Ali', nameAr: null };
        expect(details().changes).toEqual([
            { field: 'keepApart', from: [], to: [[ali, { id: 8, name: 'Nour', nameAr: null }]] },
            { field: 'periodLimits', from: [], to: [{ userId: ali, periodIds: [{ id: 10, name: 'Morning', nameAr: 'صباحي' }] }] },
        ]);
    });

    it('lists each shift of a saved draft as added, changed or removed, dropping any left as it was', async () => {
        await AuditService.record({
            action: 'schedule.saveDraft',
            branchId: 1,
            subject: { weekStart: '2026-12-28' },
            items: [
                { after: { ...shift, user_id: 8 } },
                { before: shift, after: { ...shift, start_time: '09:00' } },
                { before: shift },
                { before: shift, after: shift },
            ],
        }, SARA);

        expect(create).toHaveBeenCalledTimes(1);
        expect(details().subject).toEqual({ weekStart: '2026-12-28' });
        expect(details().items?.map((item) => item.kind)).toEqual(['added', 'changed', 'removed']);
        expect(details().items?.[0].subject.userId).toEqual({ id: 8, name: 'Nour', nameAr: null });
        expect(details().items?.[1].changes).toEqual([{ field: 'startTime', from: '08:00', to: '09:00' }]);
    });

    it('writes nothing for a draft that left every shift as it was', async () => {
        await AuditService.record({ action: 'schedule.saveDraft', branchId: 1, items: [{ before: shift, after: shift }] }, SARA);

        expect(create).not.toHaveBeenCalled();
    });

    it("lets the user's action stand when the entry can't be saved, and reports it", async () => {
        create.mockRejectedValue(new Error('database gone'));

        await expect(AuditService.record({ action: 'session.signIn' }, SARA)).resolves.toBeUndefined();

        expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ action: 'session.signIn' }), expect.any(String));
    });
});

describe('AuditService.recordFailedSignIn', () => {
    it('keeps the number tried and whose it is, without saying that person did it', async () => {
        findUserIdByPhone.mockResolvedValue(7);

        await AuditService.recordFailedSignIn('70123456', '10.0.0.9');

        expect(written()).toMatchObject({ action: 'session.signInFailed', userId: null, userName: null, ip: '10.0.0.9' });
        expect(details().subject).toEqual({ phone: '70123456', userId: { id: 7, name: 'Ali', nameAr: null } });
    });

    it('keeps an unknown number, cut short if it is far too long to be one', async () => {
        findUserIdByPhone.mockResolvedValue(null);

        await AuditService.recordFailedSignIn('9'.repeat(5000), null);

        expect(details().subject).toEqual({ phone: '9'.repeat(50) });
    });

    it('never throws either', async () => {
        findUserIdByPhone.mockRejectedValue(new Error('database gone'));

        await expect(AuditService.recordFailedSignIn('70123456', null)).resolves.toBeUndefined();
    });
});

describe('AuditService.getPage', () => {
    const findPage = AuditRepository.findPage as jest.MockedFunction<typeof AuditRepository.findPage>;

    beforeEach(() => {
        findPage.mockResolvedValue({ items: [], total: 120 });
    });

    it('reads 50 entries a page', async () => {
        await expect(AuditService.getPage({ page: 3 })).resolves.toEqual({ items: [], total: 120, page: 3, limit: 50 });

        expect(findPage).toHaveBeenCalledWith({}, 100, 50);
    });

    it('counts both days whole, on the Beirut clock in winter and summer', async () => {
        await AuditService.getPage({ page: 1, from: new Date('2026-12-01T00:00:00Z'), to: new Date('2026-12-05T00:00:00Z') });
        await AuditService.getPage({ page: 1, from: new Date('2026-07-01T00:00:00Z'), to: new Date('2026-07-01T00:00:00Z') });

        expect(findPage.mock.calls[0][0]).toEqual({ since: new Date('2026-11-30T22:00:00Z'), before: new Date('2026-12-05T22:00:00Z') });
        expect(findPage.mock.calls[1][0]).toEqual({ since: new Date('2026-06-30T21:00:00Z'), before: new Date('2026-07-01T21:00:00Z') });
    });

    it('narrows by who, what and where', async () => {
        await AuditService.getPage({ page: 1, user_id: 7, action: 'shift.delete', branch_id: 2 });

        expect(findPage).toHaveBeenCalledWith({ userId: 7, action: 'shift.delete', branchId: 2 }, 0, 50);
    });
});

describe('AuditService.deleteExpired', () => {
    it('deletes entries older than 12 months', async () => {
        deleteBefore.mockResolvedValue(4);

        await expect(AuditService.deleteExpired(new Date('2026-12-25T10:00:00Z'))).resolves.toBe(4);

        expect(deleteBefore).toHaveBeenCalledWith(new Date('2025-12-25T10:00:00Z'));
    });
});
