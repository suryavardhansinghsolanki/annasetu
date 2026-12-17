import { useState, type FormEvent } from "react";
import { CalendarHeart, Zap } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";

export function EventModePage() {
  const { organisations, events, scheduleWeddingEvent, triggerWeddingFoodReady } = useAnnaSetu();
  const donorOrgs = organisations.filter((o) => o.role === "donor");

  const [eventTitle, setEventTitle] = useState("");
  const [venueLabel, setVenueLabel] = useState("Jaipur Wedding Lawn");
  const [guestCount, setGuestCount] = useState(500);
  const [surplusSharePct, setSurplusSharePct] = useState(20);
  const [actualReadyQty, setActualReadyQty] = useState<Record<string, number>>({});
  const [eventFeedback, setEventFeedback] = useState<string | null>(null);

  const estMin = Math.round(guestCount * (surplusSharePct / 100) * 0.7);
  const estMax = Math.round(guestCount * (surplusSharePct / 100) * 1.2);

  const handleSchedule = (e: FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim()) return;
    const host = donorOrgs[0];
    const created = scheduleWeddingEvent({
      hostOrgId: host?.id ?? "org-donor-caterer",
      hostName: host?.name ?? "Event Host",
      eventTitle: eventTitle.trim(),
      venue: { lat: 26.8691, lng: 75.7963, label: venueLabel.trim() },
      eventDateIso: new Date(Date.now() + 24 * 3_600_000).toISOString(),
      foodReadyTimeIso: new Date(Date.now() + 24 * 3_600_000).toISOString(),
      guestCount,
      estimatedSurplusMin: estMin,
      estimatedSurplusMax: estMax,
      isSynthetic: host?.isSynthetic ?? true,
    });
    setEventFeedback(
      `Scheduled "${created.eventTitle}". T-24h pre-alerts sent to verified shelters & volunteers.`
    );
    setEventTitle("");
  };

  return (
    <>
      <SeoHead
        title="Wedding & Event Mode — AnnaSetu"
        description="Advance surplus scheduling for weddings and events with T-24h receiver pre-commitment and one-tap Food Ready trigger."
        path="/events"
        indexable={false}
      />

      <div className="space-y-6">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <CalendarHeart className="h-5 w-5 text-brand-800" aria-hidden="true" />
            <h1 className="text-xl font-bold text-stone-950">
              Wedding &amp; Large Event Mode
            </h1>
          </div>
          <p className="text-xs text-stone-600">
            Schedule surplus alerts days ahead so verified shelters pre-commit capacity at T-24h and volunteers pre-position at T-2h. Surplus share is a configurable planning assumption, not a factual prediction.
          </p>

          <form onSubmit={handleSchedule} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-xs font-semibold text-stone-700">
              Event / Wedding Name *
              <input
                type="text"
                required
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder="e.g. Sharma Reception"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
              />
            </label>

            <label className="block text-xs font-semibold text-stone-700">
              Venue Address *
              <input
                type="text"
                required
                value={venueLabel}
                onChange={(e) => setVenueLabel(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
              />
            </label>

            <label className="block text-xs font-semibold text-stone-700">
              Expected Guests
              <input
                type="number"
                min={50}
                max={10000}
                value={guestCount}
                onChange={(e) => setGuestCount(Number(e.target.value))}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
              />
            </label>

            <label className="block text-xs font-semibold text-stone-700">
              Configurable Surplus Share (%)
              <input
                type="number"
                min={5}
                max={50}
                value={surplusSharePct}
                onChange={(e) => setSurplusSharePct(Number(e.target.value))}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
              />
            </label>

            <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs font-semibold text-stone-700">
                Planning assumption range: <strong>{estMin}–{estMax} portions</strong> (to be reconfirmed at closing)
              </span>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-brand-800 px-5 text-sm font-bold text-white hover:bg-brand-900"
              >
                Schedule Event Alert
              </button>
            </div>
          </form>

          {eventFeedback && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-950">
              {eventFeedback}
            </p>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-bold text-stone-950">Scheduled Events &amp; One-Tap Trigger</h2>
          {events.map((evt) => (
            <article
              key={evt.id}
              className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm text-xs space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-stone-900">{evt.eventTitle}</h3>
                  <p className="text-stone-600">
                    {evt.venue.label} · {evt.guestCount} guests · Est. surplus:{" "}
                    {evt.estimatedSurplusMin}–{evt.estimatedSurplusMax} portions
                  </p>
                </div>
                <StatusPill status={evt.status} />
              </div>

              <p className="text-stone-700">
                T-24h Pre-Committed Shelters: <strong>{evt.preCommittedReceiverIds.length}</strong> · T-2h Pre-Positioned Volunteers:{" "}
                <strong>{evt.prePositionedVolunteerIds.length}</strong>
              </p>

              {evt.status !== "FOOD_READY_TRIGGERED" && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="number"
                    min={10}
                    max={2000}
                    value={actualReadyQty[evt.id] ?? evt.estimatedSurplusMin}
                    onChange={(e) =>
                      setActualReadyQty((p) => ({ ...p, [evt.id]: Number(e.target.value) }))
                    }
                    className="min-h-[42px] w-36 rounded-xl border border-stone-300 px-3"
                    aria-label="Actual surplus portions"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const qty = actualReadyQty[evt.id] ?? evt.estimatedSurplusMin;
                      const batch = triggerWeddingFoodReady(evt.id, qty);
                      if (batch) {
                        setEventFeedback(
                          `One-tap "Food Ready" launched ${batch.code} (${batch.totalPortions} portions) into Safety Review!`
                        );
                      }
                    }}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-700 px-4 font-bold text-white hover:bg-amber-800"
                  >
                    <Zap className="h-4 w-4" aria-hidden="true" />
                    <span>Tap "Food Ready" Now</span>
                  </button>
                </div>
              )}
            </article>
          ))}
        </section>
      </div>
    </>
  );
}
