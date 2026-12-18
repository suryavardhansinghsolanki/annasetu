import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./App";

// Apply the saved preference before React renders, under the site's same-origin script policy.
try {
  if (localStorage.getItem("anna-theme") === "dark") document.documentElement.dataset.theme = "dark";
} catch {
  // Storage can be unavailable in private browsing.
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
