import { test, expect } from "@playwright/test";
// The UI suite must never reach Cashfree or another external service.
// The hosted SDK and API are separate deterministic boundaries in this harness.
test.beforeEach(async ({ page }) => {
  const externalRequests: string[] = [];
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "127.0.0.1") return route.continue();
    externalRequests.push(url.origin);
    await route.abort("blockedbyclient");
  });
  Object.assign(page, { externalPaymentRequests: externalRequests });
});
test.afterEach(async ({ page }) => {
  expect(
    (page as unknown as { externalPaymentRequests: string[] })
      .externalPaymentRequests,
  ).toEqual([]);
});
test("sandbox checkout phone validation, duplicate clicks and hosted SDK options", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.assign(window, {
      checkoutCalls: [],
      Cashfree: (options: unknown) => ({
        checkout: async (session: unknown) => {
          (
            window as unknown as { checkoutCalls: unknown[] }
          ).checkoutCalls.push({ options, session });
          return {};
        },
      }),
    });
  });
  let requests = 0;
  await page.route("**/api/payments/cashfree/create-order", async (route) => {
    requests++;
    expect(route.request().postDataJSON()).toEqual({
      note_slug: "preview-test",
      phone: "9876543210",
    });
    await new Promise((resolve) => setTimeout(resolve, 150));
    await route.fulfill({
      json: {
        order_id: "cp_s_" + "a".repeat(32),
        payment_session_id: "session-browser-test",
        mode: "sandbox",
      },
    });
  });
  await page.goto("/?checkout=signed-in");
  await page.getByRole("button", { name: "Buy Now · TEST PAYMENT" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByText("TEST PAYMENT — no real money.", { exact: false }),
  ).toBeVisible();
  await page.getByLabel("Mobile number").fill("123");
  await page.getByRole("button", { name: "Continue to Cashfree" }).click();
  expect(requests).toBe(0);
  await page.getByLabel("Mobile number").fill("9876543210");
  await page.getByRole("button", { name: "Continue to Cashfree" }).click();
  await expect(
    page.getByRole("button", { name: "Preparing secure checkout…" }),
  ).toBeDisabled();
  await expect.poll(() => requests).toBe(1);
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { checkoutCalls: unknown[] }).checkoutCalls,
      ),
    )
    .toEqual([
      {
        options: { mode: "sandbox" },
        session: {
          paymentSessionId: "session-browser-test",
          redirectTarget: "_self",
        },
      },
    ]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("checkout shows the trusted discounted price breakdown", async ({
  page,
}) => {
  await page.goto("/?checkout=resume");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByText("Preview test notes")).toBeVisible();
  await expect(page.getByText("Original Price")).toBeVisible();
  await expect(page.getByText("₹39.00")).toBeVisible();
  await expect(page.getByText("-₹10.01")).toBeVisible();
  await expect(page.getByText("Total Payable")).toBeVisible();
  await expect(page.getByText("₹28.99")).toBeVisible();
});
test("same-price checkout omits the discount row", async ({ page }) => {
  await page.goto("/?checkout=equal");
  await page.getByRole("button", { name: /Buy Now/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByText("Total Payable")).toBeVisible();
  await expect(page.getByText("₹28.99")).toBeVisible();
  await expect(page.getByText("Original Price")).toHaveCount(0);
  await expect(page.getByText("Discount", { exact: true })).toHaveCount(0);
});
test("checkout resumes after login and purchased note offers library", async ({
  page,
}) => {
  await page.goto("/?checkout=logged-out");
  await expect(
    page.getByRole("link", { name: "Buy Now · TEST PAYMENT" }),
  ).toHaveAttribute(
    "href",
    "/login?next=%2Fnotes%2Fpreview-test%3Fcheckout%3D1",
  );
  await page.goto("/?checkout=resume");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goto("/?checkout=purchased");
  await expect(
    page.getByRole("link", { name: "Purchased · Open in My Library" }),
  ).toHaveAttribute("href", "/library");
  await expect(page.getByRole("button", { name: /Buy Now/ })).toHaveCount(0);
});
test("safe checkout failure is visible and permits retry", async ({ page }) => {
  await page.route("**/api/payments/cashfree/create-order", (route) =>
    route.fulfill({
      status: 503,
      json: { error: "Payments are temporarily unavailable." },
    }),
  );
  await page.goto("/?checkout=resume");
  await page.getByLabel("Mobile number").fill("9876543210");
  await page.getByRole("button", { name: "Continue to Cashfree" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Payments are temporarily unavailable.",
  );
  await expect(
    page.getByRole("button", { name: "Continue to Cashfree" }),
  ).toBeEnabled();
});
