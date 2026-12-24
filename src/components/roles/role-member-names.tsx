"use client";

import { useState } from "react";
import { ChevronDownIcon } from "lucide-react";
import { useT } from "@/i18n/client";
import { isolate } from "@/i18n/locales";
import { cn } from "@/lib/utils";
import type { RoleMember } from "@/lib/role-members";

/** Names shown before the rest fold behind "and N more". */
const PREVIEW_COUNT = 3;

/** The people holding a role. One button after the last visible name unfolds the rest, then folds them again. */
export function RoleMemberNames({ roleLabel, members }: { roleLabel: string; members: RoleMember[] }) {
    const [open, setOpen] = useState(false);
    const t = useT();
    const hiddenCount = members.length - PREVIEW_COUNT;
    const visible = open ? members : members.slice(0, PREVIEW_COUNT);
    const label = open ? t.roles.showLess : t.roles.andMore(hiddenCount);

    return (
        <>
            <div>
                {visible.map((member, index) => (
                    <span key={member.userId}>
                        {index > 0 ? t.common.listSeparator : null}
                        <bdi className="whitespace-nowrap">{member.name}</bdi>
                    </span>
                ))}
            </div>
            {hiddenCount > 0 ? (
                <button
                    type="button"
                    aria-expanded={open}
                    aria-label={`${label} (${isolate(roleLabel)})`}
                    className="inline-flex cursor-pointer items-center gap-0.5 text-primary underline-offset-4 hover:underline"
                    onClick={() => setOpen(!open)}
                >
                    <bdi>{label}</bdi>
                    <ChevronDownIcon aria-hidden className={cn("size-3.5 transition-transform", open && "rotate-180")} />
                </button>
            ) : null}
        </>
    );
}
