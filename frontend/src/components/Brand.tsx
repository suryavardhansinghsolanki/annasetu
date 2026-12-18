import { useTranslation } from "../i18n/locale";
import { Link, useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { ArrowUpRight, Moon, Sun, Languages } from "lucide-react";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import { DEMO_ACCOUNTS, getDefaultHomeForRole } from "../lib/rbac";
import { Button, Toast } from "./ui";
import "./brand.css";

export function Brand() {
  const translate = useTranslation();
  return (
    <Link to="/" className="brand" aria-label={translate("AnnaSetu home", "अन्नसेतु मुख्य पृष्ठ")}>
      <svg aria-hidden viewBox="0 0 52 52" width="46" height="46" fill="none">
        <path fill="currentColor" d="M2 25h48c-1 9-9 18-19 19h-9C12 43 4 35 2 25Z" />
        <path stroke="var(--logo-cut,var(--surface))" strokeWidth="3.5" d="M10 40Q26 16 42 40" />
        <path
          fill="currentColor"
          d="M24 22C12 22 8 14 7 7c10 0 18 6 17 15Zm3 0C26 10 33 4 45 3c-1 11-8 19-18 19Z"
        />
        <path stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" d="M18 48h16" />
      </svg>
      AnnaSetu
    </Link>
  );
}

export function Preferences() {
  const { locale, toggleLocale } = useAnnaSetu();
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === "dark");
  useEffect(() => {
    const watch = new MutationObserver(() => setDark(document.documentElement.dataset.theme === "dark"));
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => watch.disconnect();
  }, []);
  return (
    <div className="preferences">
      <Button
        variant="ghost"
        aria-label={
          locale === "en" ? "Switch language to Hindi · हिं" : "Switch language to English · EN"
        }
        onClick={toggleLocale}
      >
        <Languages aria-hidden />
        {locale === "en" ? "हिं" : "EN"}
      </Button>
      <Button
        variant="ghost"
        aria-label={dark ? "Light mode" : "Dark mode"}
        onClick={() => {
          const theme = dark ? "light" : "dark";
          document.documentElement.dataset.theme = theme;
          setDark(!dark);
          try {
            localStorage.setItem("anna-theme", theme);
          } catch {
            /* Theme still applies for this session. */
          }
        }}
      >
        {dark ? <Sun /> : <Moon />}
      </Button>
    </div>
  );
}

export function DemoAccounts() {
  const translate = useTranslation();
  const { demoEnabled, authLoading, locale, loginAsDemoRole } = useAnnaSetu();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const navigate = useNavigate();
  if (!demoEnabled || authLoading) return null;
  return (
    <section className="demo-accounts">
      <h2>{locale === "hi" ? "स्थानीय डेमो खाते" : "Local demo accounts"}</h2>
      {error && <Toast tone="danger">{translate("Demo sign-in failed. Check the local server and try again.", "डेमो लॉगिन विफल। स्थानीय सर्वर जाँचकर फिर कोशिश करें।")}</Toast>}
      <div>
        {DEMO_ACCOUNTS.map((a) => (
          <button
            key={a.role}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(false);
              try {
                const u = await loginAsDemoRole(a.role);
                if (u) navigate(getDefaultHomeForRole(u.role));
                else setError(true);
              } catch {
                setError(true);
              } finally {
                setBusy(false);
              }
            }}
          >
            {locale === "hi" ? a.labelHi : a.label}
            <ArrowUpRight size={15} aria-hidden />
          </button>
        ))}
      </div>
    </section>
  );
}

export function ImpactCount() {
  const { organisations, allocations, locale } = useAnnaSetu();
  const meals = allocations
    .filter((a) => a.status === "DELIVERED")
    .reduce((n, a) => n + a.deliveredPortions, 0);
  const active = organisations.filter(
    (o) => o.role === "receiver" && o.isOpen && o.verificationStatus === "VERIFIED",
  ).length;
  return (
    <dl className="impact-count">
      <div>
        <dt>{locale === "hi" ? "बचाए गए भोजन" : "Meals rescued"}</dt>
        <dd>{meals.toLocaleString("en-IN")}</dd>
      </div>
      <div>
        <dt>{locale === "hi" ? "सक्रिय एनजीओ" : "Active NGOs"}</dt>
        <dd>{active}</dd>
      </div>
    </dl>
  );
}

