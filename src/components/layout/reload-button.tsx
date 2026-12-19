"use client";

import { Button } from "@/components/ui/button";
import { TOUCH_HEIGHT } from "@/lib/touch";

/** Loads the page again from the server: a full reload, so the request goes back through the proxy. */
export function ReloadButton({ children }: { children: React.ReactNode }) {
    return (
        <Button onClick={() => window.location.reload()} className={TOUCH_HEIGHT}>
            {children}
        </Button>
    );
}
