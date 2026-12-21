const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Registers in the order the shop counts them: "Register 2" before "Register 10". */
export function byRegisterName(a: { name: string }, b: { name: string }): number {
    return collator.compare(a.name, b.name);
}
