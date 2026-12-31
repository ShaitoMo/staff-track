import { assignLines, layOutSeats, Seat } from "@/lib/schedule-lines";
import { RoleRow, SchedulePerson } from "@/lib/schedule-grid";

let nextId = 1;
const userIds = new Map<string, number>();

function person(name: string): SchedulePerson {
    if (!userIds.has(name)) userIds.set(name, userIds.size + 1);
    return { shiftId: nextId++, userId: userIds.get(name)!, roleId: 1, name, registerId: null, registerName: null };
}

/** One role's row: each day is the names on it and how many it needs. */
function row(...days: [names: string[], required: number][]): RoleRow {
    return {
        roleId: 1,
        roleName: "cashier",
        periodId: 1,
        periodName: "Morning",
        cells: days.map(([names, required], index) => ({
            date: `2026-12-${28 + index}`,
            people: names.map(person),
            required,
            scheduled: names.length,
            shortfall: Math.max(0, required - names.length),
        })),
    };
}

const show = (seats: Seat[][]) => seats.map((line) => line.map((seat) => (seat.kind === "person" ? seat.person.name : seat.kind)));

describe("schedule lines", () => {
    it("keeps each person on one line across the week, with the gaps in between", () => {
        const week = row([["Lara", "Ziad"], 3], [["Joelle", "Omar", "Ziad"], 3], [["Omar"], 3], [["Joelle"], 3]);

        expect(show(layOutSeats(week, assignLines([week])))).toEqual([
            ["Lara", "Joelle", "short", "Joelle"],
            ["short", "Omar", "Omar", "short"],
            ["Ziad", "Ziad", "short", "short"],
        ]);
    });

    it("gives a day needing fewer people spare boxes, not short ones", () => {
        const week = row([["Ali", "Elie"], 1], [[], 1]);

        expect(show(layOutSeats(week, assignLines([week])))).toEqual([["Ali", "short"], ["Elie", "spare"]]);
    });

    it("never drops anyone when lines clash", () => {
        const week = row([["A", "B"], 0], [["B", "C"], 0], [["A", "C"], 0]);
        const names = show(layOutSeats(week, assignLines([week])));

        [["A", "B"], ["B", "C"], ["A", "C"]].forEach((expected, day) => {
            expect(names.map((line) => line[day]).filter((name) => name !== "spare").toSorted()).toEqual(expected);
        });
    });

    it("puts an added person on the line they were added to, and leaves the others where they were", () => {
        const week = row([["Omar"], 3]);
        const lines = assignLines([week]);
        const joelle = person("Joelle");
        lines.set(joelle.shiftId, 2);
        const after: RoleRow = { ...week, cells: [{ ...week.cells[0], people: [joelle, ...week.cells[0].people], scheduled: 2, shortfall: 1 }] };

        expect(show(layOutSeats(after, lines))).toEqual([["Omar"], ["short"], ["Joelle"]]);
    });

    it("has a line even for a role nothing needs, and more on request", () => {
        const week = row([[], 0]);

        expect(show(layOutSeats(week, new Map()))).toEqual([["spare"]]);
        expect(show(layOutSeats(week, new Map(), 1))).toEqual([["spare"], ["spare"]]);
    });
});
