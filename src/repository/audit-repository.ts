import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { AuditAction, AuditDetails, AuditEntryView } from '@/types/audit';

export interface NewAuditEntry {
    action: AuditAction;
    entityId: number | null;
    userId: number | null;
    userName: string | null;
    branchId: number | null;
    branchName: string | null;
    branchNameAr: string | null;
    details: AuditDetails;
    ip: string | null;
}

/** `since` is included, `before` isn't. */
export interface AuditFilter {
    userId?: number;
    action?: AuditAction;
    branchId?: number;
    since?: Date;
    before?: Date;
}

export type AuditNameKind = 'user' | 'branch' | 'role' | 'register' | 'period' | 'sectionType' | 'section' | 'folder';
export type AuditNameIds = Partial<Record<AuditNameKind, Set<number>>>;
export type AuditNames = Partial<Record<AuditNameKind, Map<number, { name: string; nameAr: string | null }>>>;

type NamedRow = { id: number; name: string; nameAr?: string | null };

/** How each kind of id is turned into its current name. */
const NAME_READS: Record<AuditNameKind, (ids: number[]) => Promise<NamedRow[]>> = {
    user: async (ids) => (await db.user.findMany({ where: { userId: { in: ids } }, select: { userId: true, name: true } }))
        .map((row) => ({ id: row.userId, name: row.name })),
    branch: async (ids) => (await db.branch.findMany({ where: { branchId: { in: ids } }, select: { branchId: true, name: true, nameAr: true } }))
        .map((row) => ({ id: row.branchId, ...row })),
    role: async (ids) => (await db.role.findMany({ where: { roleId: { in: ids } }, select: { roleId: true, name: true, nameAr: true } }))
        .map((row) => ({ id: row.roleId, ...row })),
    register: async (ids) => (await db.register.findMany({ where: { registerId: { in: ids } }, select: { registerId: true, name: true } }))
        .map((row) => ({ id: row.registerId, name: row.name })),
    period: async (ids) => (await db.shiftPeriod.findMany({ where: { periodId: { in: ids } }, select: { periodId: true, name: true, nameAr: true } }))
        .map((row) => ({ id: row.periodId, ...row })),
    sectionType: async (ids) => (await db.sectionType.findMany({ where: { sectionTypeId: { in: ids } }, select: { sectionTypeId: true, name: true, nameAr: true } }))
        .map((row) => ({ id: row.sectionTypeId, ...row })),
    // a section is called what its type is called
    section: async (ids) => (await db.branchSection.findMany({
        where: { branchSectionId: { in: ids } },
        select: { branchSectionId: true, sectionType: { select: { name: true, nameAr: true } } },
    })).map((row) => ({ id: row.branchSectionId, ...row.sectionType })),
    folder: async (ids) => (await db.guideFolder.findMany({ where: { folderId: { in: ids } }, select: { folderId: true, name: true, nameAr: true } }))
        .map((row) => ({ id: row.folderId, ...row })),
};

export class AuditRepository {
    static async create(entry: NewAuditEntry): Promise<void> {
        // AuditDetails is plain JSON, but an interface has no index signature for Prisma's type to match
        await db.auditEntry.create({ data: { ...entry, details: entry.details as unknown as Prisma.InputJsonObject } });
    }

    /** Newest first (id breaks ties, so pages don't overlap), and how many match in all. */
    static async findPage(filter: AuditFilter, skip: number, take: number): Promise<{ items: AuditEntryView[]; total: number }> {
        const { userId, action, branchId, since, before } = filter;
        // nobody is signed in when a sign-in fails: the entry only says whose number it was
        const byPerson: Prisma.AuditEntryWhereInput = action === 'session.signInFailed' && userId !== undefined
            ? { details: { path: ['subject', 'userId', 'id'], equals: userId } }
            : { userId };
        const matching: Prisma.AuditEntryWhereInput = { ...byPerson, action, branchId, createdAt: { gte: since, lt: before } };
        const [rows, total] = await db.$transaction([
            db.auditEntry.findMany({ where: matching, orderBy: [{ createdAt: 'desc' }, { auditId: 'desc' }], skip, take }),
            db.auditEntry.count({ where: matching }),
        ]);

        // only create() writes this table, so these columns hold what it was given
        return {
            items: rows.map((row) => ({
                ...row,
                createdAt: row.createdAt.toISOString(),
                action: row.action as AuditAction,
                details: row.details as unknown as AuditDetails,
            })),
            total,
        };
    }

    /** The current names of these ids, one query per kind asked for. An id with no row is left out. */
    static async getNames(ids: AuditNameIds): Promise<AuditNames> {
        const kinds = Object.keys(ids) as AuditNameKind[];
        const found = await Promise.all(kinds.map(async (kind) => {
            const rows = await NAME_READS[kind]([...(ids[kind] ?? [])]);
            return [kind, new Map(rows.map((row) => [row.id, { name: row.name, nameAr: row.nameAr ?? null }]))] as const;
        }));

        return Object.fromEntries(found);
    }

    static async findUserIdByPhone(phone: string): Promise<number | null> {
        const user = await db.user.findUnique({ where: { phone }, select: { userId: true } });
        return user?.userId ?? null;
    }

    static async deleteBefore(cutoff: Date): Promise<number> {
        const { count } = await db.auditEntry.deleteMany({ where: { createdAt: { lt: cutoff } } });
        return count;
    }
}
