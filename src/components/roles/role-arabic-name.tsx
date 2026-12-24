"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/i18n/client";
import { updateRole } from "@/lib/api/roles";
import { fillFromLibrary } from "@/lib/bilingual";
import { translateError } from "@/lib/error-messages";
import { UpdateRoleSchema } from "@/types/role";

/** The owner's way to add or fix a role's Arabic name in place; the role's own name is fixed once created. */
export function RoleArabicName({ roleId, name, nameAr }: { roleId: number; name: string; nameAr: string | null }) {
    const router = useRouter();
    const [value, setValue] = useState<string | null>(null); // null = not editing
    const [error, setError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();
    const t = useT();
    const fieldId = `role-${roleId}-name-ar`;

    if (value === null) {
        return (
            <div className="flex items-center gap-2">
                {nameAr !== null ? <bdi lang="ar">{nameAr}</bdi> : <span className="text-muted-foreground">{t.roles.notSet}</span>}
                <Button
                    variant="ghost"
                    size="sm"
                    aria-label={t.roles.editArabicNameOf(name)}
                    onClick={() => { setError(null); setValue(nameAr ?? fillFromLibrary(name, "", "ar")); }}
                >
                    {t.common.edit}
                </Button>
            </div>
        );
    }

    function save(event: React.FormEvent<HTMLFormElement>, typed: string) {
        event.preventDefault();
        const parsed = UpdateRoleSchema.safeParse({ nameAr: typed });
        if (!parsed.success) {
            setError(t.roles.errors.nameAr);
            return;
        }
        if (parsed.data.nameAr === nameAr) {
            setValue(null);
            return;
        }
        startTransition(async () => {
            try {
                await updateRole(roleId, parsed.data);
                setValue(null);
                router.refresh();
            } catch (caught) {
                setError(translateError(caught, t.errors).formMessage);
            }
        });
    }

    return (
        <form noValidate onSubmit={(event) => save(event, value)}>
            <Field data-invalid={error !== null || undefined}>
                <FieldLabel htmlFor={fieldId} className="sr-only">{t.roles.arabicNameOf(name)}</FieldLabel>
                <div className="flex gap-2">
                    <Input
                        id={fieldId}
                        aria-invalid={error !== null || undefined}
                        lang="ar"
                        dir="rtl"
                        value={value}
                        maxLength={50}
                        disabled={pending}
                        autoFocus
                        className="h-8 w-40"
                        onChange={(event) => setValue(event.target.value)}
                    />
                    <Button type="submit" size="sm" variant="outline" disabled={pending}>
                        {pending ? <Spinner data-icon="inline-start" /> : null}
                        {t.common.save}
                    </Button>
                    <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setValue(null)}>
                        {t.common.cancel}
                    </Button>
                </div>
                <FieldError className="whitespace-normal">{error}</FieldError>
            </Field>
        </form>
    );
}
