"use client";

import { useEffect, useRef, useState } from "react";

const TRAP_KEY = "__backTrap";

/** A trap's own `history.back()` on the way out; the next trap waits for it, or would push under it. */
let unwinding: Promise<void> | null = null;
let nextId = 0;

/**
 * While `active` (a dialog open, a form with unsaved edits), adds a history entry at the same URL, so
 * the browser's Back pops that entry, and calls `onBack`, instead of leaving the page. When `active`
 * ends any other way, the entry is taken back off. The entry copies Next's own history state, so the
 * App Router treats both moves as staying on this page.
 *
 * After a Back the entry is gone; it is added again only while `active` stays true (a close that was
 * refused). So whatever `onBack` asks, it should make `active` false while asking: a second Back
 * then leaves.
 */
export function useBackTrap(active: boolean, onBack: () => void) {
    const onBackRef = useRef(onBack);
    // bumped after a Back, to add the entry again while `active` stays true
    const [rearmKey, setRearmKey] = useState(0);

    useEffect(() => {
        onBackRef.current = onBack;
    });

    useEffect(() => {
        if (!active) return;

        const id = ++nextId;
        let armed = false;
        let disposed = false;
        // where the entry sits: a router.refresh() rewrites its state, dropping TRAP_KEY, but a push would change these
        let armedLength = 0;
        let armedHref = "";

        function arm() {
            if (disposed) return;
            window.history.pushState({ ...window.history.state, [TRAP_KEY]: id }, "");
            armed = true;
            armedLength = window.history.length;
            armedHref = window.location.href;
        }

        function stillOnEntry() {
            return window.history.length === armedLength && window.location.href === armedHref;
        }

        function handlePopState() {
            // a pop that lands on this entry is another trap's (one stacked on top) going away
            if (!armed || window.history.state?.[TRAP_KEY] === id) return;
            armed = false;
            onBackRef.current();
            setRearmKey((key) => key + 1);
        }

        window.addEventListener("popstate", handlePopState);
        if (unwinding) unwinding.then(arm);
        else arm();

        return () => {
            disposed = true;
            window.removeEventListener("popstate", handlePopState);
            // after a link's push the entry is below the new page; it can't be taken off from there
            if (!armed || !stillOnEntry()) return;

            unwinding = new Promise((resolve) => {
                window.addEventListener(
                    "popstate",
                    () => {
                        unwinding = null;
                        resolve();
                    },
                    { once: true },
                );
            });
            window.history.back();
        };
    }, [active, rearmKey]);
}
