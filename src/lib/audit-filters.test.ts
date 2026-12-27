import { dictionaries } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { auditHref, describeFilters, hasReversedDates, quickRanges, type AuditFilterValues } from "@/lib/audit-filters";

const describeIn = (locale: Locale, values: AuditFilterValues, names: { branch?: string; user?: string } = {}) =>
    describeFilters(values, names, { t: dictionaries[locale], locale }).replace(/[\u2066-\u2069]/g, "");

describe("auditHref", () => {
    it("leaves out what isn't set", () => {
        expect(auditHref({ user: "7", action: undefined, from: "2026-12-01" })).toBe("/audit?user=7&from=2026-12-01");
        expect(auditHref({ user: undefined })).toBe("/audit");
    });
});

describe("quickRanges", () => {
    it("counts today as one of the days, across a month's end", () => {
        expect(quickRanges("2026-12-03")).toEqual([
            { key: "today", from: "2026-12-03", to: "2026-12-03" },
            { key: "last7Days", from: "2026-11-27", to: "2026-12-03" },
            { key: "last30Days", from: "2026-11-04", to: "2026-12-03" },
        ]);
    });
});

describe("hasReversedDates", () => {
    it("is only for a range that ends before it starts", () => {
        expect(hasReversedDates({ from: "2026-12-25", to: "2026-12-01" })).toBe(true);
        expect(hasReversedDates({ from: "2026-12-01", to: "2026-12-01" })).toBe(false);
        expect(hasReversedDates({ from: "2026-12-25" })).toBe(false);
        expect(hasReversedDates({ to: "2026-12-01" })).toBe(false);
    });
});

describe("describeFilters", () => {
    it("names the branch, person, action and dates", () => {
        expect(describeIn("en", { user: "7", action: "shift.update", from: "2026-12-01", to: "2026-12-25" }, { branch: "Hamra", user: "Ali" }))
            .toBe("Hamra, Ali, Edited a shift, 1 Dec 2026 – 25 Dec 2026");
    });

    it("says a single day once, and which way an open range runs", () => {
        expect(describeIn("en", { from: "2026-12-01", to: "2026-12-01" })).toBe("1 Dec 2026");
        expect(describeIn("en", { from: "2026-12-01" })).toBe("since 1 Dec 2026");
        expect(describeIn("en", { to: "2026-12-01" })).toBe("until 1 Dec 2026");
    });

    it("falls back on the number of a person who isn't in the list", () => {
        expect(describeIn("en", { user: "99" })).toBe("#99");
    });

    it("reads in Arabic", () => {
        expect(describeIn("ar", { from: "2026-12-01" }, { branch: "الحمرا" })).toMatch(/^الحمرا، منذ 1 .+ 2026$/);
    });
});
