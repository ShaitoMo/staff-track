/**
 * The quiet "(inactive)" after a deactivated assignee or a turned-off reference. Muted, not red:
 * it describes a state the Manager may want to fix (reassign, re-point), not one they must act on.
 * Takes its text rather than reading the dictionary so server and client components can both use it.
 */
export function InactiveMarker({ label }: { label: string }) {
    return <span className="ms-1 whitespace-nowrap text-xs font-normal normal-case text-muted-foreground">{label}</span>;
}
