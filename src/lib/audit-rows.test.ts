import { dictionaries } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { buildAuditRow, hasNoBranch } from "@/lib/audit-rows";
import { AUDIT_ACTIONS, AUDIT_FIELDS, type AuditEntryView } from "@/types/audit";

const ALI = { id: 7, name: "Ali", nameAr: null };
const CASHIER = { id: 3, name: "cashier", nameAr: "أمين صندوق" };
const MORNING = { id: 10, name: "Morning", nameAr: "صباحي" };

const shiftSubject = { userId: ALI, roleId: CASHIER, periodId: MORNING, shiftDate: "2026-12-28", startTime: "08:00", endTime: "16:00" };

function entry(over: Partial<AuditEntryView>): AuditEntryView {
    return {
        auditId: 1,
        createdAt: "2026-12-25T06:40:00.000Z",
        userId: 2,
        userName: "Sara",
        action: "shift.update",
        entityId: 5,
        branchId: 1,
        branchName: "Hamra",
        branchNameAr: "الحمرا",
        ip: "10.0.0.1",
        details: { subject: {}, changes: [] },
        ...over,
    };
}

/** Without the invisible marks that keep a name's direction, so the expected text can be read. */
const plain = <T,>(value: T): T => JSON.parse(JSON.stringify(value).replace(/[\u2066-\u2069]/g, ""));
const row = (over: Partial<AuditEntryView>, locale: Locale = "en") => plain(buildAuditRow(entry(over), dictionaries[locale], locale));

