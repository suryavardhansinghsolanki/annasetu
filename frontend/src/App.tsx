import { Suspense, lazy, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Layout } from "./components/Layout";
import { RoleGuard } from "./components/RoleGuard";
import { AnnaSetuProvider } from "./context/AnnaSetuContext";
import { LandingPage } from "./pages/LandingPage";

const AboutPage = lazy(() => import("./pages/AboutPage").then((m) => ({ default: m.AboutPage })));
const AdminConsolePage = lazy(() =>
  import("./pages/AdminConsolePage").then((m) => ({ default: m.AdminConsolePage }))
);
const AuthOnboardingPage = lazy(() =>
  import("./pages/AuthOnboardingPage").then((m) => ({ default: m.AuthOnboardingPage }))
);
const DonorDashboardPage = lazy(() =>
  import("./pages/DonorDashboardPage").then((m) => ({ default: m.DonorDashboardPage }))
);
const EventModePage = lazy(() =>
  import("./pages/EventModePage").then((m) => ({ default: m.EventModePage }))
);
const MatchingEnginePage = lazy(() =>
  import("./pages/MatchingEnginePage").then((m) => ({ default: m.MatchingEnginePage }))
);
const PassportHandoverPage = lazy(() =>
  import("./pages/PassportHandoverPage").then((m) => ({ default: m.PassportHandoverPage }))
);
const PublicImpactPage = lazy(() =>
  import("./pages/PublicImpactPage").then((m) => ({ default: m.PublicImpactPage }))
);
const ReceiverDashboardPage = lazy(() =>
  import("./pages/ReceiverDashboardPage").then((m) => ({ default: m.ReceiverDashboardPage }))
);
const RouteMapPage = lazy(() =>
  import("./pages/RouteMapPage").then((m) => ({ default: m.RouteMapPage }))
);
const SafetyReviewPage = lazy(() =>
  import("./pages/SafetyReviewPage").then((m) => ({ default: m.SafetyReviewPage }))
);
const SponsorPortalPage = lazy(() =>
  import("./pages/SponsorPortalPage").then((m) => ({ default: m.SponsorPortalPage }))
);
const VolunteerTransportPage = lazy(() =>
  import("./pages/VolunteerTransportPage").then((m) => ({ default: m.VolunteerTransportPage }))
);
const WhatsAppAssistantPage = lazy(() =>
  import("./pages/WhatsAppAssistantPage").then((m) => ({ default: m.WhatsAppAssistantPage }))
);

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);
  return null;
}

export function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ScrollToTop />
      <AnnaSetuProvider>
        <Layout>
          <Suspense
            fallback={
              <div className="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-600">
                Loading view...
              </div>
            }
          >
            <RoleGuard>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/auth" element={<AuthOnboardingPage />} />
                <Route path="/donor" element={<DonorDashboardPage />} />
                <Route path="/safety" element={<SafetyReviewPage />} />
                <Route path="/receiver" element={<ReceiverDashboardPage />} />
                <Route path="/matching" element={<MatchingEnginePage />} />
                <Route path="/volunteer" element={<VolunteerTransportPage />} />
                <Route path="/routes" element={<RouteMapPage />} />
                <Route path="/passport" element={<PassportHandoverPage />} />
                <Route path="/passport/:batchId" element={<PassportHandoverPage />} />
                <Route path="/events" element={<EventModePage />} />
                <Route path="/whatsapp" element={<WhatsAppAssistantPage />} />
                <Route path="/sponsor" element={<SponsorPortalPage />} />
                <Route path="/impact" element={<PublicImpactPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/admin" element={<AdminConsolePage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </RoleGuard>
          </Suspense>
        </Layout>
      </AnnaSetuProvider>
    </BrowserRouter>
  );
}

export default App;
