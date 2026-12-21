import { createContext, useContext } from "react";
import { pt, type Key } from "./pt";
import { en } from "./en";
import { es } from "./es";

export type Lang = "pt" | "en" | "es";
export type { Key };
export const LANGS: { id: Lang; code: "PT" | "EN" | "ES"; name: string; locale: string }[] = [
  { id: "pt", code: "PT", name: "Português (Brasil)", locale: "pt-BR" },
  { id: "en", code: "EN", name: "English (United States)", locale: "en-US" },
  { id: "es", code: "ES", name: "Español (España)", locale: "es-ES" },
];
const dictionaries: Record<Lang, Record<Key, string>> = { pt, en, es };

export type Translate = (key: Key, vars?: Record<string, string | number>) => string;

export function makeTranslate(lang: Lang): Translate {
  const dict = dictionaries[lang];
  return (key, vars) => {
    const raw = dict[key] ?? pt[key];
    return vars ? raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? "")) : raw;
  };
}

export const localeOf = (lang: Lang): string => LANGS.find((l) => l.id === lang)?.locale ?? "pt-BR";

export function detectLang(): Lang {
  const stored = localStorage.getItem("nubima.lang");
  if (stored === "pt" || stored === "en" || stored === "es") return stored;
  const nav = navigator.language.slice(0, 2);
  return nav === "en" || nav === "es" ? nav : "pt";
}

export function errorKey(code: string): Key {
  const key = `error.${code}` as Key;
  return key in pt ? key : "error.fallback";
}

export interface I18nValue { lang: Lang; locale: string; t: Translate; setLang: (l: Lang) => void }
export const I18nContext = createContext<I18nValue | null>(null);
export function useI18n(): I18nValue {
  const v = useContext(I18nContext);
  if (!v) throw new Error("I18nContext ausente");
  return v;
}
