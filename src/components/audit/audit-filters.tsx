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
import { AUDIT_ACTIONS, auditGroupOf, type AuditAction } from "@/types/audit";

/** The page's address params, as chosen; one left out isn't filtered on. */
export interface AuditFilterValues {
    user?: string;
    action?: AuditAction;
    from?: string;
    to?: string;
}

const FAILED_SIGN_INS: AuditAction = "session.signInFailed";

const GROUPS = [...new Set(AUDIT_ACTIONS.map(auditGroupOf))].map((group) => ({ group, actions: AUDIT_ACTIONS.filter((action) => auditGroupOf(action) === group) }));

/** A plain GET form: Show reloads /audit with new search params. The branch is the top bar's, like on every page. */
export function AuditFilters({ values, users }: { values: AuditFilterValues; users: { userId: number; name: string }[] }) {
    const t = useT();
    const showsFailed = values.action === FAILED_SIGN_INS;
    // switches the action only: a chosen person or dates still apply
    const failedValues = Object.entries({ ...values, action: showsFailed ? undefined : FAILED_SIGN_INS });
    const failedQuery = new URLSearchParams(failedValues.filter((entry): entry is [string, string] => entry[1] !== undefined)).toString();
    const isFiltered = Object.values(values).some((value) => value !== undefined);

    return (
        <form action="/audit" method="get" className="flex flex-wrap items-end gap-2">
            <Field className="w-full sm:w-48">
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
            <Field className="w-full sm:w-56">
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
                <Input id="from" name="from" type="date" defaultValue={values.from} className={TOUCH_HEIGHT} />
            </Field>
            <Field className="w-auto flex-1 sm:flex-none">
                <FieldLabel htmlFor="to">{t.audit.to}</FieldLabel>
                <Input id="to" name="to" type="date" defaultValue={values.to} className={TOUCH_HEIGHT} />
            </Field>
            <Button type="submit" variant="outline" className={TOUCH_HEIGHT}>{t.audit.show}</Button>
            <Link
                href={failedQuery === "" ? "/audit" : `/audit?${failedQuery}`}
                aria-current={showsFailed ? "true" : undefined}
                className={cn(buttonVariants({ variant: "outline" }), TOUCH_HEIGHT, showsFailed && CHOSEN)}
            >
                {t.audit.failedSignIns}
            </Link>
            {isFiltered ? (
                <Link href="/audit" className={cn(buttonVariants({ variant: "ghost" }), TOUCH_HEIGHT)}>{t.audit.clearFilters}</Link>
            ) : null}
        </form>
    );
}
