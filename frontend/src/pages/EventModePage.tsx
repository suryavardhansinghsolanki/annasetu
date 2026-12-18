import { useTranslation } from "../i18n/locale";
import { useState, type FormEvent } from "react";
import { CalendarHeart, Zap } from "lucide-react";
import { Card, Toast, Confirm, EmptyState, Stepper } from "../components/ui";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";

export function EventModePage() {
  const translate = useTranslation();
  const { locale, organisations, events, scheduleWeddingEvent, triggerWeddingFoodReady } = useAnnaSetu();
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
      `Scheduled "${created.eventTitle}". T-24h pre-alerts sent to verified shelters & volunteers.`,
    );
    setEventTitle("");
  };

  return (
    <>
      <SeoHead
        title={translate("Wedding & Event Mode — AnnaSetu", "विवाह और आयोजन — AnnaSetu")}
        description={translate("Advance surplus scheduling for weddings and events with T-24h receiver pre-commitment and one-tap Food Ready trigger.", "आयोजन से पहले अतिरिक्त भोजन और वितरण की योजना बनाएँ।")}
        path="/events"
        indexable={false}
      />

      <div className="stack">
        <div className="page-head">
          <h1>{locale === "hi" ? "कार्यक्रम की योजना" : "Event planning"}</h1>
          <p>{translate("Coordinate surplus from weddings and large gatherings.", "विवाह और बड़े आयोजनों का अतिरिक्त भोजन बाँटें।")}</p>
        </div>
        <Card className="stack">
          <div className="flex items-center gap-2">
            <CalendarHeart className="h-5 w-5 color-success" aria-hidden="true" />
            <h2>{translate("Schedule a rescue", "पिकअप तय करें")}</h2>
          </div>
          <p className="text-xs subdued">
            {translate("Estimate the food you expect to have left tomorrow. Confirm actual portions at closing.", "कल के लिए अनुमान दें। आयोजन के अंत में वास्तविक मात्रा की पुष्टि करें।")}
          </p>

          <form
            onSubmit={handleSchedule}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
          >
            <label className="block text-xs font-semibold">
              {translate("Event / Wedding Name *", "आयोजन का नाम *")}
              <input
                type="text"
                required
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder={translate("e.g. Sharma Reception", "जैसे शर्मा परिवार का स्वागत समारोह")}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-sm"
              />
            </label>

            <label className="block text-xs font-semibold">
              {translate("Venue Address *", "आयोजन स्थल का पता *")}
              <input
                type="text"
                required
                value={venueLabel}
                onChange={(e) => setVenueLabel(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-sm"
              />
            </label>

            <label className="block text-xs font-semibold">
              {translate("Expected Guests", "अनुमानित अतिथि")}
              <input
                type="number"
                min={50}
                max={10000}
                value={guestCount}
                onChange={(e) => setGuestCount(Number(e.target.value))}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-sm"
              />
            </label>

            <label className="block text-xs font-semibold">
              {translate("Estimated surplus (%)", "अनुमानित अतिरिक्त भोजन (%)")}
              <input
                type="number"
                min={5}
                max={50}
                value={surplusSharePct}
                onChange={(e) => setSurplusSharePct(Number(e.target.value))}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-sm"
              />
            </label>

            <div className="col-span-full flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs font-semibold">
                {translate("Planning assumption range:", "योजना का अनुमान")}{" "}
                <strong>
                  {estMin}–{estMax} {translate("portions", "थालियाँ")}
                </strong>{" "}
                {translate("(to be reconfirmed at closing)", "(अंत में फिर पुष्टि करें)")}
              </span>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl action-fill px-5 text-sm font-bold text-white"
              >
                {translate("Schedule Event Alert", "सूचना तय करें")}
              </button>
            </div>
          </form>

          {eventFeedback && <Toast onClose={() => setEventFeedback(null)}>{eventFeedback}</Toast>}
        </Card>

        <Card className="stack">
          <h2>{translate("Scheduled events", "तय आयोजन")}</h2>
          {!events.length && (
            <EmptyState title={translate("No upcoming events", "कोई आगामी आयोजन नहीं")}>{translate("Schedule an alert for your next event.", "अगले आयोजन की सूचना तय करें।")}</EmptyState>
          )}
          {events.map((evt) => (
            <article
              key={evt.id}
              className="rounded-2xl border border-soft paper p-5 shadow-sm text-xs space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3>{evt.eventTitle}</h3>
                  <p className="subdued">
                    {evt.venue.label} · {evt.guestCount} {translate("guests · Est. surplus:", "अतिथि · अनुमानित अतिरिक्त भोजन")} {evt.estimatedSurplusMin}
                    –{evt.estimatedSurplusMax} {translate("portions", "थालियाँ")}
                  </p>
                </div>
                <StatusPill status={evt.status} />
              </div>

              <p>
                {translate("T-24h Pre-Committed Shelters:", "24 घंटे पहले सहमत आश्रय")} <strong>{evt.preCommittedReceiverIds.length}</strong> {translate("· T-2h Pre-Positioned Volunteers:", "· 2 घंटे पहले तैयार स्वयंसेवक")} <strong>{evt.prePositionedVolunteerIds.length}</strong>
              </p>

              <Stepper
                steps={["Scheduled", "Food ready"]}
                current={evt.status === "FOOD_READY_TRIGGERED" ? 1 : 0}
              />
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
                    className="min-h-[42px] w-36 rounded-xl border border-soft px-3"
                    aria-label={translate("Actual surplus portions", "वास्तविक अतिरिक्त थालियाँ")}
                  />
                  <Confirm
                    variant="primary"
                    title={translate("Send for safety review?", "सुरक्षा समीक्षा के लिए भेजें?")}
                    detail={"Confirm the final surplus at " + evt.venue.label + "."}
                    onConfirm={() => {
                      const qty = actualReadyQty[evt.id] ?? evt.estimatedSurplusMin;
                      const batch = triggerWeddingFoodReady(evt.id, qty);
                      if (batch) {
                        setEventFeedback(
                          `One-tap "Food Ready" launched ${batch.code} (${batch.totalPortions} portions) into Safety Review!`,
                        );
                      }
                    }}
                  >
                    <Zap className="h-4 w-4" aria-hidden="true" />
                    {translate("Food ready", "भोजन तैयार है")}
                  </Confirm>
                </div>
              )}
            </article>
          ))}
        </Card>
      </div>
    </>
  );
}
