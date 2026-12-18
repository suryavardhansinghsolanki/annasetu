import { useTranslation } from "../i18n/locale";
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
  const translate = useTranslation();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 10_000);
    return () => window.clearInterval(id);
  }, []);

  const snap = computeSpoilageWindow(prepAtIso, declaredUseByIso, category, rules, nowMs);

  const styleMap = { GREEN: "success", AMBER: "warning", RED: "danger", EXPIRED: "danger" } as const;

  const labelMap = {
    GREEN: translate(">50% window left","50% से अधिक समय शेष"),
    AMBER: translate("25–50% window left","25–50% समय शेष"),
    RED: translate("<25% URGENT — escalate","25% से कम, तुरंत सूचित करें"),
    EXPIRED: translate("EXPIRED — blocked for human food","समय समाप्त, मानव उपभोग के लिए रोक"),
  } as const;

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-semibold ${styleMap[snap.state]}`}
      title={translate("Remaining time window — not a bacterial safety guarantee", "बचा समय जीवाणुओं से सुरक्षा की गारंटी नहीं है")}
    >
      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>
        {snap.state === "EXPIRED"
          ? labelMap.EXPIRED
          : `${snap.remainingMinutes} ${translate("min left","मिनट शेष")} (${snap.percentLeft}%) · ${labelMap[snap.state]}`}
      </span>
    </div>
  );
}
