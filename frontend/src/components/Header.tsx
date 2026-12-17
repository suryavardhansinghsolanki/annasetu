import { Languages, ShieldCheck } from "lucide-react";
import type { Locale, TranslationBundle } from "../i18n/translations";

interface HeaderProps {
  locale: Locale;
  t: TranslationBundle;
  onToggleLocale: () => void;
}

export function Header({ locale, t, onToggleLocale }: HeaderProps) {
  return (
    <header className="border-b border-emerald-900/10 bg-white/95 backdrop-blur sticky top-0 z-20">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <a
          href="/"
          className="flex min-h-[44px] items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-800 text-emerald-100 shadow-sm">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <span className="block truncate text-lg font-bold tracking-tight text-brand-900">
              {t.brandName}
            </span>
            <span className="hidden truncate text-xs text-stone-600 sm:block">
              {t.tagline}
            </span>
          </div>
        </a>

        <button
          type="button"
          onClick={onToggleLocale}
          aria-label={locale === "en" ? "Switch language to Hindi" : "Switch language to English"}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-brand-800/20 bg-brand-50 px-3.5 py-2 text-sm font-semibold text-brand-900 transition hover:bg-brand-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
        >
          <Languages className="h-4 w-4 text-brand-800" aria-hidden="true" />
          <span>{t.languageToggleLabel}</span>
        </button>
      </div>
    </header>
  );
}
