import type { Dictionary } from "@/i18n/dictionaries";
import { isolate, type Locale } from "@/i18n/locales";
import { addDays, formatDayMonth } from "@/lib/coverage-rows";
import type { AuditAction } from "@/types/audit";

/** The audit page's address params, as chosen; one left out isn't filtered on. Dates are 'YYYY-MM-DD'. */
export interface AuditFilterValues {
    user?: string;
    action?: AuditAction;
    from?: string;
    to?: string;
}

export const FAILED_SIGN_INS: AuditAction = "session.signInFailed";

/** The audit page with these filters on, back on page 1. */
export function auditHref(values: AuditFilterValues): string {
    const set = Object.entries(values).filter((entry): entry is [string, string] => entry[1] !== undefined);
    return set.length === 0 ? "/audit" : `/audit?${new URLSearchParams(set)}`;
}

/** The one-press date ranges, each ending today and counting it. */
export function quickRanges(today: string): { key: "today" | "last7Days" | "last30Days"; from: string; to: string }[] {
    return [
        { key: "today", from: today, to: today },
        { key: "last7Days", from: addDays(today, -6), to: today },
        { key: "last30Days", from: addDays(today, -29), to: today },
    ];
}

/** A range that ends before it starts matches nothing, which would read as "nothing happened". */
export function hasReversedDates({ from, to }: AuditFilterValues): boolean {
    return from !== undefined && to !== undefined && from > to;
}

/** '25 Dec 2026': with its year, since any year can be typed into the filter. */
export function formatFilterDate(date: string, locale: Locale): string {
    return `${formatDayMonth(date, locale)} ${date.slice(0, 4)}`;
}

function describeDates({ from, to }: AuditFilterValues, t: Dictionary, locale: Locale): string | null {
    if (from !== undefined && to !== undefined) {
        const [first, last] = [formatFilterDate(from, locale), formatFilterDate(to, locale)];
        return from === to ? first : `${first} – ${last}`;
    }
    if (from !== undefined) return t.audit.since(formatFilterDate(from, locale));
    return to === undefined ? null : t.audit.until(formatFilterDate(to, locale));
}

/** Everything the list is narrowed by, in words: "Hamra, Ali, Edited a shift, 1 Dec 2026 – 25 Dec 2026". */
export function describeFilters(
    values: AuditFilterValues,
    names: { branch?: string; user?: string },
    { t, locale }: { t: Dictionary; locale: Locale },
): string {
    return [
        names.branch === undefined ? null : isolate(names.branch),
        values.user === undefined ? null : isolate(names.user ?? `#${values.user}`),
        values.action === undefined ? null : t.audit.actions[values.action],
        describeDates(values, t, locale),
    ].filter((part) => part !== null).join(t.common.listSeparator);
}
