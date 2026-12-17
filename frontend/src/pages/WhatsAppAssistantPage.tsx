import { useState, type FormEvent } from "react";
import { CheckCircle2, MessageCircle, Send } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import { parseWhatsAppMessage } from "../lib/engines";
import type { WhatsAppChatMessage, WhatsAppParsedDraft } from "../types/annasetu";

const SAMPLE_MESSAGES = [
  "We have 80 vegetarian meals available. Pickup within 45 minutes.",
  "Cooked at 7:30 PM, packed in boxes. Location sent.",
  "120 veg thali ready hai, 30 min me pickup, cooked 20 mins ago packed at MI Road",
  "50 paneer gravy plates chilled, made at 8:00 PM at Vaishali Nagar",
];

export function WhatsAppAssistantPage() {
  const { organisations, createDonationBatch } = useAnnaSetu();
  const [messages, setMessages] = useState<WhatsAppChatMessage[]>([
    {
      id: "wa-init",
      sender: "ASSISTANT",
      text: "Namaste! Send a surplus food message in English or Hinglish. I will extract fields and ask for any missing safety details before creating a listing.",
      timestampIso: new Date().toISOString(),
    },
  ]);
  const [inputText, setInputText] = useState("");
  const [draft, setDraft] = useState<WhatsAppParsedDraft>(() =>
    parseWhatsAppMessage("")
  );
  const [createdBatchMsg, setCreatedBatchMsg] = useState<string | null>(null);

  const sendMessage = (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed) return;

    const parsed = parseWhatsAppMessage(trimmed, draft);
    setDraft(parsed);

    const reply =
      parsed.followUpQuestion ??
      `Understood: ${parsed.portions} ${parsed.dietary} portions (${parsed.foodName}), ${parsed.storageClass}, location: ${parsed.locationLabel}. Click "Confirm & Create Batch" to submit for Safety Review!`;

    setMessages((prev) => [
      ...prev,
      {
        id: `wa-u-${Date.now()}`,
        sender: "DONOR",
        text: trimmed,
        timestampIso: new Date().toISOString(),
      },
      {
        id: `wa-a-${Date.now() + 1}`,
        sender: "ASSISTANT",
        text: reply,
        timestampIso: new Date().toISOString(),
      },
    ]);
    setInputText("");
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage(inputText);
  };

  const confirmAndCreate = () => {
    if (draft.missingFields.length > 0 || !draft.portions || !draft.prepTimeIso) return;
    const donor = organisations.find((o) => o.role === "donor") ?? organisations[0];
    const pickupMins = draft.pickupWithinMinutes ?? 45;
    const prepMs = Date.parse(draft.prepTimeIso);
    const created = createDonationBatch({
      donorOrgId: donor.id,
      foodName: draft.foodName ?? "WhatsApp Surplus Meals",
      category: draft.category ?? "COOKED_STAPLES",
      dietary: draft.dietary ?? "VEG",
      totalPortions: draft.portions,
      unit: "portions",
      prepAtIso: draft.prepTimeIso,
      declaredUseByIso: new Date(prepMs + 4 * 3_600_000).toISOString(),
      pickupWindowEndIso: new Date(Date.now() + pickupMins * 60_000).toISOString(),
      storageClass: draft.storageClass ?? "HOT_HELD",
      handlingHistory: `WhatsApp confirmed (${draft.packedStatus ?? "PACKED"}) at ${draft.locationLabel}`,
      alreadyServedToCustomers: false,
      allergensDeclared: true,
      allergensList: [],
      temperatureCelsius: draft.storageClass === "HOT_HELD" ? 66 : draft.storageClass === "CHILLED" ? 4 : null,
      photoHash: `wa-photo-${Date.now()}`,
      donorDeclarationAccepted: true,
    });
    setCreatedBatchMsg(
      `Listing ${created.code} created -> Status: ${created.status}. Ready for Safety Reviewer approval!`
    );
  };

  return (
    <>
      <SeoHead
        title="WhatsApp Hinglish & English Rescue Assistant — AnnaSetu"
        description="Rule-based Hinglish/English surplus extraction simulator with mandatory confirmation of cooked time and storage."
        path="/whatsapp"
        indexable={false}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="flex flex-col rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-brand-800" aria-hidden="true" />
            <h1 className="text-lg font-bold text-stone-950">
              WhatsApp Rescue Assistant (Simulator)
            </h1>
          </div>
          <p className="mt-1 text-xs text-stone-600">
            Deterministic Hinglish &amp; English parser runs first; missing cooked time or storage always triggers a follow-up question.
          </p>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {SAMPLE_MESSAGES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => sendMessage(sample)}
                className="rounded-lg border border-brand-800/20 bg-brand-50 px-2.5 py-1.5 text-left text-[11px] font-semibold text-brand-900 hover:bg-brand-100"
              >
                {sample}
              </button>
            ))}
          </div>

          <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50 p-3 max-h-[340px]">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  m.sender === "DONOR"
                    ? "ml-auto bg-brand-800 text-white"
                    : "mr-auto border border-stone-200 bg-white text-stone-900"
                }`}
              >
                {m.text}
              </div>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="mt-3 flex gap-2">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Type English or Hinglish message..."
              className="min-h-[44px] flex-1 rounded-xl border border-stone-300 px-3 text-sm"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-brand-800 px-4 text-sm font-bold text-white"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Send</span>
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-stone-950">
            Structured Safety Extraction Inspector
          </h2>
          <p className="text-xs text-stone-600">{draft.confidenceNote}</p>

          <dl className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-stone-50 p-3">
              <dt className="text-stone-500">Quantity</dt>
              <dd className="font-bold text-stone-900">{draft.portions ?? "Missing"}</dd>
            </div>
            <div className="rounded-xl bg-stone-50 p-3">
              <dt className="text-stone-500">Dietary</dt>
              <dd className="font-bold text-stone-900">{draft.dietary ?? "Missing"}</dd>
            </div>
            <div className="rounded-xl bg-stone-50 p-3">
              <dt className="text-stone-500">Category</dt>
              <dd className="font-bold text-stone-900">{draft.category ?? "Missing"}</dd>
            </div>
            <div className="rounded-xl bg-stone-50 p-3">
              <dt className="text-stone-500">Cooked Time</dt>
              <dd className="font-bold text-stone-900">
                {draft.prepTimeIso
                  ? new Date(draft.prepTimeIso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })
                  : "MISSING (Must Ask)"}
              </dd>
            </div>
            <div className="rounded-xl bg-stone-50 p-3">
              <dt className="text-stone-500">Storage / Packing</dt>
              <dd className="font-bold text-stone-900">
                {draft.storageClass ?? "Missing"} / {draft.packedStatus ?? "Missing"}
              </dd>
            </div>
            <div className="rounded-xl bg-stone-50 p-3">
              <dt className="text-stone-500">Pickup Location</dt>
              <dd className="font-bold text-stone-900">{draft.locationLabel ?? "Missing"}</dd>
            </div>
          </dl>

          <button
            type="button"
            disabled={draft.missingFields.length > 0}
            onClick={confirmAndCreate}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-brand-800 px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:bg-stone-300"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>
              {draft.missingFields.length > 0
                ? `Cannot Create — Missing: ${draft.missingFields.join(", ")}`
                : "Confirm & Create Donation Batch"}
            </span>
          </button>

          {createdBatchMsg && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-950">
              {createdBatchMsg}
            </p>
          )}
        </section>
      </div>
    </>
  );
}
