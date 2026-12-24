"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { useT } from "@/i18n/client";
import { backHref, visit, type PageTrail } from "@/lib/page-trail";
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
    // `before`: the trail without the last visit. `returningTo`: where a move back is headed, until that page opens
    const [{ trail, returningTo }, setState] = useState<{ trail: PageTrail; before: PageTrail; returningTo: string | null }>({
        trail: [href],
        before: [],
        returningTo: null,
    });
    const openedAt = useRef(0);

    if (trail.at(-1) !== href) {
        setState({ trail: visit(trail, href, { returning: returningTo === href }), before: trail, returningTo: null });
    }

    useLayoutEffect(() => {
        openedAt.current = performance.now();
    }, [href]);

    useEffect(() => {
        // The browser's own arrow. Next listens too, and may have opened the page before this runs: a page
        // opened since the event began was recorded as a plain visit, so that visit is redone as a return.
        // A pop that stays on the page (useBackTrap closing a dialog) finds it opened earlier, and changes nothing.
        function handlePopState(event: PopStateEvent) {
            const here = hrefOf(window.location.pathname, new URLSearchParams(window.location.search), followsSwitcher);
            const openedByThis = openedAt.current >= event.timeStamp;
            setState((state) => {
                if (state.trail.at(-1) !== here) return { ...state, returningTo: here };
                return openedByThis ? { ...state, trail: visit(state.before, here, { returning: true }) } : state;
            });
        }
        window.addEventListener("popstate", handlePopState);
        return () => window.removeEventListener("popstate", handlePopState);
    }, [followsSwitcher]);

    const back = backHref(trail);
    if (back === null) return null;

    return (
        <Link
            href={back}
            onClick={() => setState((state) => ({ ...state, returningTo: back }))}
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
