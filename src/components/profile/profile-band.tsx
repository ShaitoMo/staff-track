import { Fragment } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { getDictionary } from "@/i18n/server";
import { TOUCH_HEIGHT } from "@/lib/touch";
import type { UserRow } from "@/lib/user-rows";
import { cn } from "@/lib/utils";

/** First letters of the first and last name. The non-joiner between them keeps Arabic letters apart. */
function initials(name: string): string {
    const parts = name.trim().split(/\s+/);
    const ends = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
    return ends.map((part) => ([...part][0] ?? "").toUpperCase()).join("\u200c");
}

/** Who this is, on the same dark ground as the left bar: name, status, then role, branches and phone on one line. */
export async function ProfileBand({ person }: { person: UserRow }) {
    const t = await getDictionary();
    const facts = [
        { label: t.profile.roles, value: <bdi className="capitalize">{person.roleNames.join(t.common.listSeparator)}</bdi> },
        { label: t.profile.branches, value: <bdi>{person.branchChips.join(t.common.listSeparator)}</bdi> },
        { label: t.profile.phone, value: <bdi dir="ltr" className="font-mono">{person.phone}</bdi> },
    ];

    return (
        <header className="flex items-start gap-3 rounded-lg sm:items-center sm:gap-4 bg-sidebar p-4 text-sidebar-foreground sm:px-6 sm:py-5">
            <span
                aria-hidden
                className="flex size-12 shrink-0 items-center justify-center rounded-full bg-sidebar-foreground text-base font-semibold text-sidebar sm:size-16 sm:text-xl"
            >
                {initials(person.name)}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <h1 className="text-xl font-semibold text-white sm:text-2xl"><bdi>{person.name}</bdi></h1>
                    <Badge variant="outline" className={cn("border-sidebar-muted-foreground/60 text-sidebar-foreground", !person.isActive && "border-dashed")}>
                        {person.isActive ? t.setup.active : t.setup.inactive}
                    </Badge>
                </div>
                <p className="text-sm">
                    {facts.map(({ label, value }, index) => (
                        <Fragment key={label}>
                            {index > 0 ? <span aria-hidden> · </span> : null}
                            <span className="sr-only">{label}: </span>
                            {value}
                        </Fragment>
                    ))}
                </p>
            </div>
            <Link
                href={`/users/${person.userId}/edit`}
                className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "border-sidebar-muted-foreground/60 bg-transparent text-sidebar-foreground hover:bg-sidebar-accent hover:text-white focus-visible:border-sidebar-foreground focus-visible:ring-sidebar-foreground/60",
                    TOUCH_HEIGHT,
                )}
            >
                {t.common.edit}
            </Link>
        </header>
    );
}
