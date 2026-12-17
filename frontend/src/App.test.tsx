import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AnnaSetu Full Frontend Integration", () => {
  it("renders landing, safety guardrail, and bilingual toggle cleanly", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes("/api/v1/health")) {
        return new Response(
          JSON.stringify({
            status: "ok",
            service: "annasetu-api",
            version: "0.1.0",
            environment: "test",
            server_time_utc: "2026-12-18T12:00:00Z",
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
        );
      }
      if (url.includes("/api/v1/auth/demo-accounts")) {
        return new Response(JSON.stringify({ demo_enabled: true, accounts: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ code: "UNAUTHENTICATED", message: "Guest" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    });

    render(<App />);

    expect(
      screen.getByRole("heading", { level: 1, name: /Bridge surplus plates/i })
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/This system does not detect bacteria or certify food quality/i).length
    ).toBeGreaterThan(0);

    await waitFor(() => {
      expect(screen.getByText("Operational")).toBeInTheDocument();
    });

    const toggleBtn = screen.getByRole("button", { name: /Switch language to Hindi/i });
    fireEvent.click(toggleBtn);
    expect(document.documentElement.lang).toBe("hi");
  });
});
