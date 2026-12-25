"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { useT } from "@/i18n/client";
import { backHref, browserMoved, headBack, open, startAt } from "@/lib/page-trail";
import { TOUCH_HEIGHT } from "@/lib/touch";
import { cn } from "@/lib/utils";

/**
 * The in-app Back, above every page: to the page the viewer was just on, or one level up when this is
 * the first one opened (the trail is kept in memory, so a reload starts it over). A link rather than
 * `history.back()`, so `UnsavedChangesGuard` asks first, as for any other link.
 *
 * `followsSwitcher`: for owners and managers a `?branch=` counts as choosing that branch, so going back
 * to one would undo a choice made since in the top bar; it is left off. For staff it is a page's own filter.
 */
export function BackButton({ followsSwitcher }: { followsSwitcher: boolean }) {
    const t = useT();
    const href = useHref(followsSwitcher);
    const [nav, setNav] = useState(() => startAt(href));
    const openedAt = useRef(0);

    if (nav.trail.at(-1) !== href) setNav(open(nav, href));

    useLayoutEffect(() => {
        openedAt.current = performance.now();
    }, [href]);

    useEffect(() => {
        // Next listens too, and may have opened the page before this runs
        function handlePopState(event: PopStateEvent) {
            const here = hrefOf(window.location.pathname, new URLSearchParams(window.location.search), followsSwitcher);
            const openedByThis = openedAt.current >= event.timeStamp;
            setNav((nav) => browserMoved(nav, here, openedByThis));
        }
        window.addEventListener("popstate", handlePopState);
        return () => window.removeEventListener("popstate", handlePopState);
    }, [followsSwitcher]);

    const back = backHref(nav.trail);
    if (back === null) return null;

    return (
        <Link
            href={back}
            onClick={(event) => {
                // a new tab or window leaves this page where it is
                if (event.ctrlKey || event.metaKey || event.shiftKey) return;
                setNav((nav) => headBack(nav, back));
            }}
            // pulled out by its own padding, so the arrow lines up with the page title under it
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ms-2 mb-2 text-muted-foreground print:hidden", TOUCH_HEIGHT)}
        >
            <ArrowLeftIcon aria-hidden data-icon="inline-start" className="rtl:rotate-180" />
            {t.layout.back}
        </Link>
    );
}

function useHref(followsSwitcher: boolean): string {
    return hrefOf(usePathname(), useSearchParams(), followsSwitcher);
}

function hrefOf(pathname: string, searchParams: URLSearchParams, followsSwitcher: boolean): string {
    const params = new URLSearchParams(searchParams);
    if (followsSwitcher) params.delete("branch");
    const query = params.toString();
    return query === "" ? pathname : `${pathname}?${query}`;
}
