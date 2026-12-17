import { Activity, RefreshCw } from "lucide-react";
import { Badge, Button, Toast, Skeleton, Card } from "./ui";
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
    <Card className="stack">
      <div className="row">
        <div className="actions">
          <Activity size={19} aria-hidden />
          <h2>{t.healthCardTitle}</h2>
          {state.kind === "loaded" && (
            <Badge tone={isOk ? "success" : "warning"}>
              {isOk ? t.healthConnected : isDegraded ? t.healthDegraded : t.healthOffline}
            </Badge>
          )}
        </div>
        <Button variant="secondary" busy={state.kind === "loading"} onClick={onRetry}>
          <RefreshCw />
          {t.healthRetry}
        </Button>
      </div>
      {state.kind === "loading" ? (
        <>
          <p>{state.slowWake ? t.healthWaking : t.healthChecking}</p>
          <Skeleton />
        </>
      ) : state.kind === "error" ? (
        <Toast tone="danger">
          <strong>{t.healthOffline}</strong> {state.message}
        </Toast>
      ) : (
        <details>
          <summary className="text-link cursor-pointer">
            {t.healthTimeIstLabel} · {formatUtcAsIst(state.data.server_time_utc)}
          </summary>
          <dl className="health-detail">
            <div>
              <dt>{t.healthDbLabel}</dt>
              <dd>
                {state.data.database.connected ? t.yes : t.no} ({state.data.database.dialect})
              </dd>
            </div>
            <div>
              <dt>{t.healthPostgisLabel}</dt>
              <dd>
                {state.data.database.postgis_enabled
                  ? t.yes + " " + (state.data.database.postgis_version || "")
                  : t.no}
              </dd>
            </div>
            <div>
              <dt>{t.healthEnvLabel}</dt>
              <dd>
                {state.data.environment} · v{state.data.version}
              </dd>
            </div>
            <div>
              <dt>{t.healthRequestIdLabel}</dt>
              <dd>{state.data.request_id}</dd>
            </div>
          </dl>
        </details>
      )}
    </Card>
  );
}
