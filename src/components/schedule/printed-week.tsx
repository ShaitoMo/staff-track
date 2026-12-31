import { DayHeading } from "@/components/schedule/day-heading";
import { PeriodHours } from "@/components/schedule/period-hours";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getI18n } from "@/i18n/server";
import { RoleCell, RoleRow } from "@/lib/schedule-grid";
import { ShiftPeriodView } from "@/types/shift-period";

const hasPeople = (row: RoleRow) => row.cells.some((cell) => cell.people.length > 0);

/**
 * The week as saved, on paper only: who works each slot, on one landscape page. Periods, then roles,
 * days across, like the grid on screen. Paper shows only who works, so a role nobody has this week
 * (and a period left with none) is dropped, and nothing says what is still needed or which day is today.
 */
export async function PrintedWeek({ dates, periods, roleRows }: { dates: string[]; periods: ShiftPeriodView[]; roleRows: RoleRow[] }) {
    const { t, locale } = await getI18n();
    const groups = periods.flatMap((period) => {
        const rows = roleRows.filter((row) => row.periodId === period.periodId && hasPeople(row));
        return rows.length === 0 ? [] : [{ period, rows }];
    });

    if (groups.length === 0) return null;

    return (
        <div className="hidden print:block">
            <Table className="table-fixed text-xs">
                <TableCaption className="sr-only">{t.schedule.rosterCaption}</TableCaption>
                <colgroup>
                    <col className="w-24" />
                    {dates.map((date) => <col key={date} />)}
                </colgroup>
                <TableHeader>
                    <TableRow>
                        <TableHead scope="col" className="border-e border-border"><span className="sr-only">{t.schedule.role}</span></TableHead>
                        {dates.map((date) => (
                            <TableHead key={date} scope="col" className="h-auto py-1 leading-tight whitespace-nowrap">
                                <DayHeading date={date} locale={locale} />
                            </TableHead>
                        ))}
                    </TableRow>
                </TableHeader>
                {groups.map(({ period, rows }) => (
                    // one body per period, so a printed page never splits a shift across two sheets
                    <TableBody key={period.periodId} className="break-inside-avoid border-t border-border first-of-type:border-t-0">
                        <TableRow>
                            <TableHead scope="colgroup" colSpan={dates.length + 1} className="h-7 pt-2 font-semibold text-foreground">
                                <span className="inline-flex items-baseline gap-2">
                                    <bdi>{period.name}</bdi>
                                    <PeriodHours period={period} />
                                </span>
                            </TableHead>
                        </TableRow>
                        {rows.map((row) => (
                            <TableRow key={row.roleId}>
                                <TableHead scope="row" className="h-auto border-e border-border py-1 align-top font-medium whitespace-normal capitalize">
                                    <bdi>{row.roleName}</bdi>
                                </TableHead>
                                {row.cells.map((cell) => (
                                    <TableCell key={cell.date} className="py-1 align-top whitespace-normal"><Names cell={cell} /></TableCell>
                                ))}
                            </TableRow>
                        ))}
                    </TableBody>
                ))}
            </Table>
        </div>
    );
}

/** Each name with its register when it has one; a dash where nobody works. */
function Names({ cell }: { cell: RoleCell }) {
    if (cell.people.length === 0) return <span className="text-muted-foreground">—</span>;

    return (
        <ul className="flex flex-col gap-0.5">
            {cell.people.map((person) => (
                <li key={person.shiftId} className="leading-snug">
                    <span className="block"><bdi>{person.name}</bdi></span>
                    {person.registerName !== null ? <span className="block text-xs text-muted-foreground"><bdi>{person.registerName}</bdi></span> : null}
                </li>
            ))}
        </ul>
    );
}
