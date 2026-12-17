import { Activity, AlertCircle, CheckCircle2, Database, RefreshCw } from "lucide-react";
import type { TranslationBundle } from "../i18n/translations";
import { formatUtcAsIst, type HealthResponse } from "../lib/api";

export type HealthLoadState =
  | { kind: "loading"; slowWake: boolean }
  | { kind: "loaded"; data: HealthResponse }
  | { kind: "error"; message: string };

interface SystemHealthCardProps {
  state: HealthLoadState;
  t: TranslationBundle;
  onRetry: () => void;
}

export function SystemHealthCard({ state, t, onRetry }: SystemHealthCardProps) {
  const isOk = state.kind === "loaded" && state.data.status === "ok";
  const isDegraded = state.kind === "loaded" && state.data.status !== "ok";

  return (
    <section
      aria-labelledby="system-health-heading"
      className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Activity className="h-5 w-5 text-brand-800" aria-hidden="true" />
          <h2 id="system-health-heading" className="text-base font-bold text-stone-900 sm:text-lg">
            {t.healthCardTitle}
          </h2>
        </div>

        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2 text-sm font-medium text-stone-800 transition hover:bg-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
        >
          <RefreshCw
            className={`h-4 w-4 ${state.kind === "loading" ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>{t.healthRetry}</span>
        </button>
      </div>

      <div className="mt-4">
        {state.kind === "loading" && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-medium">{state.slowWake ? t.healthWaking : t.healthChecking}</p>
          </div>
        )}

        {state.kind === "error" && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
            <div>
              <p className="font-semibold">{t.healthOffline}</p>
              <p className="mt-1 break-words text-xs text-red-800">{state.message}</p>
            </div>
          </div>
        )}

        {state.kind === "loaded" && (
          <div className="space-y-4">
            <div
              role="status"
              className={`flex items-center gap-2.5 rounded-xl border p-3.5 text-sm font-semibold ${
                isOk
                  ? "border-emerald-200 bg-emerald-50 text-emerald-950"
                  : "border-amber-300 bg-amber-50 text-amber-950"
              }`}
            >
              {isOk ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-brand-700" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
              )}
              <span>{isOk ? t.healthConnected : isDegraded ? t.healthDegraded : t.healthOffline}</span>
            </div>

            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-xl bg-stone-50 p-3">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-stone-600">
                  <Database className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.healthDbLabel}</span>
                </dt>
                <dd className="mt-1 font-semibold text-stone-900">
                  {state.data.database.connected ? t.yes : t.no} ({state.data.database.dialect})
                </dd>
              </div>

              <div className="rounded-xl bg-stone-50 p-3">
                <dt className="text-xs font-medium text-stone-600">{t.healthPostgisLabel}</dt>
                <dd className="mt-1 font-semibold text-stone-900">
                  {state.data.database.postgis_enabled
                    ? `${t.yes}${state.data.database.postgis_version ? ` (${state.data.database.postgis_version})` : ""}`
                    : t.no}
                </dd>
              </div>

              <div className="rounded-xl bg-stone-50 p-3">
                <dt className="text-xs font-medium text-stone-600">{t.healthTimeIstLabel}</dt>
                <dd className="mt-1 font-semibold text-stone-900">
                  {formatUtcAsIst(state.data.server_time_utc)}
                </dd>
              </div>

              <div className="rounded-xl bg-stone-50 p-3">
                <dt className="text-xs font-medium text-stone-600">{t.healthEnvLabel}</dt>
                <dd className="mt-1 font-semibold text-stone-900">
                  {state.data.environment} · v{state.data.version}
                </dd>
              </div>
            </dl>

            <p className="break-all text-xs text-stone-500">
              {t.healthRequestIdLabel}: <code>{state.data.request_id}</code>
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
