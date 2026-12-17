import { expect, test } from "@playwright/test";

test.describe("Phase 0 Smoke & SEO/Mobile Gates", () => {
  test("renders live backend health, SEO tags, and bilingual toggle without overflow", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto("/");

    // SEO metadata & semantic landmark checks
    await expect(page).toHaveTitle(/AnnaSetu/i);
    const metaDesc = page.locator('meta[name="description"]');
    await expect(metaDesc).toHaveAttribute("content", /AnnaSetu/i);
    const canonical = page.locator('link[rel="canonical"]');
    await expect(canonical).toHaveAttribute("href", /https:\/\//);

    // Single H1 & honesty guardrail visible
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(
      page.getByText(/This system does not detect bacteria or certify food quality/i)
    ).toBeVisible();

    // Live API + DB health check succeeds
    await expect(page.getByText("Operational")).toBeVisible({ timeout: 15000 });

    // Toggle to Hindi & verify <html lang="hi">
    await page.getByRole("button", { name: /Switch language to Hindi/i }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await expect(page.getByText("सक्रिय (Operational)")).toBeVisible();

    // Mobile & desktop overflow check (must fit strictly within viewport width)
    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(overflow).toBe(false);

    expect(consoleErrors).toEqual([]);
  });

  test("serves robots.txt and sitemap.xml cleanly", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    expect(await robots.text()).toContain("Disallow: /admin");

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    expect(await sitemap.text()).toContain("<urlset");
  });
});