// An original cut-paper Jaipur skyline. Reuse the same geometry in the daylight and dusk palettes.
export function BridgeScene() {
  return (
    <svg
      className="scenery"
      preserveAspectRatio="xMidYMax slice"
      viewBox="0 0 720 410"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="var(--sky,#e9efdb)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--horizon,#f9c775)" />
        </linearGradient>
        <linearGradient id="river" x2="0" y2="1">
          <stop stopColor="#8dbaa0" />
          <stop offset="1" stopColor="#207962" />
        </linearGradient>
        <g id="kiosk">
          <path d="M0 0h50v64H0z" fill="#cf6544" />
          <path d="M5 61V18Q13 3 21 18v43m8 0V18Q37 3 45 18v43" fill="#823e36" />
          <path d="M-5 4h60M1 9h48" stroke="#ffc574" strokeWidth="4" />
          <path d="M0 0c0-24 22-21 25-36C28-21 50-24 50 0" fill="#f59555" />
          <path d="M12 0q-1-12 13-30-5 17-3 30" fill="#ffc574" />
          <path d="M25-32v-14" stroke="#ffd28d" strokeWidth="3" />
          <circle cx="25" cy="-46" r="3" fill="#ffc574" />
        </g>
        <g id="sprig">
          <path d="M0 0Q12-43 42-74" stroke="currentColor" strokeWidth="3" />
          {[0, 1, 2, 3].map((i) => (
            <path
              key={i}
              transform={"translate(" + i * 10 + " " + -i * 18 + ")"}
              fill="currentColor"
              d="M6-13Q-15-18-8-44 8-33 6-13M5-13q20-21 35-10Q25-6 5-13"
            />
          ))}
        </g>
        <g id="wheel">
          <circle r="19" fill="#132e2b" />
          <circle r="11" fill="#eae9c4" />
          <circle r="6" fill="#53736a" />
        </g>
      </defs>
      <path fill="url(#sky)" d="M0 0h720v300H0z" />
      <circle cx="467" cy="137" r="110" fill="#f9bb54" opacity=".12" />
      <circle cx="467" cy="137" r="91" fill="#ffa934" opacity=".3" />
      <circle cx="467" cy="137" r="78" fill="#ffca62" />
      <g stroke="var(--birds,#235943)" strokeWidth="3" strokeLinecap="round" className="birds">
        <path d="M301 61q9-2 14 6 4-11 13-12m-59 42q8-2 13 5 3-10 12-11m52-4q6 0 9 5 4-7 9-8" />
      </g>
      <g fill="#ffe09f" opacity=".65">
        <path d="M527 97q8-12 22-9 13-25 34-4 16-2 19 8l37 5Zm-403 23q8-11 22-9 18-26 42 2l41 7Zm220 18 25-4q10-14 25-4 18-2 21 8Z" />
      </g>
      <path
        d="M0 131 70 118l78 47 103-35 65 38 67 9 38-15 52 10 77-38 43 2 89-28 38 5v153H0"
        fill="#eeaa66"
      />
      <path
        d="M0 228V160h41v-24h33v42h94v-27h32v49h17v-19h34v19h17v-46h40v55h26v-22h30v-16h48v34h46v-25h28v-20h58v23h72v-71h47v35h42v-14h35v118"
        fill="#c76d50"
      />
      <g fill="#ef905a">
        {Array.from({ length: 23 }, (_, i) => (
          <path
            key={i}
            transform={"translate(" + i * 33 + " " + (191 + (i % 4) * 5) + ")"}
            d="M0 42V9h6Q12-5 18 9h6v33"
          />
        ))}
      </g>
      <use href="#kiosk" transform="translate(97 144) scale(1.45)" />
      <use href="#kiosk" x="51" y="166" />
      <use href="#kiosk" x="168" y="166" />
      <use href="#kiosk" transform="translate(566 157) scale(1.15)" />
      <use href="#kiosk" x="630" y="129" />
      <use href="#kiosk" x="516" y="185" />
      <path
        d="M0 215q51-96 112-30 57-9 83 32 19-11 40 3 31-15 61 5h160q38-35 77-8 10-45 54-27 59-68 133-22v110H0"
        fill="#407a57"
      />
      <path
        d="M0 215q64-56 118 1 49-25 76 23h356q19-29 45-19 33-40 60-12 49-48 65-36v92H0"
        fill="#1c5b46"
      />
      <path d="M0 258h720v152H0z" fill="url(#river)" />
      {Array.from({ length: 19 }, (_, i) => (
        <path
          key={i}
          d={"M" + (415 + ((i * 57) % 91)) + " " + (274 + i * 7) + "h" + (12 + ((i * 31) % 54))}
          stroke="#ffdd94"
          strokeWidth="3"
          strokeLinecap="round"
          opacity=".85"
        />
      ))}
      {Array.from({ length: 22 }, (_, i) => (
        <path
          key={i}
          d={"M" + ((i * 129) % 700) + " " + (288 + ((i * 31) % 114)) + "h" + (12 + ((i * 31) % 54))}
          stroke="#eae9bd"
          strokeWidth="2"
          strokeLinecap="round"
          opacity=".45"
        />
      ))}
      <path
        d="M0 237h720v90h-34a72 72 0 0 0-144 0h-25a72 72 0 0 0-144 0h-26a72 72 0 0 0-144 0h-25a72 72 0 0 0-144 0H0"
        fill="#8d4536"
      />
      <path
        d="M0 235h720v89h-26a78 78 0 0 0-156 0h-14a78 78 0 0 0-156 0h-16a78 78 0 0 0-156 0h-14a78 78 0 0 0-156 0H0"
        fill="#e3814d"
      />
      <path d="M0 236h720M0 244h720" stroke="#ffd084" strokeWidth="5" />
      {[180, 350, 520].map((x) => (
        <path key={x} d={"M" + x + " 319h20m-26 7h32"} stroke="#673f31" strokeWidth="6" />
      ))}
      <g className="runner" transform="translate(312 213)">
        <use href="#wheel" />
        <use href="#wheel" x="100" />
        <path
          d="M-24 0Q-23-33 18-29h17l6 27h22q17-12 13-42l-6-17h13L98-21 78 7H29L20-7H-5Z"
          fill="#ffba37"
          stroke="#743922"
          strokeWidth="3"
        />
        <path d="M79-6Q92-36 122-9Z" fill="#f1962c" />
        <path d="M-8-33h41" stroke="#203730" strokeWidth="9" strokeLinecap="round" />
        <path d="M70-62h18v12H75" fill="#fff2ae" />
        <rect x="-33" y="-69" width="46" height="33" rx="4" fill="#f6f1d7" />
        <path d="M-22-53H1a12 12 0 0 1-23 0m11-2q-10 0-8-8 8 1 8 8m1 0q9 0 9-9-9 1-9 9" fill="#22674b" />
        <path d="M21-47h24q10 1 11 13L52-9H40l-2-21-19-1Z" fill="#253b43" />
        <path d="M40-12h12l9 7H40" fill="#11362c" />
        <path d="M17-42q-3-42 14-46 15-4 19 9l10 14 16 1v9H52l-9-7 1 22Z" fill="#fff3d0" />
        <path d="M24-84q-39 0-51-19 30 9 44 4l18 5-1 13Z" fill="#ff9a35" />
        <path d="M29-100h23l2 8-5 1-1 8-14-1Z" fill="#964326" />
        <path d="M25-92q-10-28 14-28 14 0 17 17H41l-2 12Z" fill="#ffb833" />
        <path d="M42-103h17" stroke="#183d32" strokeWidth="4" />
      </g>
      <path
        fill="#144b38"
        d="M0 284q50-12 87 32 84-13 97 55 40-4 79 39H0m720-171q-58 4-70 76-48-14-73 49-38-6-70 46h213Z"
      />
      <g color="#79ad67">
        <use href="#sprig" transform="translate(67 374) scale(1.45)" />
        <use href="#sprig" transform="translate(653 392) scale(-1.35 1.4)" />
      </g>
      <g color="#0a392c">
        <use href="#sprig" transform="translate(22 395) scale(1.7)" />
        <use href="#sprig" transform="translate(703 400) scale(-1.9 2)" />
        <use href="#sprig" x="147" y="424" />
        <use href="#sprig" transform="translate(581 428) scale(-1 1)" />
      </g>
      <path d="M0 354q164 21 236 56H0m720-67q-85 7-194 67h194" fill="#0a392c" />
    </svg>
  );
}
