import { useTranslation, hindiLabel } from "../i18n/locale";
import { Badge } from "./ui";

export function StatusPill({ status }: { status: string }) {
  const translate=useTranslation(); const tone = /^(ELIGIBLE|VERIFIED|DELIVERED|APPROVED|AVAILABLE|COMPLETED|SETTLED|ACTIVE)$/.test(status)
    ? "success"
    : /^(REJECTED|RECALLED|SUSPENDED|EXPIRED|HELD|HOLD|DISPUTED)$/.test(status)
      ? "danger"
      : /^(PENDING|OFFERED|SUBMITTED|PARTIALLY_DELIVERED|RESERVED|REVIEW_REQUIRED|MANUAL_REVIEW)$/.test(
            status,
          )
        ? "warning"
        : /^(ACCEPTED|PICKED_UP|ASSIGNED|PLANNED)$/.test(status)
          ? "info"
          : "neutral";
  return (
    <Badge tone={tone}>{translate(status.charAt(0) + status.slice(1).toLowerCase().replaceAll("_", " "),hindiLabel(status))}</Badge>
  );
}
