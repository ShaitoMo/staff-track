import { logger } from '@/lib/logger';
import { machineTimeToUtc } from '@/lib/machine-time';
import { AuditNameIds, AuditNameKind, AuditNames, AuditRepository } from '@/repository/audit-repository';
import {
    AUDIT_FIELDS,
    AUDIT_PAGE_SIZE,
    AuditActor,
    AuditChange,
    AuditDetails,
    AuditEvent,
    AuditField,
    AuditItem,
    AuditPage,
    AuditQuery,
    AuditSnapshot,
    AuditSubject,
    AuditValue,
} from '@/types/audit';

/** Longer than any phone number: a failed sign-in can carry whatever was typed. */
const MAX_PHONE_LENGTH = 50;

/** Fields holding ids (or lists of them), and what the ids point at. */
const NAME_KIND: Partial<Record<AuditField, AuditNameKind>> = {
    userId: 'user',
    assignedTo: 'user',
    keepApart: 'user',
    branchId: 'branch',
    roleId: 'role',
    roleIds: 'role',
    assignedRoleId: 'role',
    registerId: 'register',
    periodId: 'period',
    periodIds: 'period',
    sectionTypeId: 'sectionType',
    branchSectionId: 'section',
    folderId: 'folder',
    guideFolderId: 'folder',
    parentFolderId: 'folder',
};

/** What tells one row from another, kept on every entry even when it didn't change. */
const SUBJECT_FIELDS: ReadonlySet<AuditField> = new Set<AuditField>([
    'name', 'nameAr', 'title', 'titleAr', 'fileName', 'phone',
    'userId', 'roleId', 'periodId', 'registerId', 'branchSectionId', 'folderId',
    'shiftDate', 'weekStart', 'dueDate', 'startTime', 'endTime', 'clockIn', 'clockOut',
]);

const isAuditField = (field: string): field is AuditField => (AUDIT_FIELDS as readonly string[]).includes(field);
const nameKindOf = (field: string): AuditNameKind | undefined => (isAuditField(field) ? NAME_KIND[field] : undefined);
/** The instant a calendar day (or the one `daysLater`) starts in Beirut. */
const startOfDay = (day: Date, daysLater = 0): Date =>
    machineTimeToUtc(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate() + daysLater, 0, 0);
const toCamelCase = (key: string): string => key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
const isEmpty = (value: AuditValue | undefined): boolean => value === undefined || value === null;

/**
 * The audit log: one entry per thing a person did. The routes report through src/lib/audit.ts once
 * the change is saved. Recording never throws: a failure is logged and the person's action stands.
 */
export class AuditService {
    /** An edit whose allowed fields all stayed the same writes nothing. */
    static async record(event: AuditEvent, actor: AuditActor): Promise<void> {
        try {
            const details = AuditService.describe(event);

            if (AuditService.changedNothing(event, details)) {
                return;
            }

            const branchId = event.branchId ?? AuditService.branchOf(event);
            const ids: AuditNameIds = {};
            AuditService.collectIds(details, undefined, ids);
            AuditService.collectIds(actor.userId, 'user', ids);
            AuditService.collectIds(branchId, 'branch', ids);

            const names = await AuditRepository.getNames(ids);
            // nameIds rebuilds the same structure, only with ids swapped for refs, which its type can't say
            const named = AuditService.nameIds(details, undefined, names) as unknown as AuditDetails;
            const branch = branchId === null ? undefined : names.branch?.get(branchId);

            await AuditRepository.create({
                action: event.action,
                entityId: event.entityId ?? null,
                userId: actor.userId,
                userName: actor.userId === null ? null : names.user?.get(actor.userId)?.name ?? null,
                branchId,
                branchName: branch?.name ?? null,
                branchNameAr: branch?.nameAr ?? null,
                details: named,
                ip: actor.ip,
            });
        } catch (error) {
            logger.error({ err: error, action: event.action, entityId: event.entityId, userId: actor.userId }, 'Failed to write audit entry');
        }
    }

    /** Nobody is signed in, so there is no actor: the number tried is kept, and whose it is if anyone's. */
    static async recordFailedSignIn(phone: string, ip: string | null): Promise<void> {
        try {
            const tried = phone.slice(0, MAX_PHONE_LENGTH);
            const userId = await AuditRepository.findUserIdByPhone(tried);

            await AuditService.record(
                { action: 'session.signInFailed', subject: { phone: tried, userId: userId ?? undefined } },
                { userId: null, ip },
            );
        } catch (error) {
            logger.error({ err: error }, 'Failed to write audit entry for a failed sign-in');
        }
    }

    /** One page of the log, newest first. */
    static async getPage({ page, userId, action, branchId, from, to }: AuditQuery): Promise<AuditPage> {
        const filter = { userId, action, branchId, since: from && startOfDay(from), before: to && startOfDay(to, 1) };
        const found = await AuditRepository.findPage(filter, (page - 1) * AUDIT_PAGE_SIZE, AUDIT_PAGE_SIZE);

        return { ...found, page, limit: AUDIT_PAGE_SIZE };
    }

