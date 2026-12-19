"use client";

import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/i18n/client";

/** "Loading…" with a spinner, in the content area while a page waits for the server. A route's `loading.tsx` renders it. */
export function PageLoading() {
    const t = useT();
    return (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner /> {t.common.pageLoading}
        </div>
    );
}
