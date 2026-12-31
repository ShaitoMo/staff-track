import Link from "next/link";
import { LinkPending } from "@/components/profile/link-pending";
import { cn } from "@/lib/utils";

/** One titled box of an overview, with a note or link facing its title. */
export function Panel({ id, title, aside, children, className, heading: Heading = "h3" }: { id: string; title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string; heading?: "h2" | "h3" }) {
    return (
        <section aria-labelledby={id} className={cn("flex min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-card", className)}>
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 px-4 py-2">
                <Heading id={id} className="text-base font-medium">{title}</Heading>
                {aside}
            </div>
            {children}
        </section>
    );
}

/** What a box says when it has no rows. */
export function NoRows({ children }: { children: React.ReactNode }) {
    return <p className="border-t border-border px-4 py-6 text-sm text-muted-foreground">{children}</p>;
}

/** 'View all 7 tasks', beside a box's title. */
export function PanelLink({ href, children }: { href: string; children: React.ReactNode }) {
    return (
        <Link href={href} scroll={false} className="inline-flex items-center text-sm text-primary underline-offset-4 hover:underline [@media(pointer:coarse)]:min-h-11">
            <LinkPending>{children}</LinkPending>
        </Link>
    );
}

export interface PanelRow {
    key: string;
    title: React.ReactNode;
    /** The quieter line under the title. */
    detail: React.ReactNode;
    result: React.ReactNode;
}

/** Two-line rows with how each turned out at the end. */
export function PanelRows({ rows }: { rows: PanelRow[] }) {
    return (
        <ul className="divide-y divide-border border-t border-border">
            {rows.map(({ key, title, detail, result }) => (
                <li key={key} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <div className="min-w-0">
                        <div className="font-medium">{title}</div>
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">{detail}</div>
                    </div>
                    <div className="flex max-w-[50%] shrink-0 flex-wrap items-center justify-end gap-x-2 gap-y-1 text-end">{result}</div>
                </li>
            ))}
        </ul>
    );
}

/** A box's figures in a row: small label, large number, and what the number adds up to. */
export function Figures({ items }: { items: { label: string; value: React.ReactNode; hint?: string }[] }) {
    return (
        <dl className={cn("grid gap-x-6 gap-y-3 px-4 pb-4 sm:flex sm:flex-wrap sm:gap-x-8", items.length % 3 === 0 ? "grid-cols-3" : "grid-cols-2")}>
            {items.map(({ label, value, hint }) => (
                <div key={label}>
                    <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
                    <dd className="text-2xl leading-tight font-semibold tabular-nums">{value}</dd>
                    {hint !== undefined ? <dd className="text-xs text-muted-foreground">{hint}</dd> : null}
                </div>
            ))}
        </dl>
    );
}
