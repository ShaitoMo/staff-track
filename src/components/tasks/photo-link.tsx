"use client";

import { useT } from "@/i18n/client";

/** Opens a task's photo in a new tab. A plain link, not next/image: the optimizer fetches without the session cookie. */
export function PhotoLink({ mediaId, item, className }: {
    mediaId: number;
    /** What the photo is of, for screen readers, where a list repeats the link. */
    item?: string;
    className?: string;
}) {
    const t = useT();

    return (
        <a
            href={`/api/media/${mediaId}/file`}
            target="_blank"
            rel="noreferrer"
            aria-label={item === undefined ? undefined : `${t.tasks.viewPhoto}: ${item}`}
            className={className ?? "text-xs text-primary hover:underline"}
        >
            {t.tasks.viewPhoto}
        </a>
    );
}
