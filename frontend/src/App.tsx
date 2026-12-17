import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { AnnaSetuProvider } from "./context/AnnaSetuContext";
import { AboutPage } from "./pages/AboutPage";
import { AdminConsolePage } from "./pages/AdminConsolePage";
import { AuthOnboardingPage } from "./pages/AuthOnboardingPage";
import { DonorDashboardPage } from "./pages/DonorDashboardPage";
import { EventModePage } from "./pages/EventModePage";
import { LandingPage } from "./pages/LandingPage";
import { MatchingEnginePage } from "./pages/MatchingEnginePage";
import { PassportHandoverPage } from "./pages/PassportHandoverPage";
import { PublicImpactPage } from "./pages/PublicImpactPage";
import { ReceiverDashboardPage } from "./pages/ReceiverDashboardPage";
import { RouteMapPage } from "./pages/RouteMapPage";
import { SafetyReviewPage } from "./pages/SafetyReviewPage";
import { SponsorPortalPage } from "./pages/SponsorPortalPage";
import { VolunteerTransportPage } from "./pages/VolunteerTransportPage";
import { WhatsAppAssistantPage } from "./pages/WhatsAppAssistantPage";

export function App() {
  return (
    <BrowserRouter>
      <AnnaSetuProvider>
        <Layout>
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
        </Layout>
      </AnnaSetuProvider>
    </BrowserRouter>
  );
}

export default App;
