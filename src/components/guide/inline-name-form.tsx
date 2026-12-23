"use client";

import { useState, useTransition, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import { BilingualFields, type BilingualText, EMPTY_TEXT, trimText } from "@/components/layout/bilingual-fields";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/i18n/client";
import { translateError } from "@/lib/error-messages";
import { TOUCH_HEIGHT } from "@/lib/touch";

/** One name (in both languages) and one button that adds a row to the list beside it (new folder, new section type), like "New role". */
export function InlineNameForm({
    id,
    label,
    submitLabel,
    maxLength,
    primary = false,
    onSubmit,
}: {
    id: string;
    label: string;
    submitLabel: string;
    maxLength: number;
    primary?: boolean;
    onSubmit: (name: BilingualText) => Promise<void>;
}) {
    const router = useRouter();
    const [name, setName] = useState<BilingualText>(EMPTY_TEXT);
    const [errors, setErrors] = useState<Partial<BilingualText>>({});
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();
    const t = useT();

    function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        const trimmed = trimText(name);
        setSubmitError(null);
        setErrors({ en: trimmed.en === "" ? t.guide.enterName : undefined, ar: trimmed.ar === "" ? t.guide.enterName : undefined });
        if (trimmed.en === "" || trimmed.ar === "") return;

        startTransition(async () => {
            try {
                await onSubmit(trimmed);
                setName(EMPTY_TEXT);
                router.refresh();
            } catch (caught) {
                setSubmitError(translateError(caught, t.errors).formMessage);
            }
        });
    }

    return (
        <form onSubmit={handleSubmit} noValidate className="flex max-w-2xl flex-col gap-3">
            <div className="grid items-start gap-3 sm:grid-cols-2">
                <BilingualFields
                    id={id}
                    label={label}
                    value={name}
                    errors={errors}
                    maxLength={maxLength}
                    disabled={pending}
                    className={TOUCH_HEIGHT}
                    onChange={setName}
                />
            </div>
            {submitError !== null ? <span role="alert" className="text-sm text-destructive">{submitError}</span> : null}
            <Button type="submit" variant={primary ? "default" : "outline"} disabled={pending} className={`self-start ${TOUCH_HEIGHT}`}>
                {pending ? <Spinner data-icon="inline-start" /> : null}
                {submitLabel}
            </Button>
        </form>
    );
}
