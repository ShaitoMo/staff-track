"use client";

import { useEffect } from "react";
import { PageError } from "@/components/layout/page-error";
import { useT } from "@/i18n/client";

/** A page that crashed: the shell around it stays, so the nav still works. */
export default function AppError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
    const t = useT();

    useEffect(() => {
        console.error(error);
    }, [error]);

    return <PageError t={t} onRetry={unstable_retry} />;
}
