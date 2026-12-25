import { backHref, browserMoved, headBack, open, startAt, visit, type PageTrail } from "@/lib/page-trail";

/** The trail after opening these pages one after another through links. */
const walk = (first: string, ...rest: string[]) => rest.reduce<PageTrail>((trail, href) => visit(trail, href), [first]);

describe("page trail", () => {
    it("goes back to the page the viewer was just on", () => {
        expect(backHref(walk("/", "/attendance", "/guide"))).toBe("/attendance");
    });

    it("counts a page's weeks, dates and tabs as one page, and comes back to the last one seen", () => {
        const onSchedule = walk("/", "/schedule", "/schedule?week=2026-12-28", "/schedule?week=2027-01-04");
        expect(backHref(onSchedule)).toBe("/");
        expect(backHref(visit(onSchedule, "/guide"))).toBe("/schedule?week=2027-01-04");
    });

    it("counts each guide folder as its own page", () => {
        expect(backHref(walk("/guide", "/guide/3", "/guide/3?folder=8", "/guide/3?folder=9"))).toBe("/guide/3?folder=8");
    });

    it.each(["/tasks/new", "/tasks/5/edit"])("never goes back to a form that was left (%s)", (form) => {
        expect(backHref(walk("/", "/tasks", form))).toBe("/tasks");
        // saved: the form sends the viewer to its list
        expect(backHref(walk("/", "/tasks", form, "/tasks"))).toBe("/");
        // left through the menu
        expect(backHref(walk("/", "/tasks", form, "/guide"))).toBe("/tasks");
    });

    it("steps back one page at a time instead of bouncing between two", () => {
        const returned = visit(walk("/", "/attendance", "/guide"), "/attendance", "back");
        expect(backHref(returned)).toBe("/");
    });

    it("goes back to a page left through the menu, even when it was visited earlier", () => {
        expect(backHref(walk("/", "/attendance", "/guide", "/attendance"))).toBe("/guide");
    });

    it.each([
        ["/tasks/5/edit", "/tasks"],
        ["/tasks/new", "/tasks"],
        ["/guide/3?folder=8", "/guide/3"],
        ["/guide/3", "/guide"],
        ["/schedule?week=2026-12-28", "/"],
        ["/", null],
    ])("goes up one level from %s when it is the first page opened", (href, parent) => {
        expect(backHref([href])).toBe(parent);
    });

    it("has nowhere further to go after going up to the start page", () => {
        expect(backHref(visit(["/guide"], "/", "back"))).toBeNull();
    });
});

describe("the browser's own arrows", () => {
    /** Next may open the page before or after the Back button hears of the move. */
    const orders = [
        ["before the page opens", (nav: ReturnType<typeof startAt>, href: string) => open(browserMoved(nav, href, false), href)],
        ["after the page opened", (nav: ReturnType<typeof startAt>, href: string) => browserMoved(open(nav, href), href, true)],
    ] as const;

    it.each(orders)("steps back and forward again, heard of %s", (_, move) => {
        const onGuide = open(startAt("/attendance"), "/guide");
        const returned = move(onGuide, "/attendance");
        expect(backHref(returned.trail)).toBe("/");
        expect(backHref(move(returned, "/guide").trail)).toBe("/attendance");
    });

    it("changes nothing when the move stays on the page, as when it closes a dialog", () => {
        const nav = open(open(open(startAt("/"), "/attendance"), "/guide"), "/attendance");
        expect(backHref(browserMoved(nav, "/attendance", false).trail)).toBe("/guide");
    });
});

describe("the Back button", () => {
    it("returns to the page it points at, once", () => {
        const onGuide = open(open(startAt("/"), "/attendance"), "/guide");
        const returned = open(headBack(onGuide, "/attendance"), "/attendance");
        expect(backHref(returned.trail)).toBe("/");
        // the next link is a plain visit again
        expect(backHref(open(returned, "/tasks").trail)).toBe("/attendance");
    });
});
