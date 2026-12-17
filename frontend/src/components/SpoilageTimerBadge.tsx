import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { computeSpoilageWindow, DEFAULT_SAFETY_RULES } from "../lib/engines";
import type { FoodCategory, SafetyRuleConfig } from "../types/annasetu";

interface SpoilageTimerBadgeProps {
  prepAtIso: string;
  declaredUseByIso: string;
  category: FoodCategory;
  rules?: SafetyRuleConfig;
}

export function SpoilageTimerBadge({
  prepAtIso,
  declaredUseByIso,
  category,
  rules = DEFAULT_SAFETY_RULES,
}: SpoilageTimerBadgeProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const snap = computeSpoilageWindow(prepAtIso, declaredUseByIso, category, rules, nowMs);

  const styleMap = {
    GREEN: "border-emerald-300 bg-emerald-50 text-emerald-950",
    AMBER: "border-amber-300 bg-amber-50 text-amber-950",
    RED: "border-red-300 bg-red-50 text-red-950",
    EXPIRED: "border-stone-400 bg-stone-200 text-stone-900",
  } as const;

  const labelMap = {
    GREEN: ">50% window left",
    AMBER: "25–50% window left",
    RED: "<25% URGENT — escalate",
    EXPIRED: "EXPIRED — blocked for human food",
  } as const;

  return (
    <div
      className={`inline-flex flex-wrap items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold ${styleMap[snap.state]}`}
      title="Remaining time window — not a bacterial safety guarantee"
    >
      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>
        {snap.state === "EXPIRED"
          ? labelMap.EXPIRED
          : `${snap.remainingMinutes} min left (${snap.percentLeft}%) · ${labelMap[snap.state]}`}
      </span>
    </div>
  );
}
