import { cookies, headers } from "next/headers";
import { getLocale } from "@/i18n/server";
import { localizeNames } from "@/lib/bilingual";
import { throwApiError } from "@/lib/api-client";
import { localizeSchedule } from "@/lib/staff-schedule";
import type { BranchScheduleView } from "@/types/shift";

/** Resolves the current request's own origin, so a Server Component can call its own API routes. */
async function getOrigin(): Promise<string> {
    const requestHeaders = await headers();
    const host = requestHeaders.get("host");
    const protocol = requestHeaders.get("x-forwarded-proto")
        ?? (process.env.NODE_ENV === "production" ? "https" : "http");
    return `${protocol}://${host}`;
}

/** Calls one of this app's own /api/* routes from a Server Component, forwarding the session cookie. */
export async function fetchApi<T>(path: string): Promise<T> {
    const [origin, cookieStore] = await Promise.all([getOrigin(), cookies()]);
    const res = await fetch(`${origin}${path}`, {
        headers: { cookie: cookieStore.toString() },
        cache: "no-store",
    });

    if (!res.ok) {
        await throwApiError(res, `Request to ${path} failed (${res.status})`);
    }

    return res.json();
}

/** `fetchApi` for a list of branches or periods, each `name` in the viewer's language. For showing them: an edit form needs the names as typed. */
export async function fetchLocalized<T extends { name: string; nameAr: string | null }>(path: string): Promise<T[]> {
    const [items, locale] = await Promise.all([fetchApi<T[]>(path), getLocale()]);
    return localizeNames(items, locale);
}

/** One branch's schedule for the week starting `weekStart`, its branch and periods named in the viewer's language. */
export async function fetchSchedule(branchId: number, weekStart: string): Promise<BranchScheduleView> {
    const [schedule, locale] = await Promise.all([
        fetchApi<BranchScheduleView>(`/api/branches/${branchId}/schedule?week_start=${weekStart}`),
        getLocale(),
    ]);
    return localizeSchedule(schedule, locale);
}
