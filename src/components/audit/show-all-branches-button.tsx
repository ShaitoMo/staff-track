"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/i18n/client";
import { ALL_BRANCHES, branchCookieString } from "@/lib/branch-selection";
import { TOUCH_HEIGHT } from "@/lib/touch";

/** Chooses "All branches" in the top bar. A link can't: only a cookie says so, and `href` must carry no `?branch=`. */
export function ShowAllBranchesButton({ href }: { href: string }) {
    const router = useRouter();
    const [pending, startTransition] = useTransition();
    const t = useT();

    function showAll() {
        document.cookie = branchCookieString(ALL_BRANCHES);
        startTransition(() => {
            router.replace(href, { scroll: false });
            router.refresh();
        });
    }

    return (
        <Button type="button" variant="outline" size="sm" className={TOUCH_HEIGHT} disabled={pending} onClick={showAll}>
            {pending ? <Spinner data-icon="inline-start" /> : null}
            {t.audit.showAllBranches}
        </Button>
    );
}
