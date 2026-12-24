"use client";

import { useState, useTransition, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircleIcon } from "lucide-react";
import { DiscardLink, FormAlerts, FormCard, FormFooter, FormSection } from "@/components/layout/form-card";
import { useIsDirty } from "@/components/layout/unsaved-changes";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/i18n/client";
import { translateError } from "@/lib/error-messages";
import { createRegister, updateRegister } from "@/lib/api/registers";
import { isRegisterFormValid, RegisterFormErrors, validateRegisterForm } from "@/lib/register-form-validation";
import { Branch } from "@/types/branch";

/** Wire paths of the fields this form shows, onto its own error keys. */
const REGISTER_FIELDS = { branchId: "branchId", name: "name" } as const satisfies Record<string, keyof RegisterFormErrors>;

interface RegisterFormProps {
    mode: "create" | "edit";
    branches: Branch[];
    registerId?: number;
    initialValues?: {
        branchId: number;
        name: string;
    };
}

export function RegisterForm({ mode, branches, registerId, initialValues }: RegisterFormProps) {
    const router = useRouter();
    const [branchId, setBranchId] = useState<number | null>(initialValues?.branchId ?? null);
    const [name, setName] = useState(initialValues?.name ?? "");
    const [errors, setErrors] = useState<RegisterFormErrors>({});
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();
    const t = useT();
    const dirty = useIsDirty({ branchId, name });

    function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        setSubmitError(null);

        const validationErrors = validateRegisterForm({ branchId, name }, t.registers.errors);
        setErrors(validationErrors);
        if (!isRegisterFormValid(validationErrors)) return;

        startTransition(async () => {
            try {
                if (mode === "create") {
                    await createRegister({ branchId: branchId!, name });
                } else if (name !== initialValues?.name) {
                    await updateRegister(registerId!, { name });
                }

                router.push("/registers");
                router.refresh();
            } catch (error) {
                const { formMessage, fieldMessages } = translateError(error, t.errors, REGISTER_FIELDS);
                setErrors(fieldMessages);
                setSubmitError(formMessage);
            }
        });
    }

    return (
        <FormCard onSubmit={handleSubmit} dirty={dirty && !pending} className="max-w-3xl">
            {submitError && (
                <FormAlerts>
                    <Alert variant="destructive">
                        <AlertCircleIcon />
                        <AlertDescription>{submitError}</AlertDescription>
                    </Alert>
                </FormAlerts>
            )}

            <FormSection legend={t.setup.details} className="sm:grid-cols-2">
                <Field data-invalid={!!errors.branchId || undefined}>
                    <FieldLabel htmlFor="branch">{t.setup.branch}</FieldLabel>
                    <Select
                        value={branchId !== null ? String(branchId) : ""}
                        onValueChange={(value) => setBranchId(Number(value))}
                        disabled={pending || mode === "edit"}
                    >
                        <SelectTrigger id="branch" className="w-full" aria-invalid={!!errors.branchId || undefined}>
                            <SelectValue placeholder={t.setup.selectBranch}>
                                {(value: string) => {
                                    const name = branches.find((branch) => String(branch.branchId) === value)?.name;
                                    return name !== undefined ? <bdi>{name}</bdi> : t.setup.selectBranch;
                                }}
                            </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                            {branches.map((branch) => (
                                <SelectItem key={branch.branchId} value={String(branch.branchId)}>
                                    <bdi>{branch.name}</bdi>
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <FieldError>{errors.branchId}</FieldError>
                </Field>

                <Field data-invalid={!!errors.name || undefined}>
                    <FieldLabel htmlFor="name">{t.setup.name}</FieldLabel>
                    <Input
                        id="name"
                        value={name}
                        disabled={pending}
                        aria-invalid={!!errors.name || undefined}
                        onChange={(e) => setName(e.target.value)}
                    />
                    <FieldError>{errors.name}</FieldError>
                </Field>
            </FormSection>

            <FormFooter>
                {mode === "edit" ? <DiscardLink href="/registers" dirty={dirty && !pending} /> : null}
                <Button type="submit" disabled={pending}>
                    {pending && <Spinner data-icon="inline-start" />}
                    {mode === "create" ? t.registers.createRegister : t.setup.saveChanges}
                </Button>
            </FormFooter>
        </FormCard>
    );
}
