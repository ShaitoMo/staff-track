"use client";

import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useT } from "@/i18n/client";
import { CHOSEN } from "@/lib/selection";
import { TOUCH_HEIGHT } from "@/lib/touch";
import { cn } from "@/lib/utils";
import { auditHref, FAILED_SIGN_INS, hasReversedDates, quickRanges, type AuditFilterValues } from "@/lib/audit-filters";
import { AUDIT_ACTIONS, auditGroupOf, type AuditAction } from "@/types/audit";

const GROUPS = [...new Set(AUDIT_ACTIONS.map(auditGroupOf))].map((group) => ({ group, actions: AUDIT_ACTIONS.filter((action) => auditGroupOf(action) === group) }));

/** A shortcut that applies at once, switching only its own filter; pressed again, it takes it off. */
function Shortcut({ label, chosen, on, off }: { label: string; chosen: boolean; on: AuditFilterValues; off: AuditFilterValues }) {
    return (
        <Link
            href={auditHref(chosen ? off : on)}
            aria-current={chosen ? "true" : undefined}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), TOUCH_HEIGHT, chosen && CHOSEN)}
        >
            {label}
        </Link>
    );
}

/**
 * A plain GET form: Show reloads /audit with new search params. The branch is the top bar's, like on every page.
 * `today` is the branches' calendar day, which the shortcuts count back from.
 */
export function AuditFilters({ values, users, today }: { values: AuditFilterValues; users: { userId: number; name: string }[]; today: string }) {
    const t = useT();
    const reversed = hasReversedDates(values) || undefined;
    const isFiltered = Object.values(values).some((value) => value !== undefined);

    return (
        <div className="flex flex-col gap-3">
            <form action="/audit" method="get" className="flex flex-wrap items-end gap-2">
                <Field className="w-[calc(50%-0.25rem)] sm:w-48">
                    <FieldLabel htmlFor="user">{t.audit.user}</FieldLabel>
                    <Select name="user" defaultValue={values.user ?? ""}>
                        <SelectTrigger id="user" className={cn("w-full", TOUCH_HEIGHT)}>
                            <SelectValue>
                                {(value: string) => <bdi>{users.find((user) => String(user.userId) === value)?.name ?? t.audit.anyone}</bdi>}
                            </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="">{t.audit.anyone}</SelectItem>
                            {users.map((user) => (
                                <SelectItem key={user.userId} value={String(user.userId)}>
                                    <bdi>{user.name}</bdi>
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </Field>
                <Field className="w-[calc(50%-0.25rem)] sm:w-56">
                    <FieldLabel htmlFor="action">{t.audit.action}</FieldLabel>
                    <Select name="action" defaultValue={values.action ?? ""}>
                        <SelectTrigger id="action" className={cn("w-full", TOUCH_HEIGHT)}>
                            <SelectValue>{(value: AuditAction | "") => (value === "" ? t.audit.anyAction : t.audit.actions[value])}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="">{t.audit.anyAction}</SelectItem>
                            {GROUPS.map(({ group, actions }) => (
                                <SelectGroup key={group}>
                                    <SelectLabel>{t.audit.groups[group]}</SelectLabel>
                                    {actions.map((action) => (
                                        <SelectItem key={action} value={action}>{t.audit.actions[action]}</SelectItem>
                                    ))}
                                </SelectGroup>
                            ))}
                        </SelectContent>
                    </Select>
                </Field>
                <Field className="w-auto flex-1 sm:flex-none">
                    <FieldLabel htmlFor="from">{t.audit.from}</FieldLabel>
                    <Input id="from" name="from" type="date" defaultValue={values.from} aria-invalid={reversed} className={TOUCH_HEIGHT} />
                </Field>
                <Field className="w-auto flex-1 sm:flex-none">
                    <FieldLabel htmlFor="to">{t.audit.to}</FieldLabel>
                    <Input id="to" name="to" type="date" defaultValue={values.to} aria-invalid={reversed} className={TOUCH_HEIGHT} />
                </Field>
                <Button type="submit" variant="outline" className={TOUCH_HEIGHT}>{t.audit.show}</Button>
                {isFiltered ? (
                    <Link href="/audit" className={cn(buttonVariants({ variant: "ghost" }), TOUCH_HEIGHT)}>{t.audit.clearFilters}</Link>
                ) : null}
            </form>
            <div role="group" aria-label={t.audit.shortcuts} className="flex flex-wrap gap-2">
                {quickRanges(today).map(({ key, from, to }) => (
                    <Shortcut
                        key={key}
                        label={key === "today" ? t.common.today : t.audit[key]}
                        chosen={values.from === from && values.to === to}
                        on={{ ...values, from, to }}
                        off={{ ...values, from: undefined, to: undefined }}
                    />
                ))}
                <Shortcut
                    label={t.audit.failedSignIns}
                    chosen={values.action === FAILED_SIGN_INS}
                    on={{ ...values, action: FAILED_SIGN_INS }}
                    off={{ ...values, action: undefined }}
                />
            </div>
        </div>
    );
}
