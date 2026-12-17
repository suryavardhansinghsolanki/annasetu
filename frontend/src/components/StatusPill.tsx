export function StatusPill({ status }: { status: string }) {
  const palette: Record<string, string> = {
    ELIGIBLE: "bg-emerald-100 text-emerald-900 border-emerald-300",
    VERIFIED: "bg-emerald-100 text-emerald-900 border-emerald-300",
    DELIVERED: "bg-emerald-100 text-emerald-900 border-emerald-300",
    COMPLETED: "bg-emerald-100 text-emerald-900 border-emerald-300",
    SETTLED: "bg-emerald-100 text-emerald-900 border-emerald-300",
    PLANNED: "bg-sky-100 text-sky-900 border-sky-300",
    ACCEPTED: "bg-sky-100 text-sky-900 border-sky-300",
    PICKED_UP: "bg-indigo-100 text-indigo-900 border-indigo-300",
    SUBMITTED: "bg-amber-100 text-amber-900 border-amber-300",
    REVIEW_REQUIRED: "bg-amber-100 text-amber-900 border-amber-300",
    PENDING: "bg-amber-100 text-amber-900 border-amber-300",
    PARTIALLY_DELIVERED: "bg-amber-100 text-amber-900 border-amber-300",
    OFFERED: "bg-amber-100 text-amber-900 border-amber-300",
    RESERVED: "bg-amber-100 text-amber-900 border-amber-300",
    REJECTED: "bg-red-100 text-red-900 border-red-300",
    EXPIRED: "bg-stone-200 text-stone-900 border-stone-400",
    RECALLED: "bg-red-200 text-red-950 border-red-500",
    HOLD: "bg-red-100 text-red-900 border-red-300",
    HELD: "bg-red-100 text-red-900 border-red-300",
    SUSPENDED: "bg-red-100 text-red-900 border-red-300",
    CANCELLED: "bg-stone-200 text-stone-800 border-stone-300",
  };
  const cls = palette[status] ?? "bg-stone-100 text-stone-800 border-stone-300";

  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${cls}`}>
      {status}
    </span>
  );
}
