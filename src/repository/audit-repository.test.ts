jest.mock('@/lib/db', () => ({
    db: { $transaction: (reads: Promise<unknown>[]) => Promise.all(reads), auditEntry: { findMany: jest.fn(), count: jest.fn() } },
}));

import { db } from '@/lib/db';
import { AuditRepository } from '@/repository/audit-repository';

const findMany = db.auditEntry.findMany as jest.Mock;
const count = db.auditEntry.count as jest.Mock;

beforeEach(() => {
    jest.resetAllMocks();
    findMany.mockResolvedValue([]);
    count.mockResolvedValue(0);
});

describe('AuditRepository.findPage', () => {
    it('reads newest first, with the id breaking ties so pages do not overlap', async () => {
        await AuditRepository.findPage({}, 50, 50);

        expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ orderBy: [{ createdAt: 'desc' }, { auditId: 'desc' }], skip: 50, take: 50 }));
    });

    it('narrows to what a person did', async () => {
        await AuditRepository.findPage({ userId: 7, action: 'shift.delete' }, 0, 50);

        expect(findMany.mock.calls[0][0].where).toMatchObject({ userId: 7, action: 'shift.delete' });
    });

    it('finds failed sign-ins by whose number was tried, since nobody was signed in', async () => {
        await AuditRepository.findPage({ userId: 7, action: 'session.signInFailed' }, 0, 50);

        const { where } = findMany.mock.calls[0][0];
        expect(where).toMatchObject({ action: 'session.signInFailed', details: { path: ['subject', 'userId', 'id'], equals: 7 } });
        expect(where.userId).toBeUndefined();
        expect(count).toHaveBeenCalledWith({ where });
    });
});