    /** Entries are kept 12 months. Returns how many went. */
    static async deleteExpired(now: Date): Promise<number> {
        const cutoff = new Date(now);
        cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1);

        return AuditRepository.deleteBefore(cutoff);
    }

    private static describe(event: AuditEvent): AuditDetails {
        const items = event.items?.map(AuditService.describeItem).filter((item) => item.kind !== 'changed' || item.changes.length > 0);

        return {
            subject: { ...AuditService.subjectOf(event), ...AuditService.filledIn(event.subject) },
            changes: AuditService.changesBetween(event),
            ...(event.counts && { counts: event.counts }),
            ...(items && { items }),
        };
    }

    private static describeItem(row: AuditSnapshot): AuditItem {
        const kind = row.before ? (row.after ? 'changed' : 'removed') : 'added';
        return { kind, subject: AuditService.subjectOf(row), changes: AuditService.changesBetween(row) };
    }

    private static changedNothing(event: AuditEvent, details: AuditDetails): boolean {
        const isEdit = Boolean(event.before && event.after);
        const touchedOthers = Object.values(event.counts ?? {}).some((count) => count > 0);
        return (isEdit && !touchedOthers && details.changes.length === 0) || details.items?.length === 0;
    }

    /** The row as it was before the action, or as created. */
    private static subjectOf({ before, after }: AuditSnapshot): AuditSubject {
        const fields = Object.entries(AuditService.filledIn(before ?? after));
        return Object.fromEntries(fields.filter(([field]) => SUBJECT_FIELDS.has(field as AuditField)));
    }

    private static filledIn(row: object | null | undefined): AuditSubject {
        return Object.fromEntries(Object.entries(AuditService.allowedFields(row)).filter(([, value]) => !isEmpty(value)));
    }

    /**
     * An edit lists the fields that differ among those both sides have. A new or deleted row lists
     * its filled-in ones, minus the branch, which the entry has a column for.
     */
    private static changesBetween({ before, after }: AuditSnapshot): AuditChange[] {
        const from = AuditService.allowedFields(before);
        const to = AuditService.allowedFields(after);

        if (before && after) {
            return AUDIT_FIELDS
                .filter((field) => from[field] !== undefined && to[field] !== undefined)
                .filter((field) => JSON.stringify(from[field]) !== JSON.stringify(to[field]))
                .map((field) => ({ field, from: from[field], to: to[field] }));
        }

        const [side, row] = before ? ['from', from] as const : ['to', to] as const;
        return AUDIT_FIELDS
            .filter((field) => field !== 'branchId' && !isEmpty(row[field]))
            .map((field) => ({ field, [side]: row[field] }));
    }

    /** A key a view gives as undefined is an empty value, so it becomes null; a key it lacks stays absent. */
    private static allowedFields(row: object | null | undefined): AuditSubject {
        const fields = Object.entries(row ?? {})
            .map(([key, value]) => [toCamelCase(key), value] as const)
            .filter(([field]) => isAuditField(field))
            .map(([field, value]) => [field, value instanceof Date ? value.toISOString() : value ?? null]);

        return Object.fromEntries(fields);
    }

    private static branchOf({ before, after }: AuditSnapshot): number | null {
        const branchId = AuditService.allowedFields(before ?? after).branchId;
        return typeof branchId === 'number' ? branchId : null;
    }

    /**
     * What the numbers under `key` point at. `key` is a field name, or for a change's `from`/`to`
     * the field it belongs to; a list passes its own kind down to its members.
     */
    private static childKinds(value: object): [string, unknown, AuditNameKind | undefined][] {
        const changed = 'field' in value ? nameKindOf(String(value.field)) : undefined;
        return Object.entries(value).map(([key, child]) =>
            [key, child, key === 'from' || key === 'to' ? changed : nameKindOf(key)]);
    }

    private static collectIds(value: unknown, kind: AuditNameKind | undefined, into: AuditNameIds): void {
        if (typeof value === 'number') {
            if (kind) (into[kind] ??= new Set()).add(value);
        } else if (Array.isArray(value)) {
            value.forEach((member) => AuditService.collectIds(member, kind, into));
        } else if (typeof value === 'object' && value !== null) {
            AuditService.childKinds(value).forEach(([, child, childKind]) => AuditService.collectIds(child, childKind, into));
        }
    }

    /** The same structure with every id replaced by an AuditRef, so the entry keeps the name it had. */
    private static nameIds(value: unknown, kind: AuditNameKind | undefined, names: AuditNames): AuditValue {
        if (typeof value === 'number' && kind) {
            const found = names[kind]?.get(value);
            return { id: value, name: found?.name ?? null, nameAr: found?.nameAr ?? null };
        }
        if (Array.isArray(value)) {
            return value.map((member) => AuditService.nameIds(member, kind, names));
        }
        if (typeof value === 'object' && value !== null) {
            return Object.fromEntries(AuditService.childKinds(value)
                .map(([key, child, childKind]) => [key, AuditService.nameIds(child, childKind, names)]));
        }
        return value as AuditValue;
    }
}
