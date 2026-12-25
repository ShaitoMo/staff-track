import { z } from 'zod';
import { DateOnlySchema } from '@/types/date-only';

/** Everything the audit log records. The part before the dot is what was acted on. */
export const AUDIT_ACTIONS = [
    'session.signIn', 'session.signInFailed', 'session.signOut',
    'attendance.create', 'attendance.update', 'attendance.import',
    'shift.create', 'shift.update', 'shift.delete',
    'schedule.saveDraft', 'schedule.copyWeek', 'schedule.approveAutoFill', 'schedule.updateRules',
    'task.create', 'task.update', 'task.complete', 'task.verify', 'task.reject',
    'user.create', 'user.update', 'user.changePassword', 'user.resetPassword', 'user.addToBranch', 'user.removeFromBranch',
    'branch.create', 'branch.update',
    'register.create', 'register.update',
    'role.create', 'role.update',
    'coverage.create', 'coverage.update', 'coverage.delete',
    'period.create', 'period.update', 'period.delete',
    'sectionType.create', 'sectionType.update', 'sectionType.deactivate',
    'section.create', 'section.update', 'section.deactivate', 'section.reactivate',
    'folder.create', 'folder.update', 'folder.deactivate', 'folder.reactivate',
    'guidePhoto.create', 'guidePhoto.update', 'guidePhoto.delete', 'guidePhoto.reorder',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** What was acted on: the part of an action before the dot. */
export type AuditGroup = AuditAction extends `${infer Group}.${string}` ? Group : never;

export const auditGroupOf = (action: AuditAction): AuditGroup => action.split('.')[0] as AuditGroup;

/**
 * The only fields an entry may carry, in camelCase whatever the source view uses. An allowlist, so a
 * password hash or storage key can't reach the log because a view happened to include it.
 */
export const AUDIT_FIELDS = [
    'name', 'nameAr', 'title', 'titleAr', 'description', 'descriptionAr', 'phone', 'location', 'fileName',
    'userId', 'roleId', 'roleIds', 'branchId', 'registerId', 'periodId', 'periodIds', 'assignedTo', 'assignedRoleId',
    'branchSectionId', 'sectionTypeId', 'folderId', 'guideFolderId', 'parentFolderId',
    'shiftDate', 'weekStart', 'dueDate', 'startTime', 'endTime', 'clockIn', 'clockOut', 'defaultStart', 'defaultEnd',
    'origin', 'recurrence', 'machineEmployeeId', 'requiredCount', 'sortOrder', 'displayOrder', 'version',
    'active', 'isActive', 'keepApart', 'periodLimits',
] as const;

export type AuditField = (typeof AUDIT_FIELDS)[number];

/** A person, branch, role... as it was named when the entry was written. `name` is null if it was already gone. */
export interface AuditRef {
    id: number;
    name: string | null;
    nameAr: string | null;
}

/** Dates are strings: ISO instants for clock times, 'YYYY-MM-DD' and 'HH:MM' for the rest. */
export type AuditValue = string | number | boolean | null | AuditRef | AuditValue[] | { [field: string]: AuditValue };

export type AuditSubject = Partial<Record<AuditField, AuditValue>>;

/** `from` is absent on something new, `to` on something deleted. */
export interface AuditChange {
    field: AuditField;
    from?: AuditValue;
    to?: AuditValue;
}

/** One shift in a saved schedule draft. */
export interface AuditItem {
    kind: 'added' | 'changed' | 'removed';
    subject: AuditSubject;
    changes: AuditChange[];
}

export interface AuditDetails {
    /** What identifies the thing acted on: a shift's person, day and hours, a register's name... */
    subject: AuditSubject;
    changes: AuditChange[];
    /** Totals of a bulk action, e.g. { created: 42, skipped: 3 }. */
    counts?: Record<string, number>;
    /** The separate rows of a schedule draft. */
    items?: AuditItem[];
}

/** A row before and after: only `after` for something new, only `before` for something deleted. */
export interface AuditSnapshot {
    before?: object | null;
    after?: object | null;
}

/**
 * What a route reports. `before` and `after` are whole views; the service keeps the allowed fields
 * that differ. `branchId` is read off them when not given. `subject` adds what they don't say.
 */
export interface AuditEvent extends AuditSnapshot {
    action: AuditAction;
    entityId?: number;
    branchId?: number | null;
    subject?: object;
    counts?: Record<string, number>;
    items?: AuditSnapshot[];
}

// ---------- Reading it back (GET /api/audit) ----------

export const AUDIT_PAGE_SIZE = 50;

/** Every filter is optional and they combine with AND. `from`/`to` are Beirut calendar days, both counted whole. */
export const AuditQuerySchema = z.object({
    /** Who did it; for failed sign-ins, whose number was tried. */
    userId: z.coerce.number().int().positive().optional(),
    action: z.enum(AUDIT_ACTIONS).optional(),
    branchId: z.coerce.number().int().positive().optional(),
    from: DateOnlySchema.optional(),
    to: DateOnlySchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
});

export type AuditQuery = z.infer<typeof AuditQuerySchema>;

/** One entry, with the names it was saved with. */
export interface AuditEntryView {
    auditId: number;
    createdAt: string;
    userId: number | null;
    userName: string | null;
    action: AuditAction;
    entityId: number | null;
    branchId: number | null;
    branchName: string | null;
    branchNameAr: string | null;
    details: AuditDetails;
    ip: string | null;
}

export interface AuditPage {
    items: AuditEntryView[];
    total: number;
    page: number;
    limit: number;
}

export interface AuditActor {
    /** Null when nobody is known: a failed sign-in. */
    userId: number | null;
    ip: string | null;
}