describe("buildAuditRow", () => {
    it("shows an attendance edit as who, which day, and the old and new time on the Beirut clock", () => {
        const { time, user, action, item, branch, summary } = row({
            action: "attendance.update",
            details: {
                subject: { userId: ALI, clockIn: "2026-12-28T06:40:00.000Z" },
                changes: [{ field: "clockIn", from: "2026-12-28T06:40:00.000Z", to: "2026-12-28T06:00:00.000Z" }],
            },
        });

        expect({ time, user, action, item, branch, summary }).toEqual({
            time: "Fri 25 Dec, 08:40",
            user: "Sara",
            action: "Edited attendance",
            item: "Ali, Mon 28 Dec",
            branch: "Hamra",
            summary: "Clock-in: 08:40 → 08:00",
        });
    });

    it("reads in Arabic, with Arabic names and an arrow that points the way it is read", () => {
        const { branch, item, summary } = row({
            action: "coverage.update",
            details: { subject: { roleId: CASHIER, periodId: MORNING }, changes: [{ field: "requiredCount", from: 1, to: 2 }] },
        }, "ar");

        expect(branch).toBe("الحمرا");
        expect(item).toBe("أمين صندوق، صباحي");
        expect(summary).toMatch(/: 1 ← 2$/);
    });

    it("names a deleted shift by its person, day and hours, and keeps what was removed for the opened entry", () => {
        const deleted = row({
            action: "shift.delete",
            details: { subject: shiftSubject, changes: [{ field: "userId", from: ALI }, { field: "startTime", from: "08:00" }] },
        });

        expect(deleted.item).toBe("Ali, Mon 28 Dec, 08:00–16:00");
        expect([deleted.itemName, deleted.itemWhen]).toEqual(["Ali", "Mon 28 Dec, 08:00–16:00"]);
        expect(deleted.summary).toBeNull();
        expect(deleted.changes).toEqual([
            { label: "Person", from: "Ali", to: null },
            { label: "Start", from: "08:00", to: null },
        ]);
    });

    it("sums up a schedule draft and lists each shift", () => {
        const draft = row({
            action: "schedule.saveDraft",
            details: {
                subject: { weekStart: "2026-12-28" },
                changes: [],
                items: [
                    { kind: "added", subject: shiftSubject, changes: [{ field: "startTime", to: "08:00" }] },
                    { kind: "changed", subject: shiftSubject, changes: [{ field: "endTime", from: "16:00", to: "14:00" }] },
                    { kind: "changed", subject: shiftSubject, changes: [{ field: "endTime", from: "16:00", to: "15:00" }] },
                ],
            },
        });

        expect(draft.item).toBe("28 Dec – 3 Jan");
        expect(draft.summary).toBe("1 added, 2 changed");
        expect(draft.items[0]).toEqual({ kind: "Added", item: "Ali, Mon 28 Dec, 08:00–16:00", summary: null });
        expect(draft.items[1]).toEqual({ kind: "Changed", item: "Ali, Mon 28 Dec, 08:00–16:00", summary: "End: 16:00 → 14:00" });
    });

    it("gives the totals of a bulk action, leaving out the zeros", () => {
        const summary = (counts: Record<string, number>) =>
            row({ action: "schedule.copyWeek", details: { subject: { weekStart: "2026-12-28" }, changes: [], counts } }).summary;

        expect(summary({ created: 42, skipped: 3 })).toBe("42 added, 3 skipped");
        expect(summary({ created: 1, skipped: 0 })).toBe("1 added");
        expect(summary({ created: 0, skipped: 0 })).toBe("0 added");
    });

    it("keeps the totals of an edit that touched other things too", () => {
        const deactivated = row({
            action: "section.deactivate",
            details: { subject: {}, changes: [{ field: "isActive", from: true, to: false }], counts: { folders: 4, images: 12 } },
        });

        expect(deactivated.totals).toBe("4 folders, 12 photos");
        expect(deactivated.changes).toHaveLength(1);
        expect(row({ details: { subject: {}, changes: [{ field: "isActive", from: true, to: false }] } }).totals).toBeNull();
    });

    it("adds the day when a clock time moved to another one", () => {
        const { summary } = row({
            action: "attendance.update",
            details: { subject: {}, changes: [{ field: "clockIn", from: "2026-12-28T06:00:00.000Z", to: "2026-12-27T06:00:00.000Z" }] },
        });

        expect(summary).toBe("Clock-in: Mon 28 Dec, 08:00 → Sun 27 Dec, 08:00");
    });

    it("shows a failed sign-in's number, and whose it is", () => {
        const failed = (subject: object) =>
            row({ action: "session.signInFailed", userId: null, userName: null, branchId: null, branchName: null, branchNameAr: null, details: { subject, changes: [] } });

        expect(failed({ phone: "70123456", userId: ALI })).toMatchObject({ user: null, item: "70123456 (Ali)", branch: null });
        expect(failed({ phone: "70999999" })).toMatchObject({ item: "70999999", itemName: "70999999", itemWhen: null });
    });

    it("shows two changes and counts the rest", () => {
        const { summary } = row({
            action: "user.update",
            details: {
                subject: { name: "Ali", phone: "70123456" },
                changes: [
                    { field: "name", from: "Ali", to: "Ali H" },
                    { field: "phone", from: "70123456", to: "70123457" },
                    { field: "isActive", from: true, to: false },
                ],
            },
        });

        expect(summary).toBe("Name (English): Ali → Ali H, Phone: 70123456 → 70123457, +1 more");
    });

    it("spells out the values that aren't plain text", () => {
        const { changes } = row({
            action: "schedule.updateRules",
            details: {
                subject: {},
                changes: [
                    { field: "keepApart", from: [], to: [[ALI, { id: 8, name: "Nour", nameAr: null }]] },
                    { field: "periodLimits", from: [], to: [{ userId: ALI, periodIds: [MORNING] }] },
                    { field: "recurrence", from: null, to: "weekly:mon,wed" },
                    { field: "roleIds", from: [CASHIER], to: [] },
                    { field: "isActive", from: true, to: false },
                    { field: "registerId", from: null, to: { id: 4, name: null, nameAr: null } },
                ],
            },
        });

        expect(changes.map(({ from, to }) => [from, to])).toEqual([
            ["None", "Ali + Nour"],
            ["None", "Ali: Morning"],
            ["One-off", "Weekly: Mon, Wed"],
            ["Cashier", "None"],
            ["Active", "Inactive"],
            ["None", "#4"],
        ]);
    });

    it("falls back on the number of a person whose name wasn't saved", () => {
        expect(row({ userId: 12, userName: null }).user).toBe("#12");
    });

    it("names an untitled guide photo by where it is", () => {
        const subject = { branchSectionId: { id: 1, name: "Dairy fridge", nameAr: null }, folderId: { id: 2, name: "Top shelf", nameAr: null } };

        expect(row({ action: "guidePhoto.delete", details: { subject, changes: [] } }).item).toBe("Dairy fridge › Top shelf");
    });
});

describe("audit wording", () => {
    it.each(["en", "ar"] as const)("names every action and field in %s", (locale) => {
        const { actions, fields } = dictionaries[locale].audit;

        expect(AUDIT_ACTIONS.filter((action) => !actions[action])).toEqual([]);
        expect(AUDIT_FIELDS.filter((field) => !fields[field])).toEqual([]);
    });
});

describe("hasNoBranch", () => {
    it("is for the actions that never belong to one branch", () => {
        expect(["session.signIn", "session.signInFailed", "role.update", "sectionType.create", "user.create"].map((action) => hasNoBranch(action as never)))
            .toEqual([true, true, true, true, true]);
        expect(["shift.update", "user.addToBranch", "period.update", "branch.update"].map((action) => hasNoBranch(action as never)))
            .toEqual([false, false, false, false]);
    });
});
