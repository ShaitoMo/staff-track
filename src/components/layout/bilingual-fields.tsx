"use client";

import { useState } from "react";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/client";
import { type BilingualText, fillFromLibrary } from "@/lib/bilingual";

export type { BilingualText };

export const EMPTY_TEXT: BilingualText = { en: "", ar: "" };

export function trimText({ en, ar }: BilingualText): BilingualText {
    return { en: en.trim(), ar: ar.trim() };
}

/**
 * The same text in English and Arabic, as two fields for the caller's grid. Typing in one and
 * leaving it, or pressing Enter, fills the other when it is still empty and the word library knows the
 * text, so common names are typed once. Emptying a field leaves it empty.
 */
export function BilingualFields({
    id,
    label,
    value,
    onChange,
    errors = {},
    maxLength,
    disabled,
    className,
}: {
    id: string;
    label: string;
    value: BilingualText;
    onChange: (next: BilingualText) => void;
    errors?: Partial<BilingualText>;
    maxLength?: number;
    disabled?: boolean;
    className?: string;
}) {
    const t = useT();

    const [typedIn, setTypedIn] = useState<keyof BilingualText | null>(null); // the field changed since the last fill

    function fillOther() {
        if (typedIn === null) return;
        setTypedIn(null);

        const to = typedIn === "en" ? "ar" : "en";
        const filled = fillFromLibrary(value[typedIn], value[to], to);
        if (filled !== value[to]) onChange({ ...value, [to]: filled });
    }

    return (["en", "ar"] as const).map((language) => {
        const fieldId = `${id}-${language}`;
        const error = errors[language];

        return (
            <Field key={language} data-invalid={!!error || undefined}>
                <FieldLabel htmlFor={fieldId}>{language === "en" ? t.common.inEnglish(label) : t.common.inArabic(label)}</FieldLabel>
                <Input
                    id={fieldId}
                    lang={language}
                    dir={language === "ar" ? "rtl" : "ltr"}
                    value={value[language]}
                    maxLength={maxLength}
                    disabled={disabled}
                    aria-invalid={!!error || undefined}
                    aria-describedby={error ? `${fieldId}-error` : undefined}
                    className={className}
                    onChange={(event) => { setTypedIn(language); onChange({ ...value, [language]: event.target.value }); }}
                    onBlur={fillOther}
                    onKeyDown={(event) => { if (event.key === "Enter") fillOther(); }}
                />
                <FieldError id={`${fieldId}-error`}>{error}</FieldError>
            </Field>
        );
    });
}
