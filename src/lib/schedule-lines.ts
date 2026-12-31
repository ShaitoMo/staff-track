import { RoleCell, RoleRow, SchedulePerson } from "@/lib/schedule-grid";

/** One box of the schedule: someone in it, a position still short of a person, or room for an extra one. */
export type Seat =
    | { kind: "person"; person: SchedulePerson }
    | { kind: "short" }
    | { kind: "spare" };

/** The line each shift sits on within its role's rows, by shift id. */
export type ShiftLines = Map<number, number>;

const positionsIn = (cell: RoleCell) => cell.people.length + cell.shortfall;

/**
 * A line per person across the week where it fits, so a name reads straight along its row: whoever
 * works most days picks first. On a day their line is taken they get the first free one.
 */
export function assignLines(rows: RoleRow[]): ShiftLines {
    const lines: ShiftLines = new Map();

    for (const row of rows) {
        const height = Math.max(0, ...row.cells.map(positionsIn));
        const taken = row.cells.map(() => new Set<number>());
        const byUser = new Map<number, { name: string; shifts: { shiftId: number; day: number }[] }>();
        row.cells.forEach((cell, day) => {
            for (const { userId, shiftId, name } of cell.people) {
                const entry = byUser.get(userId) ?? { name, shifts: [] };
                entry.shifts.push({ shiftId, day });
                byUser.set(userId, entry);
            }
        });

        const people = [...byUser.values()].toSorted((a, b) => b.shifts.length - a.shifts.length || a.name.localeCompare(b.name));
        const lineNumbers = Array.from({ length: height }, (_, line) => line);
        for (const { shifts } of people) {
            const own = lineNumbers.find((line) => shifts.every(({ day }) => !taken[day].has(line)));
            for (const { shiftId, day } of shifts) {
                const line = own !== undefined && !taken[day].has(own) ? own : firstFree(taken[day]);
                taken[day].add(line);
                lines.set(shiftId, line);
            }
        }
    }

    return lines;
}

function firstFree(taken: Set<number>): number {
    let line = 0;
    while (taken.has(line)) line += 1;
    return line;
}

/**
 * A role's rows as boxes, line by line and day by day. People keep their line in `lines` (someone
 * without one takes the first free), the positions still short fill the gaps from the top, and the
 * rest are spare. `extra` adds that many empty lines below; there is always at least one line.
 */
export function layOutSeats(row: RoleRow, lines: ShiftLines, extra = 0): Seat[][] {
    const days = row.cells.map((cell) => {
        const seats = new Map<number, Seat>();
        const unplaced: SchedulePerson[] = [];
        for (const person of cell.people) {
            const line = lines.get(person.shiftId);
            if (line === undefined || seats.has(line)) unplaced.push(person);
            else seats.set(line, { kind: "person", person });
        }
        const next = () => firstFree(new Set(seats.keys()));
        for (const person of unplaced) seats.set(next(), { kind: "person", person });
        for (let missing = 0; missing < cell.shortfall; missing += 1) seats.set(next(), { kind: "short" });
        return seats;
    });

    const height = Math.max(1, ...days.flatMap((seats) => [...seats.keys()].map((line) => line + 1))) + extra;
    return Array.from({ length: height }, (_, line) => days.map((seats) => seats.get(line) ?? { kind: "spare" }));
}
