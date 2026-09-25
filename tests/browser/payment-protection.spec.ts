import { test, expect } from "@playwright/test";
test("payment admin routes, library and PDF require authentication", async ({
  page,
  request,
}) => {
  for (const path of [
    "/admin/orders",
    "/admin/customers",
    "/admin/analytics",
    "/library",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  }
  const create = await request.post("/api/payments/cashfree/create-order", {
    data: { note_slug: "spring-boot-intermediate", phone: "9876543210" },
  });
  expect(create.status()).toBe(401);
  const download = await request.get(
    "/api/library/spring-boot-intermediate/download",
  );
  expect(download.status()).toBe(401);
  expect(download.headers()["location"]).toBeUndefined();
});
