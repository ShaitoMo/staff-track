"use client";

import { useLinkStatus } from "next/link";
import { Spinner } from "@/components/ui/spinner";

/** Inside a Link: its icon or label, swapped for a spinner while the page it leads to loads. */
export function LinkPending({ children }: { children: React.ReactNode }) {
    const { pending } = useLinkStatus();
    return pending ? <Spinner /> : children;
}
