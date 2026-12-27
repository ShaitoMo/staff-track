"use client";

import Link from "next/link";
import { UnsavedChangesGuard } from "@/components/layout/unsaved-changes";
import { Button, buttonVariants } from "@/components/ui/button";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

/**
 * A page form as one card: sections under rules, the submit button in a footer. It fills the page
 * column (the shell sets that width), so short fields share a row instead of stretching. On a touch
 * screen the text fields and pickers grow to a 44px target; a mouse keeps the compact 32px.
 * Pass `dirty` to ask before the page is left with unsaved changes (see `UnsavedChangesGuard`).
 */
export function FormCard({ children, dirty, ...props }: Omit<React.ComponentProps<"form">, "className"> & { dirty?: boolean }) {
    return (
        <>
            {/* outside the form, so clicks in its portaled dialog never bubble into it */}
            {dirty !== undefined ? <UnsavedChangesGuard dirty={dirty} /> : null}
            <form noValidate className="w-full" {...props}>
                <div className="rounded-xl bg-card ring-1 ring-foreground/10 [@media(pointer:coarse)]:**:data-[slot=input]:h-11! [@media(pointer:coarse)]:**:data-[slot=select-trigger]:h-11!">
                    {children}
                </div>
            </form>
        </>
    );
}

/** Form-level messages (a rejected save, a partial success), above the first section. */
export function FormAlerts({ children }: { children: React.ReactNode }) {
    return <div className="flex flex-col gap-3 px-4 pt-4 sm:px-6 sm:pt-6">{children}</div>;
}

/**
 * One section: its name in a narrow left column from `md` up, the fields to the right; on a phone,
 * the name above. The legend floats so it leaves the fieldset's border and sits in the grid like any
 * other box (HTML: a floated legend isn't the "rendered legend"). Pass `className` to lay the fields
 * out, e.g. `lg:grid-cols-3` to put short pickers side by side. Both grids start from one shrinkable
 * column, so a wide table inside scrolls in its own box instead of widening the page on a phone.
 */
export function FormSection({ legend, className, children }: { legend: string; className?: string; children: React.ReactNode }) {
    return (
        <FieldSet className="grid min-w-0 grid-cols-1 gap-x-8 gap-y-4 border-t border-border px-4 py-6 first-of-type:border-t-0 sm:px-6 md:grid-cols-[10rem_minmax(0,1fr)]">
            <FieldLegend className="float-start mb-0 font-semibold">{legend}</FieldLegend>
            <div className={cn("grid min-w-0 grid-cols-1 content-start items-start gap-x-4 gap-y-5", className)}>{children}</div>
        </FieldSet>
    );
}

/** The end of the reading path, under its own rule. Its buttons grow to 44px on a touch screen, like the fields. */
export function FormFooter({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-4 sm:px-6 [@media(pointer:coarse)]:*:data-[slot=button]:h-11">
            {children}
        </div>
    );
}

/**
 * Discard, beside an edit page's Save: back to the list at `href` without saving. A link, so the
 * card's `UnsavedChangesGuard` asks first, as for any other link. Off until there is something to discard.
 */
export function DiscardLink({ href, dirty }: { href: string; dirty: boolean }) {
    const t = useT();
    if (!dirty) {
        return <Button type="button" variant="outline" disabled>{t.common.discardChanges.discard}</Button>;
    }
    return (
        <Link href={href} data-slot="button" className={cn(buttonVariants({ variant: "outline" }))}>
            {t.common.discardChanges.discard}
        </Link>
    );
}
