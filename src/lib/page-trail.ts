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

/** How a page came to open: a plain link, the Back button, or the browser's own arrows (either way). */
type Move = "link" | "back" | "browser";

/** The trail once `href` has opened. A move back cuts it to that page rather than adding the page again. */
export function visit(trail: PageTrail, href: string, move: Move = "link"): PageTrail {
    if (move !== "link") {
        const index = trail.findLastIndex((page) => pageKey(page) === pageKey(href));
        if (index !== -1) return [...trail.slice(0, index), href];
    }
    // up from the only page: keeping it would send Back from the parent down again
    if (move === "back" && trail.length === 1) return [href];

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

/** The trail, plus what it takes to tell a move back from a plain visit. */
export interface Navigation {
    trail: PageTrail;
    /** The trail before the open page was added, to redo that visit. */
    trailBefore: PageTrail;
    /** A move back under way, until its page opens. */
    heading: { href: string; move: Move } | null;
}

export function startAt(href: string): Navigation {
    return { trail: [href], trailBefore: [], heading: null };
}

/** `href` has opened. */
export function open({ trail, heading }: Navigation, href: string): Navigation {
    const move = heading?.href === href ? heading.move : "link";
    return { trail: visit(trail, href, move), trailBefore: trail, heading: null };
}

/** The Back button was pressed, towards `href`. */
export function headBack(nav: Navigation, href: string): Navigation {
    return { ...nav, heading: { href, move: "back" } };
}

/**
 * The browser's own arrow led to `href`. The page may already be open by then (`openedByThis`),
 * recorded as a plain visit, so that visit is redone. One open from before is a move that stayed on
 * the page (`useBackTrap` closing a dialog), which changes nothing.
 */
export function browserMoved(nav: Navigation, href: string, openedByThis: boolean): Navigation {
    if (nav.trail.at(-1) !== href) return { ...nav, heading: { href, move: "browser" } };
    return openedByThis ? { ...nav, trail: visit(nav.trailBefore, href, "browser") } : nav;
}
