import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AnnaSetu Phase 0 App", () => {
  it("renders safety disclaimer, SEO heading, and live health response", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: "ok",
          service: "annasetu-api",
          version: "0.1.0",
          environment: "test",
          server_time_utc: "2026-12-17T17:30:00Z",
          database: {
            connected: true,
            dialect: "postgresql",
            postgis_enabled: true,
            postgis_version: "3.4",
            error: null,
          },
          safety_disclaimer:
            "This system does not detect bacteria or certify food quality.",
          request_id: "req-test-1234",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(<App />);

    expect(
      screen.getByRole("heading", { level: 1, name: /Bridge surplus plates/i })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/This system does not detect bacteria or certify food quality/i)
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Operational")).toBeInTheDocument();
    });
    expect(screen.getByText(/Ready \(3\.4\)/i)).toBeInTheDocument();
  });

  it("toggles between English and Hindi labels cleanly", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("Offline"));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Backend Unreachable")).toBeInTheDocument();
    });

    const toggleBtn = screen.getByRole("button", { name: /Switch language to Hindi/i });
    fireEvent.click(toggleBtn);

    expect(document.documentElement.lang).toBe("hi");
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /भोजन खराब होने से पहले अतिरिक्त थालियों/i,
      })
    ).toBeInTheDocument();
    expect(screen.getByText("बैकएंड उपलब्ध नहीं है")).toBeInTheDocument();
  });
});
