"use client";

import { useState, useTransition, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircleIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/i18n/client";
import { translateError } from "@/lib/error-messages";
import { createRole } from "@/lib/api/roles";
import { isRoleFormValid, RoleFormErrors, validateRoleForm } from "@/lib/role-form-validation";

/** Wire paths of the fields this form shows, onto its own error keys. */
const ROLE_FIELDS = { name: "name" } as const satisfies Record<string, keyof RoleFormErrors>;

export function RoleForm() {
    const router = useRouter();
    const [name, setName] = useState("");
    const [errors, setErrors] = useState<RoleFormErrors>({});
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();
    const t = useT();

    function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        setSubmitError(null);

        const validationErrors = validateRoleForm({ name }, t.roles.errors);
        setErrors(validationErrors);
        if (!isRoleFormValid(validationErrors)) return;

        startTransition(async () => {
            try {
                await createRole({ name: name.trim() });
                setName("");
                router.refresh();
            } catch (error) {
                const { formMessage, fieldMessages } = translateError(error, t.errors, ROLE_FIELDS);
                setErrors(fieldMessages);
                setSubmitError(formMessage);
            }
        });
    }

    return (
        // One row beside the Roles heading: adding a role is occasional, so it stays out of the list's way.
        <form onSubmit={handleSubmit} noValidate className="flex w-full flex-col gap-3 sm:w-auto sm:max-w-sm">
            {submitError ? (
                <Alert variant="destructive">
                    <AlertCircleIcon />
                    <AlertDescription>{submitError}</AlertDescription>
                </Alert>
            ) : null}
            <Field data-invalid={!!errors.name || undefined}>
                <FieldLabel htmlFor="role-name">{t.roles.newRole}</FieldLabel>
                <div className="flex gap-2">
                    <Input
                        id="role-name"
                        value={name}
                        disabled={pending}
                        aria-invalid={!!errors.name || undefined}
                        className="sm:w-56"
                        onChange={(event) => setName(event.target.value)}
                    />
                    <Button type="submit" disabled={pending} className="shrink-0">
                        {pending ? <Spinner data-icon="inline-start" /> : null}
                        {t.roles.addRole}
                    </Button>
                </div>
                <FieldError>{errors.name}</FieldError>
            </Field>
        </form>
    );
}
