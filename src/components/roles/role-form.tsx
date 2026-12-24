"use client";

import { useState, useTransition, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircleIcon } from "lucide-react";
import { BilingualFields, type BilingualText, EMPTY_TEXT } from "@/components/layout/bilingual-fields";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/i18n/client";
import { translateError } from "@/lib/error-messages";
import { createRole } from "@/lib/api/roles";
import { isRoleFormValid, RoleFormErrors, validateRoleForm } from "@/lib/role-form-validation";

/** Wire paths of the fields this form shows, onto its own error keys. */
const ROLE_FIELDS = { name: "name", nameAr: "nameAr" } as const satisfies Record<string, keyof RoleFormErrors>;

export function RoleForm() {
    const router = useRouter();
    const [name, setName] = useState<BilingualText>(EMPTY_TEXT);
    const [errors, setErrors] = useState<RoleFormErrors>({});
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();
    const t = useT();

    function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        setSubmitError(null);

        const validationErrors = validateRoleForm({ name: name.en, nameAr: name.ar }, t.roles.errors);
        setErrors(validationErrors);
        if (!isRoleFormValid(validationErrors)) return;

        startTransition(async () => {
            try {
                await createRole({ name: name.en.trim(), nameAr: name.ar.trim() });
                setName(EMPTY_TEXT);
                router.refresh();
            } catch (error) {
                const { formMessage, fieldMessages } = translateError(error, t.errors, ROLE_FIELDS);
                setErrors(fieldMessages);
                setSubmitError(formMessage);
            }
        });
    }

    return (
        // Beside the Roles heading: adding a role is occasional, so it stays out of the list's way.
        <form onSubmit={handleSubmit} noValidate className="flex w-full flex-col gap-3 sm:w-auto sm:max-w-lg">
            {submitError ? (
                <Alert variant="destructive">
                    <AlertCircleIcon />
                    <AlertDescription>{submitError}</AlertDescription>
                </Alert>
            ) : null}
            <div className="grid items-start gap-3 sm:grid-cols-2">
                <BilingualFields
                    id="role-name"
                    label={t.roles.newRole}
                    value={name}
                    errors={{ en: errors.name, ar: errors.nameAr }}
                    disabled={pending}
                    onChange={setName}
                />
            </div>
            <Button type="submit" disabled={pending} className="self-start">
                {pending ? <Spinner data-icon="inline-start" /> : null}
                {t.roles.addRole}
            </Button>
        </form>
    );
}
