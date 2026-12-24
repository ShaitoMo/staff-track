import { backHref, visit } from "@/lib/page-trail";

/** The trail after opening these pages one after another through links. */
const walk = (first: string, ...rest: string[]) => rest.reduce<string[]>((trail, href) => visit(trail, href), [first]);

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
        const returned = visit(walk("/", "/attendance", "/guide"), "/attendance", { returning: true });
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
        expect(backHref(visit(["/guide"], "/", { returning: true }))).toBeNull();
    });
});
