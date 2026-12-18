import { useTranslation } from "../i18n/locale";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, MessageCircle, Send } from "lucide-react";
import { Card, Toast } from "../components/ui";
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
  const translate = useTranslation();
  const { locale, organisations, createDonationBatch } = useAnnaSetu();
  const [messages, setMessages] = useState<WhatsAppChatMessage[]>([
    {
      id: "wa-init",
      sender: "ASSISTANT",
      text: "Namaste! Send a surplus food message in English or Hinglish. I will extract fields and ask for any missing safety details before creating a listing.",
      timestampIso: new Date().toISOString(),
    },
  ]);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages]);
  const [inputText, setInputText] = useState("");
  const [draft, setDraft] = useState<WhatsAppParsedDraft>(() => parseWhatsAppMessage(""));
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
      temperatureCelsius:
        draft.storageClass === "HOT_HELD" ? 66 : draft.storageClass === "CHILLED" ? 4 : null,
      photoHash: `wa-photo-${Date.now()}`,
      donorDeclarationAccepted: true,
    });
    setCreatedBatchMsg(
      `Listing ${created.code} created -> Status: ${created.status}. Ready for Safety Reviewer approval!`,
    );
  };

  return (
    <>
      <SeoHead
        title={translate("WhatsApp Hinglish & English Rescue Assistant — AnnaSetu", "WhatsApp सहायक — AnnaSetu")}
        description={translate("Rule-based Hinglish/English surplus extraction simulator with mandatory confirmation of cooked time and storage.", "अंग्रेज़ी या हिंग्लिश में भोजन का विवरण दर्ज करें।")}
        path="/whatsapp"
        indexable={false}
      />

      <div className="stack">
        <div className="page-head">
          <h1>{locale === "hi" ? "व्हाट्सऐप सहायक" : "WhatsApp assistant"}</h1>
          <p>{translate("Try a donation in English or Hinglish. This simulator creates a local draft.", "अंग्रेज़ी या हिंग्लिश में दान लिखें। डेमो स्थानीय मसौदा बनाएगा।")}</p>
        </div>
        <div className="split">
          <Card className="stack">
            <h2>
              <MessageCircle />
              {translate("Conversation", "बातचीत")}
            </h2>
            <div
              ref={log}
              role="log"
              aria-label={translate("Donation chat", "दान की बातचीत")}
              className="chat-log space-y-2.5 overflow-y-auto rounded-xl border border-soft tint p-3 max-h-[340px]"
            >
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    m.sender === "DONOR"
                      ? "ml-auto action-fill text-white"
                      : "mr-auto border border-soft paper"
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
                aria-label={translate("Message", "संदेश")}
                placeholder={translate("Type English or Hinglish message...", "अंग्रेज़ी या हिंग्लिश में लिखें…")}
                className="min-h-[44px] flex-1 rounded-xl border border-soft px-3 text-sm"
              />
              <button
                type="submit"
                aria-label={translate("Send message", "संदेश भेजें")}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl action-fill px-4 text-sm font-bold text-white"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{translate("Send", "भेजें")}</span>
              </button>
            </form>
            <h3>{translate("Try an example", "उदाहरण आज़माएँ")}</h3>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {SAMPLE_MESSAGES.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => sendMessage(sample)}
                  className="rounded-lg border border-soft tint-success px-2.5 py-1.5 text-left text-xs font-semibold color-success"
                >
                  {sample}
                </button>
              ))}
            </div>
          </Card>

          <Card className="stack">
            <h2>{translate("Donation details", "दान का विवरण")}</h2>
            <p className="text-xs subdued">{draft.confidenceNote}</p>

            <dl className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl tint p-3">
                <dt className="subdued">{translate("Quantity", "मात्रा")}</dt>
                <dd className="font-bold">{draft.portions ?? "Missing"}</dd>
              </div>
              <div className="rounded-xl tint p-3">
                <dt className="subdued">{translate("Dietary", "आहार")}</dt>
                <dd className="font-bold">{draft.dietary ?? "Missing"}</dd>
              </div>
              <div className="rounded-xl tint p-3">
                <dt className="subdued">{translate("Category", "श्रेणी")}</dt>
                <dd className="font-bold">{draft.category ?? "Missing"}</dd>
              </div>
              <div className="rounded-xl tint p-3">
                <dt className="subdued">{translate("Cooked Time", "पकाने का समय")}</dt>
                <dd className="font-bold">
                  {draft.prepTimeIso
                    ? new Date(draft.prepTimeIso).toLocaleTimeString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })
                    : "Time needed"}
                </dd>
              </div>
              <div className="rounded-xl tint p-3">
                <dt className="subdued">{translate("Storage / Packing", "भंडारण या पैकिंग")}</dt>
                <dd className="font-bold">
                  {draft.storageClass ?? "Missing"} / {draft.packedStatus ?? "Missing"}
                </dd>
              </div>
              <div className="rounded-xl tint p-3">
                <dt className="subdued">{translate("Pickup Location", "पिकअप का स्थान")}</dt>
                <dd className="font-bold">{draft.locationLabel ?? "Missing"}</dd>
              </div>
            </dl>

            <button
              type="button"
              disabled={draft.missingFields.length > 0}
              onClick={confirmAndCreate}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl action-fill px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:tint"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>
                {draft.missingFields.length > 0
                  ? `Still needed · ${draft.missingFields.map((s) => s.replaceAll("_", " ").toLowerCase()).join(", ")}`
                  : "Confirm & Create Donation Batch"}
              </span>
            </button>

            {createdBatchMsg && <Toast>{createdBatchMsg}</Toast>}
          </Card>
        </div>
      </div>
    </>
  );
}
