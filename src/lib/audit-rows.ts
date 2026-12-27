import type { Dictionary } from "@/i18n/dictionaries";
import { isolate, type Locale } from "@/i18n/locales";
import { formatLatestPunch, formatMachineTime } from "@/lib/attendance-rows";
import { localText } from "@/lib/bilingual";
import { formatDay, formatWeekRange } from "@/lib/coverage-rows";
import { machineDayOf } from "@/lib/machine-time";
import { describeRecurrence } from "@/lib/recurrence-label";
import { toDateOnlyString } from "@/types/date-only";
import { auditGroupOf } from "@/types/audit";
import type { AuditAction, AuditChange, AuditDetails, AuditEntryView, AuditField, AuditGroup, AuditItem, AuditRef, AuditSubject, AuditValue } from "@/types/audit";

/** One change in words. A side is null when there was none: `from` on something new, `to` on something deleted. */
export interface AuditChangeRow {
    label: string;
    from: string | null;
    to: string | null;
}

/** An audit entry in the viewer's language: text only, so it can cross to the client. */
export interface AuditRow {
    auditId: number;
    time: string;
    /** Null when nobody was signed in. */
    user: string | null;
    action: string;
    /** What was acted on: "Ali, Mon 28 Dec, 08:00–16:00". */
    item: string | null;
    /** `item` in its two parts, for a list that puts them on separate lines: "Ali", then "Mon 28 Dec, 08:00–16:00". */
    itemName: string | null;
    itemWhen: string | null;
    branch: string | null;
    /** The change in a few words: "Clock-in: 08:40 → 08:00", or a bulk action's totals. */
    summary: string | null;
    /** A bulk action's totals on their own, null when there are none. */
    totals: string | null;
    changes: AuditChangeRow[];
    /** The shifts of a saved schedule draft. */
    items: { kind: string; item: string | null; summary: string | null }[];
    ip: string | null;
}

interface Wording {
    t: Dictionary;
    locale: Locale;
}

/** How many changes the table spells out before "+2 more". */
const CHANGES_IN_SUMMARY = 2;

const ROLE_FIELDS: AuditField[] = ["roleId", "roleIds", "assignedRoleId"];
const TIME_FIELDS: AuditField[] = ["startTime", "endTime", "defaultStart", "defaultEnd"];

const NO_BRANCH_ACTIONS: AuditAction[] = ["user.create", "user.update", "user.changePassword", "user.resetPassword"];
const NO_BRANCH_GROUPS: AuditGroup[] = ["session", "role", "sectionType"];

/** Actions that never belong to one branch, so narrowing them to one would always find nothing. */
export function hasNoBranch(action: AuditAction): boolean {
    return NO_BRANCH_ACTIONS.includes(action) || NO_BRANCH_GROUPS.includes(auditGroupOf(action));
}

export function buildAuditRow(entry: AuditEntryView, t: Dictionary, locale: Locale): AuditRow {
    const wording = { t, locale };
    const { changes, items = [] } = entry.details;
    const { name, when } = describeSubjectParts(entry.details.subject, wording);
    const itemName = name !== null && auditGroupOf(entry.action) === "role" ? capitalize(name) : name;
    const totals = describeTotals(entry.details, wording);

    return {
        auditId: entry.auditId,
        time: formatLatestPunch(new Date(entry.createdAt), locale),
        user: entry.userName ?? (entry.userId === null ? null : `#${entry.userId}`),
        action: t.audit.actions[entry.action],
        item: joinParts([itemName, when], wording),
        itemName,
        itemWhen: when,
        branch: localText(entry.branchName, entry.branchNameAr, locale) ?? (entry.branchId === null ? null : `#${entry.branchId}`),
        summary: totals ?? summarizeChanges(changes, wording),
        totals,
        changes: changes.map((change) => describeChange(change, wording)),
        items: items.map(({ kind, subject, changes: edits }) => ({
            kind: t.audit.kinds[kind],
            item: describeSubject(subject, wording),
            summary: kind === "changed" ? summarizeChanges(edits, wording) : null,
        })),
        ip: entry.ip,
    };
}

/** Keeps a number, time or range reading left to right inside Arabic. */
function ltr(text: string): string {
    return `\u2066${text}\u2069`;
}

/** Role names are stored lowercase; past the invisible mark isolate() puts first. */
function capitalize(text: string): string {
    return text.replace(/\p{L}/u, (letter) => letter.toUpperCase());
}

function isRef(value: AuditValue | undefined): value is AuditRef {
    return typeof value === "object" && value !== null && "id" in value && "name" in value;
}

function refText(ref: AuditRef, locale: Locale): string {
    const name = localText(ref.name, ref.nameAr, locale);
    return name === null ? ltr(`#${ref.id}`) : isolate(name);
}

function joinParts(parts: (string | null)[], { t }: Wording): string | null {
    return parts.filter((part) => part !== null).join(t.common.listSeparator) || null;
}

function describeSubject(subject: AuditSubject, wording: Wording): string | null {
    const { name, when } = describeSubjectParts(subject, wording);
    return joinParts([name, when], wording);
}

