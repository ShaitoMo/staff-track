/**
 * The pages the viewer has opened, oldest first, the open one last: what the in-app Back button
 * follows instead of the browser's history, which also holds every week browsed and every form saved.
 */
export type PageTrail = readonly string[];

/** Paths are relative; the origin only lets `URL` parse them. */
function parse(href: string): URL {
    return new URL(href, "http://app");
}

/** What makes two addresses the same page: the path, plus the open guide folder. A week, date or tab doesn't. */
function pageKey(href: string): string {
    const { pathname, searchParams } = parse(href);
    return `${pathname}#${searchParams.get("folder") ?? ""}`;
}

/** `/tasks/new`, `/tasks/5/edit`: a form, finished with once it is left. */
function isForm(href: string): boolean {
    return /^\/[^/]+\/(new|[^/]+\/edit)$/.test(parse(href).pathname);
}

/** One level up: a folder's section, a form's list, then the start page, which has nothing above it. */
function parentOf(href: string): string | null {
    const { pathname, searchParams } = parse(href);
    if (pathname === "/") return null;
    if (searchParams.has("folder")) return pathname;
    const [section, ...below] = pathname.split("/").filter(Boolean);
    return below.length > 0 ? `/${section}` : "/";
}

/**
 * The trail once `href` has opened. `returning` is for a move back (the Back button, or the browser's
 * own arrow): it cuts the trail to that page rather than adding it again.
 */
export function visit(trail: PageTrail, href: string, { returning = false } = {}): string[] {
    if (returning) {
        const index = trail.findLastIndex((page) => pageKey(page) === pageKey(href));
        if (index !== -1) return [...trail.slice(0, index), href];
        // up from the only page: keeping it would send Back from the parent down again
        if (trail.length === 1) return [href];
    }

    const current = trail.at(-1);
    const kept = current !== undefined && isForm(current) ? trail.slice(0, -1) : trail;
    const last = kept.at(-1);
    const samePage = last !== undefined && pageKey(last) === pageKey(href);
    return [...(samePage ? kept.slice(0, -1) : kept), href];
}

/** Where Back goes from the open page: the page before it, or one level up. Null on the start page with nothing before it. */
export function backHref(trail: PageTrail): string | null {
    const current = trail.at(-1);
    return trail.at(-2) ?? (current === undefined ? null : parentOf(current));
}
