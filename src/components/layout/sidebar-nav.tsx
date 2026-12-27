"use client";

import { useId } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { COOPERATIVE_ADMIN_URL, isActive, navGroupsFor } from "@/components/layout/nav-items";
import { useT } from "@/i18n/client";
import { TOUCH_HEIGHT } from "@/lib/touch";
import { cn } from "@/lib/utils";

// on Ledger Ink the app's blue focus outline is only 3.2:1, so it goes light here (14:1)
// rows give up height with the window (36px down to 24px, WCAG 2.5.8's minimum), so the whole menu shows without scrolling
const ITEM = cn(
    "flex h-[clamp(1.5rem,6dvh-0.5rem,2.25rem)] shrink-0 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors focus-visible:outline-sidebar-foreground",
    TOUCH_HEIGHT,
);
const ITEM_RESTING = "text-sidebar-foreground hover:bg-sidebar-accent/60";

/**
 * The owner/manager sections, grouped by what they're for, on the dark sidebar tokens (globals.css);
 * the active one sits on a lighter Ledger Ink step in white. Shared by the desktop left bar and the
 * slide-out menu on narrow screens; `onCurrentPage` lets the menu close when the page already
 * showing, or the outside link, is chosen, since neither changes the page. A Manager doesn't get the Owner-only catalogues.
 * Last comes the cooperative's own admin site, in a new tab so nothing unsaved here is lost.
 */
export function SidebarNav({ isOwner, onCurrentPage }: { isOwner: boolean; onCurrentPage?: () => void }) {
    const pathname = usePathname();
    // the bar and the phone menu can both be mounted, so each copy gets its own label ids
    const idPrefix = useId();
    const t = useT();

    return (
        <nav aria-label={t.layout.sections} className="flex flex-col gap-[clamp(0.5rem,2dvh,1.25rem)]">
            {navGroupsFor(isOwner).map((group) => (
                <div key={group.label} className="flex flex-col gap-0.5">
                    {/* a label, not a heading: as h2s they came before every page's h1 in the heading list */}
                    <p id={`${idPrefix}-${group.label}`} className="px-2.5 pb-1 text-xs font-medium ltr:tracking-[0.02em] text-sidebar-muted-foreground">
                        {t.nav[group.label]}
                    </p>
                    <ul aria-labelledby={`${idPrefix}-${group.label}`} className="flex flex-col gap-0.5">
                        {group.items.map(({ href, label, icon: Icon }) => {
                            const active = isActive(href, pathname);
                            return (
                                <li key={href}>
                                    <Link
                                        href={href}
                                        onClick={href === pathname ? onCurrentPage : undefined}
                                        aria-current={active ? "page" : undefined}
                                        className={cn(
                                            ITEM,
                                            // where you are is a lighter surface and a heavier weight — never blue, which marks actions
                                            active
                                                ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                                                : ITEM_RESTING,
                                        )}
                                    >
                                        <Icon aria-hidden className={cn("size-4 shrink-0", active ? "text-sidebar-accent-foreground" : "text-sidebar-muted-foreground")} />
                                        {t.nav[label]}
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            ))}
            <a href={COOPERATIVE_ADMIN_URL} target="_blank" rel="noreferrer" onClick={onCurrentPage} className={cn(ITEM, ITEM_RESTING)}>
                <ExternalLink aria-hidden className="size-4 shrink-0 text-sidebar-muted-foreground rtl:-scale-x-100" />
                {t.nav.cooperativeAdmin}{" "}
                <span className="sr-only">{t.layout.opensInNewTab}</span>
            </a>
        </nav>
    );
}
