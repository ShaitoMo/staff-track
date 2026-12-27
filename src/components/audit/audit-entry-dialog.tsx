"use client";

import type { ReactNode } from "react";
import { ChevronRightIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useT } from "@/i18n/client";
import type { AuditChangeRow, AuditRow } from "@/lib/audit-rows";

function Fact({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex flex-col gap-0.5">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm break-words">{children}</dd>
        </div>
    );
}

/** An entry's changes are all edits, all new values or all removed ones, so the first says which. */
function changesHeading([first]: AuditChangeRow[], t: ReturnType<typeof useT>): string {
    if (first.from === null) return t.audit.created;
    return first.to === null ? t.audit.removed : t.audit.changes;
}

/**
 * The action's name, everywhere it appears: pressing it opens the whole entry, with the IP address. Its
 * press area fills the nearest `relative` ancestor (the table cell, the phone card), and the chevron says it opens.
 */
export function AuditEntryDialog({ row }: { row: AuditRow }) {
    const t = useT();

    return (
        <Dialog>
            <DialogTrigger
                render={
                    <button
                        type="button"
                        className="flex w-full cursor-pointer items-center justify-between gap-2 text-start font-medium underline-offset-2 after:absolute after:inset-0 hover:underline"
                    />
                }
            >
                <span>
                    {row.action}
                    {/* fifty rows can share an action, so its name alone wouldn't tell two buttons apart */}
                    <span className="sr-only">{["", row.item, row.time].filter((part) => part !== null).join(t.common.listSeparator)}</span>
                </span>
                <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
            </DialogTrigger>
            <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="pe-6">{row.action}</DialogTitle>
                </DialogHeader>
                <dl className="grid grid-cols-2 gap-3">
                    <Fact label={t.audit.time}>{row.time}</Fact>
                    <Fact label={t.audit.user}><bdi>{row.user ?? t.audit.nobody}</bdi></Fact>
                    {row.item !== null ? <Fact label={t.audit.item}>{row.item}</Fact> : null}
                    {row.branch !== null ? <Fact label={t.audit.branch}><bdi>{row.branch}</bdi></Fact> : null}
                    {row.ip !== null ? <Fact label={t.audit.ip}><bdi dir="ltr" className="font-mono">{row.ip}</bdi></Fact> : null}
                    {row.totals !== null ? <Fact label={t.audit.details}>{row.totals}</Fact> : null}
                </dl>
                {row.changes.length > 0 ? (
                    <section className="flex flex-col gap-2 border-t border-border pt-3">
                        <h3 className="text-sm font-medium">{changesHeading(row.changes, t)}</h3>
                        <dl className="flex flex-col gap-2">
                            {row.changes.map(({ label, from, to }, index) => (
                                // the same label can appear twice, and the list never changes
                                <Fact key={index} label={label}>
                                    {from !== null && to !== null ? (
                                        <><span className="text-muted-foreground">{from}</span> {t.audit.arrow} {to}</>
                                    ) : from ?? to}
                                </Fact>
                            ))}
                        </dl>
                    </section>
                ) : null}
                {row.items.length > 0 ? (
                    <section className="flex flex-col gap-2 border-t border-border pt-3">
                        <h3 className="text-sm font-medium">{t.audit.shifts}</h3>
                        <ul className="divide-y divide-border">
                            {row.items.map(({ kind, item, summary }, index) => (
                                <li key={index} className="flex items-start gap-2 py-2 text-sm">
                                    <Badge variant="outline">{kind}</Badge>
                                    <div className="min-w-0">
                                        <div>{item}</div>
                                        {summary !== null ? <div className="text-muted-foreground">{summary}</div> : null}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </section>
                ) : null}
            </DialogContent>
        </Dialog>
    );
}