/** What was acted on, and the day and hours that tell it from the same person's or task's others. */
function describeSubjectParts(subject: AuditSubject, wording: Wording): { name: string | null; when: string | null } {
    const { t, locale } = wording;
    const text = (field: AuditField): string | null => {
        const value = subject[field];
        if (isRef(value)) return refText(value, locale);
        return typeof value === "string" ? value : null;
    };
    const typed = (field: AuditField, fieldAr: AuditField): string | null => {
        const name = localText(text(field), text(fieldAr), locale);
        return name === null ? null : isolate(name);
    };

    const phone = text("phone");
    const person = text("userId");
    const place = [text("branchSectionId"), text("folderId")].filter((part) => part !== null).join(" › ") || null;
    const week = text("weekStart");
    const file = text("fileName");

    const name = typed("name", "nameAr")
        ?? typed("title", "titleAr")
        // only a failed sign-in is known by its number: a user's entry has their name
        ?? (phone !== null ? `${ltr(phone)}${person === null ? "" : ` (${person})`}` : null)
        ?? person
        ?? place
        ?? (isRef(subject.roleId) ? [capitalize(refText(subject.roleId, locale)), text("periodId")].filter(Boolean).join(t.common.listSeparator) : null)
        ?? (week !== null ? formatWeekRange(week, locale) : null)
        ?? (file !== null ? isolate(file) : null);

    const punch = text("clockIn") ?? text("clockOut");
    const day = text("shiftDate") ?? text("dueDate") ?? (punch === null ? null : toDateOnlyString(machineDayOf(new Date(punch))));
    const start = text("startTime");
    const end = text("endTime");
    const hours = start !== null && end !== null ? ltr(`${start.slice(0, 5)}–${end.slice(0, 5)}`) : null;

    return { name, when: joinParts([day === null ? null : formatDay(day, locale), hours], wording) };
}

function describeChange({ field, from, to }: AuditChange, wording: Wording, short = false): AuditChangeRow {
    const side = (value: AuditValue | undefined) => (value === undefined ? null : describeValue(field, value, wording, short));
    return { label: wording.t.audit.fields[field], from: side(from), to: side(to) };
}

/** `short` leaves the day off a clock time, which the entry's item already says. */
function describeValue(field: AuditField, value: AuditValue, wording: Wording, short = false): string {
    const { t, locale } = wording;

    if (field === "recurrence" && (value === null || typeof value === "string")) return describeRecurrence(value, t.tasks.recurrence);
    if (value === null || value === "" || (Array.isArray(value) && value.length === 0)) return t.audit.empty;
    if (field === "keepApart" && Array.isArray(value)) {
        return value.map((pair) => (Array.isArray(pair) ? pair.map((person) => describeValue("userId", person, wording)).join(" + ") : "")).join(t.common.listSeparator);
    }
    if (Array.isArray(value)) return value.map((member) => describeValue(field, member, wording, short)).join(t.common.listSeparator);
    if (isRef(value)) return ROLE_FIELDS.includes(field) ? capitalize(refText(value, locale)) : refText(value, locale);
    if (typeof value === "object") {
        // one person's periods in the scheduling rules
        const { userId = null, periodIds = null } = value as AuditSubject;
        return `${describeValue("userId", userId, wording)}: ${describeValue("periodIds", periodIds, wording)}`;
    }
    if (typeof value === "boolean") return value ? t.words.active : t.words.inactive;
    if (typeof value === "number") return ltr(String(value));
    if (field === "clockIn" || field === "clockOut") return short ? ltr(formatMachineTime(value)) : formatLatestPunch(new Date(value), locale);
    if (field === "shiftDate" || field === "dueDate") return formatDay(value, locale);
    if (TIME_FIELDS.includes(field)) return ltr(value.slice(0, 5));
    if (field === "origin") return value === "self" ? t.audit.selfReported : t.audit.assigned;
    if (field === "phone") return ltr(value);
    return isolate(value);
}

function describeTotals({ counts, items }: AuditDetails, wording: Wording): string | null {
    const totals = items ? countKinds(items) : counts;
    return totals === undefined ? null : summarizeCounts(totals, wording);
}

function countKinds(items: AuditItem[]): Record<AuditItem["kind"], number> {
    const count = (kind: AuditItem["kind"]) => items.filter((item) => item.kind === kind).length;
    return { added: count("added"), changed: count("changed"), removed: count("removed") };
}

/** The totals that aren't zero, or the first one if they all are. */
function summarizeCounts(counts: Record<string, number>, { t }: Wording): string | null {
    const known = Object.entries(counts).filter((entry): entry is [keyof Dictionary["audit"]["counts"], number] => entry[0] in t.audit.counts);
    const some = known.filter(([, count]) => count > 0);
    return (some.length > 0 ? some : known.slice(0, 1)).map(([key, count]) => t.audit.counts[key](count)).join(t.common.listSeparator) || null;
}

/** A clock time moved to another day, where the time alone could read the same on both sides. */
function movedDay({ field, from, to }: AuditChange): boolean {
    if ((field !== "clockIn" && field !== "clockOut") || typeof from !== "string" || typeof to !== "string") return false;
    return machineDayOf(new Date(from)).getTime() !== machineDayOf(new Date(to)).getTime();
}

/** An edit's changes. Something new or deleted has none to compare: its item says what it was. */
function summarizeChanges(changes: AuditChange[], wording: Wording): string | null {
    const { t } = wording;
    const edits = changes.filter(({ from, to }) => from !== undefined && to !== undefined);
    const shown = edits.slice(0, CHANGES_IN_SUMMARY).map((change) => {
        const { label, from, to } = describeChange(change, wording, !movedDay(change));
        return `${label}: ${from} ${t.audit.arrow} ${to}`;
    });
    const hidden = edits.length - shown.length;

    return [...shown, ...(hidden > 0 ? [t.audit.more(hidden)] : [])].join(t.common.listSeparator) || null;
}
