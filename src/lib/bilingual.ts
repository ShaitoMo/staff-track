import type { Locale } from "@/i18n/locales";
import { WORD_LIBRARY } from "@/lib/word-library";

/** So "dairy  Fridge" finds "Dairy fridge". */
function normalize(text: string): string {
    return text.trim().replace(/\s+/g, " ").toLowerCase();
}

// built backwards so the first pair wins when a word repeats
const pairs = WORD_LIBRARY.toReversed();
const LIBRARY: Record<Locale, ReadonlyMap<string, string>> = {
    ar: new Map(pairs.map(([en, ar]) => [normalize(en), ar])),
    en: new Map(pairs.map(([en, ar]) => [normalize(ar), en])),
};

/**
 * Text people typed (a role, branch, period, task or shelf-guide name) in the viewer's language: what was entered
 * for it, else the word library's translation of the other one, else the other one as typed.
 */
export function localText(text: string, textAr: string | null, locale: Locale): string;
export function localText(text: string | null, textAr: string | null, locale: Locale): string | null;
export function localText(text: string | null, textAr: string | null, locale: Locale): string | null {
    if (locale === "ar" && textAr) {
        return textAr;
    }

    // `text` can itself be Arabic: names from before there were two fields are in whichever language was typed
    const typed = text || textAr;
    return typed ? LIBRARY[locale].get(normalize(typed)) ?? typed : null;
}

/** One text as typed in each language. */
export interface BilingualText {
    en: string;
    ar: string;
}

/** What an edit form starts with: the names as saved, a missing Arabic one covered from the word library. */
export function savedText(name: string, nameAr: string | null): BilingualText {
    return { en: name, ar: nameAr ?? fillFromLibrary(name, "", "ar") };
}

/** The same items with each `name` in the viewer's language. For display only: role checks compare the stored name. */
export function localizeNames<T extends { name: string; nameAr: string | null }>(items: T[], locale: Locale): T[] {
    return items.map((item) => ({ ...item, name: localText(item.name, item.nameAr, locale) }));
}

/** What to put in the `to` language's field once `text` is typed in the other: the library's word, unless something is there already. */
export function fillFromLibrary(text: string, current: string, to: Locale): string {
    return current.trim() === "" ? LIBRARY[to].get(normalize(text)) ?? "" : current;
}
