import { StatusBadge } from "@/components/attendance/attendance-status";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getDictionary } from "@/i18n/server";
import { AttendanceRow } from "@/lib/attendance-rows";
import { cn } from "@/lib/utils";

/**
 * Wider screens: one person's shifts as a table, scheduled and clocked times side by side. The same
 * `lead` (the day) and `extra` as ShiftList, which shows these rows on a phone.
 */
export async function ShiftTable({
    rows,
    today,
    caption,
    lead,
    extra,
}: {
    rows: AttendanceRow[];
    today: string;
    caption: string;
    lead: (row: AttendanceRow) => React.ReactNode;
    extra?: (row: AttendanceRow) => React.ReactNode;
}) {
    const t = await getDictionary();

    return (
        <div className="hidden overflow-x-auto rounded-lg border border-border bg-card md:block">
            <Table>
                <TableCaption className="sr-only">{caption}</TableCaption>
                <TableHeader>
                    <TableRow>
                        <TableHead scope="col">{t.attendance.dayHeading}</TableHead>
                        <TableHead scope="col">{t.attendance.scheduled}</TableHead>
                        <TableHead scope="col">{t.attendance.in}</TableHead>
                        <TableHead scope="col">{t.attendance.out}</TableHead>
                        <TableHead scope="col">{t.attendance.statusHeading}</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map((row) => (
                        <TableRow key={row.shiftId} className={cn(row.shiftDate === today && "bg-muted")}>
                            <TableCell>
                                <span className="flex items-center gap-2">{lead(row)}</span>
                            </TableCell>
                            <TableCell className="font-mono tabular-nums"><bdi dir="ltr">{row.scheduled}</bdi></TableCell>
                            <TableCell className="font-mono tabular-nums">{row.clockIn ?? "—"}</TableCell>
                            <TableCell className="font-mono tabular-nums">{row.clockOut ?? "—"}</TableCell>
                            <TableCell className="whitespace-normal">
                                <div className="flex flex-col items-start gap-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <StatusBadge status={row.status} detail={row.detail} />
                                    </div>
                                    {extra?.(row)}
                                </div>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
}
