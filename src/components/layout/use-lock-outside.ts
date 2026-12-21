"use client";

import { RefObject, useEffect } from "react";

/**
 * While `active`, everything on the page but `ref`'s element is made `inert` and marked
 * `data-edit-locked` (dimmed in globals.css): no clicks, no focus, no keys. Siblings are marked at
 * each level up to the app's root, so the element and its ancestors stay live. `<body>`'s own
 * children are left alone: they are portals, and a popup stays mounted there once opened, so locking
 * them would lock the edit's own menus. Anything mounted beside an ancestor while locked (a refresh
 * bringing in a section) is locked as it arrives. Each mark is taken back off on release, except
 * where the element already had `inert` of its own.
 */
export function useLockOutside(ref: RefObject<HTMLElement | null>, active: boolean) {
    useEffect(() => {
        const kept = ref.current;
        if (!active || kept === null) return;

        // each node on the way up to the app's root, with the parent whose other children get locked
        const path: { node: Element; parent: Element }[] = [];
        for (let node: HTMLElement = kept; node.parentElement !== null && node.parentElement !== document.body; node = node.parentElement) {
            path.push({ node, parent: node.parentElement });
        }

        const locked: Element[] = [];
        function lockSiblings() {
            for (const { node, parent } of path) {
                for (const sibling of parent.children) {
                    if (sibling === node || sibling.hasAttribute("inert")) continue;
                    sibling.setAttribute("inert", "");
                    sibling.setAttribute("data-edit-locked", "");
                    locked.push(sibling);
                }
            }
        }

        lockSiblings();
        const observer = new MutationObserver(lockSiblings);
        for (const { parent } of path) observer.observe(parent, { childList: true });

        return () => {
            observer.disconnect();
            for (const element of locked) {
                element.removeAttribute("inert");
                element.removeAttribute("data-edit-locked");
            }
        };
    }, [ref, active]);
}
