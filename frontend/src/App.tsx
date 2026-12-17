import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Clock, MapPin, QrCode, ShieldAlert } from "lucide-react";
import { Header } from "./components/Header";
import { SystemHealthCard, type HealthLoadState } from "./components/SystemHealthCard";
import { TRANSLATIONS, type Locale } from "./i18n/translations";
import { fetchHealthStatus } from "./lib/api";

const PILLAR_ICONS = [Clock, ShieldAlert, MapPin, QrCode] as const;

export function App() {
  const initialLocale: Locale =
    import.meta.env.VITE_DEFAULT_LOCALE === "hi" ? "hi" : "en";
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [healthState, setHealthState] = useState<HealthLoadState>({
    kind: "loading",
    slowWake: false,
  });

  const t = TRANSLATIONS[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const loadHealth = useCallback(async () => {
    setHealthState({ kind: "loading", slowWake: false });
    const controller = new AbortController();
    const slowTimer = window.setTimeout(() => {
      setHealthState((prev) =>
        prev.kind === "loading" ? { kind: "loading", slowWake: true } : prev
      );
    }, 3000);

    try {
      const data = await fetchHealthStatus(controller.signal);
      setHealthState({ kind: "loaded", data });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to reach health endpoint.";
      setHealthState({ kind: "error", message });
    } finally {
      window.clearTimeout(slowTimer);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  return (
    <div className="flex min-h-screen flex-col bg-stone-50 text-stone-900">
      <Header
        locale={locale}
        t={t}
        onToggleLocale={() => setLocale((prev) => (prev === "en" ? "hi" : "en"))}
      />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-6 sm:py-10">
        <section aria-labelledby="hero-title" className="space-y-4">
          <span className="inline-flex items-center rounded-full bg-brand-100 px-3 py-1 text-xs font-semibold text-brand-900">
            {t.phaseBadge}
          </span>
          <h1
            id="hero-title"
            className="text-2xl font-extrabold tracking-tight text-stone-950 sm:text-4xl"
          >
            {t.heroTitle}
          </h1>
          <p className="max-w-3xl text-base leading-relaxed text-stone-700 sm:text-lg">
            {t.heroSubtitle}
          </p>
        </section>

        <section
          aria-labelledby="safety-guardrail-heading"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <div>
              <h2 id="safety-guardrail-heading" className="text-sm font-bold sm:text-base">
                {t.safetyBannerTitle}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-amber-900">
                {t.safetyBannerBody}
              </p>
            </div>
          </div>
        </section>

        <SystemHealthCard state={healthState} t={t} onRetry={() => void loadHealth()} />

        <section aria-labelledby="pillars-heading" className="space-y-4">
          <h2 id="pillars-heading" className="text-xl font-bold text-stone-950">
            {t.pillarsHeading}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {t.pillars.map((pillar, index) => {
              const Icon = PILLAR_ICONS[index] ?? Clock;
              return (
                <article
                  key={pillar.title}
                  className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-800">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="text-base font-bold text-stone-900">{pillar.title}</h3>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-stone-700">
                    {pillar.description}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto max-w-5xl space-y-2 px-4 py-6 text-xs leading-relaxed text-stone-600">
          <p>{t.footerLegalNote}</p>
          <p className="font-medium text-stone-700">{t.footerSyntheticNote}</p>
        </div>
      </footer>
    </div>
  );
}

export default App;
