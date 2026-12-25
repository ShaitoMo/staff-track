import { AuditEntryDialog } from "@/components/audit/audit-entry-dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getDictionary } from "@/i18n/server";
import type { AuditRow } from "@/lib/audit-rows";

/** For wide screens; AuditCards shows the same rows on a phone. */
export async function AuditTable({ rows }: { rows: AuditRow[] }) {
    const t = await getDictionary();

    return (
        <div className="hidden rounded-lg border border-border bg-card md:block">
            <Table>
                <TableCaption className="sr-only">{t.audit.caption}</TableCaption>
                <TableHeader>
                    <TableRow>
                        <TableHead>{t.audit.time}</TableHead>
                        <TableHead>{t.audit.user}</TableHead>
                        <TableHead>{t.audit.action}</TableHead>
                        <TableHead>{t.audit.item}</TableHead>
                        <TableHead>{t.audit.branch}</TableHead>
                        <TableHead>{t.audit.details}</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map((row) => (
                        <TableRow key={row.auditId}>
                            <TableCell className="tabular-nums text-muted-foreground">{row.time}</TableCell>
                            <TableCell>
                                {row.user !== null ? <bdi>{row.user}</bdi> : <span className="text-muted-foreground">{t.audit.nobody}</span>}
                            </TableCell>
                            <TableCell><AuditEntryDialog row={row} /></TableCell>
                            <TableCell className="max-w-80 truncate">{row.item}</TableCell>
                            <TableCell><bdi>{row.branch}</bdi></TableCell>
                            <TableCell className="max-w-72 truncate text-muted-foreground">{row.summary}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
}

export async function AuditCards({ rows }: { rows: AuditRow[] }) {
    const t = await getDictionary();

    return (
        <div className="flex flex-col gap-3 md:hidden">
            {rows.map((row) => (
                <Card key={row.auditId}>
                    <CardContent className="flex flex-col gap-1 text-sm">
                        <AuditEntryDialog row={row} />
                        {row.item !== null ? <div>{row.item}</div> : null}
                        {row.summary !== null ? <div className="text-muted-foreground">{row.summary}</div> : null}
                        <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                            <bdi>{row.user ?? t.audit.nobody}</bdi>
                            {row.branch !== null ? <bdi>{row.branch}</bdi> : null}
                            <span>{row.time}</span>
                        </div>
                    </CardContent>
                </Card>
            ))}
        </div>
    );
}
