import { expect, test } from "@playwright/test";

test.describe("AnnaSetu End-to-End Frontend Flows (Desktop & 360px Mobile)", () => {
  test("executes 500-portion split, WhatsApp Hinglish prompt, and zero mobile overflow", async ({
    page,
  }) => {
    await page.goto("/matching");
    await page.getByRole("button", { name: /Run Smart Match/i }).click();
    await expect(page.getByText(/Allocated 500 portions across 3 verified receivers/i)).toBeVisible();
    await expect(page.getByText(/UNSUITABLE_STORAGE/i)).toBeVisible();

    const overflowMatch = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflowMatch).toBe(false);

    await page.goto("/whatsapp");
    await page
      .getByRole("button", {
        name: /We have 80 vegetarian meals available\. Pickup within 45 minutes\./i,
      })
      .click();
    await expect(page.getByText(/what exact time was it cooked/i)).toBeVisible();
  });
});
