import { AuditEntryDialog } from "@/components/audit/audit-entry-dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getDictionary } from "@/i18n/server";
import type { AuditRow } from "@/lib/audit-rows";

interface AuditListProps {
    rows: AuditRow[];
    /** Only failed sign-ins are listed: they have no branch or details, and the address they came from is what tells them apart. */
    failedSignIns: boolean;
}

/** What was acted on, its day and hours on a line of their own so a narrow column never cuts a time short. */
function Item({ row }: { row: AuditRow }) {
    return (
        <>
            {row.itemName !== null ? <div className="line-clamp-2 break-words">{row.itemName}</div> : null}
            {row.itemWhen !== null ? <div className="whitespace-nowrap text-muted-foreground">{row.itemWhen}</div> : null}
        </>
    );
}

function IpAddress({ ip }: { ip: string | null }) {
    return ip === null ? null : <bdi dir="ltr" className="font-mono">{ip}</bdi>;
}

/** For wide screens; AuditCards shows the same rows on a phone. */
export async function AuditTable({ rows, failedSignIns }: AuditListProps) {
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
                        <TableHead>{failedSignIns ? t.audit.numberTried : t.audit.item}</TableHead>
                        {failedSignIns ? <TableHead>{t.audit.ip}</TableHead> : (
                            <>
                                <TableHead>{t.audit.branch}</TableHead>
                                <TableHead>{t.audit.details}</TableHead>
                            </>
                        )}
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map((row) => (
                        <TableRow key={row.auditId}>
                            <TableCell className="font-mono text-muted-foreground">{row.time}</TableCell>
                            <TableCell>
                                {row.user !== null ? <bdi>{row.user}</bdi> : <span className="text-muted-foreground">{t.audit.nobody}</span>}
                            </TableCell>
                            {/* relative: the button inside covers the whole cell */}
                            <TableCell className="relative"><AuditEntryDialog row={row} /></TableCell>
                            <TableCell className="max-w-80 whitespace-normal"><Item row={row} /></TableCell>
                            {failedSignIns ? <TableCell><IpAddress ip={row.ip} /></TableCell> : (
                                <>
                                    <TableCell><bdi>{row.branch}</bdi></TableCell>
                                    <TableCell className="max-w-72 min-w-48 whitespace-normal text-muted-foreground">
                                        {row.summary !== null ? <div className="line-clamp-3 break-words">{row.summary}</div> : null}
                                    </TableCell>
                                </>
                            )}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
}

export async function AuditCards({ rows, failedSignIns }: AuditListProps) {
    const t = await getDictionary();

    return (
        <div className="flex flex-col gap-3 md:hidden">
            {rows.map((row) => (
                // relative: the button inside covers the whole card
                <Card key={row.auditId} className="relative">
                    <CardContent className="flex flex-col gap-1 text-sm">
                        <AuditEntryDialog row={row} />
                        <Item row={row} />
                        {failedSignIns ? <div><IpAddress ip={row.ip} /></div> : null}
                        {row.summary !== null ? <div className="break-words text-muted-foreground">{row.summary}</div> : null}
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
