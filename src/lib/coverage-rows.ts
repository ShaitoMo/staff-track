import { CoverageRequirementView } from "@/types/coverage-requirement";
import { intlLocale, type Locale } from "@/i18n/locales";
import { toDateOnlyString } from "@/types/date-only";
import { Role } from "@/types/role";
import { ShiftPeriodView } from "@/types/shift-period";

const MS_PER_DAY = 86_400_000;
const DAYS_IN_WEEK = 7;

export function addDays(dateString: string, days: number): string {
    return toDateOnlyString(new Date(new Date(`${dateString}T00:00:00.000Z`).getTime() + days * MS_PER_DAY));
}

/** The seven days from `weekStart`, as 'YYYY-MM-DD' strings. */
export function weekDates(weekStart: string): string[] {
    return Array.from({ length: DAYS_IN_WEEK }, (_, index) => addDays(weekStart, index));
}

/** The Monday on or before the given 'YYYY-MM-DD' day, so the week always reads Monday to Sunday. */
export function mondayOf(dateString: string): string {
    const weekday = new Date(`${dateString}T00:00:00.000Z`).getUTCDay();
    return addDays(dateString, -((weekday + 6) % DAYS_IN_WEEK));
}

function dayParts(dateString: string, locale: Locale): { weekday: string; day: string; month: string } {
    const parts = new Intl.DateTimeFormat(intlLocale(locale), {
        weekday: "short",
        day: "numeric",
        month: "short",
        timeZone: "UTC",
    }).formatToParts(new Date(`${dateString}T00:00:00.000Z`));
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";

    return { weekday: part("weekday"), day: part("day"), month: part("month") };
}

/** 'Mon 28 Sep' ('الاثنين 28 أيلول'), in UTC so a calendar day never slips with the viewer's time zone. */
export function formatDay(dateString: string, locale: Locale): string {
    const { weekday, day, month } = dayParts(dateString, locale);
    return `${weekday} ${day} ${month}`;
}

/** The weekday and the day of the month apart, for a header that stacks them. */
export function formatDayStacked(dateString: string, locale: Locale): { weekday: string; day: string } {
    const { weekday, day } = dayParts(dateString, locale);
    return { weekday, day };
}

/** '28 Sep' ('28 أيلول'): formatDay without the weekday. */
export function formatDayMonth(dateString: string, locale: Locale): string {
    const { day, month } = dayParts(dateString, locale);
    return `${day} ${month}`;
}

/** '28 Sep – 4 Oct', so both ends read 'Sep' like the rest of the app. */
export function formatWeekRange(weekStart: string, locale: Locale): string {
    return `${formatDayMonth(weekStart, locale)} – ${formatDayMonth(addDays(weekStart, DAYS_IN_WEEK - 1), locale)}`;
}

/** 'Dec' ('كانون الأول') for a 'YYYY-MM' month. */
export function formatMonthShort(month: string, locale: Locale): string {
    return dayParts(`${month}-01`, locale).month;
}

/** 'December 2026' ('كانون الأول 2026') for a 'YYYY-MM' month. */
export function formatMonth(month: string, locale: Locale): string {
    return new Intl.DateTimeFormat(intlLocale(locale), { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00.000Z`));
}

/** The largest headcount the page accepts; far below the database's integer limit, well above any real shift. */
export const MAX_REQUIRED_COUNT = 999;

/** A whole number from 0 to MAX_REQUIRED_COUNT; anything else (blank, negative, decimal, text) is not valid. */
export function parseRequiredCount(input: string): number | null {
    const trimmed = input.trim();
    if (!/^\d+$/.test(trimmed)) return null;

    const count = Number(trimmed);
    return count <= MAX_REQUIRED_COUNT ? count : null;
}

export interface GridCell {
    periodId: number;
    requirementId: number | null;
    requiredCount: number | null;
}

export interface GridRow {
    roleId: number;
    roleName: string;
    cells: GridCell[];
}

/** One row per role, one cell per period, in the periods' order. A cell with no requirement row is null, not 0. */
export function buildRequirementGrid(
    roles: Role[],
    periods: ShiftPeriodView[],
    requirements: CoverageRequirementView[],
): GridRow[] {
    const byRolePeriod = new Map(
        requirements.map((requirement) => [`${requirement.role.roleId}:${requirement.period.periodId}`, requirement]),
    );

    return [...roles]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((role) => ({
            roleId: role.roleId,
            roleName: role.name,
            cells: periods.map((period) => {
                const requirement = byRolePeriod.get(`${role.roleId}:${period.periodId}`);
                return {
                    periodId: period.periodId,
                    requirementId: requirement?.requirementId ?? null,
                    requiredCount: requirement?.requiredCount ?? null,
                };
            }),
        }));
}

export function sortPeriods(periods: ShiftPeriodView[]): ShiftPeriodView[] {
    return [...periods].sort((a, b) => a.sortOrder - b.sortOrder || a.defaultStart.localeCompare(b.defaultStart));
}
