import { expect, test, type Page } from "@playwright/test";
import { E2E_PASSWORD, E2E_USERS } from "./users";

async function fill(page: Page, role: keyof typeof E2E_USERS) {
  await page.getByLabel("Email", { exact: true }).fill(E2E_USERS[role].email);
  await page.locator("#password").fill(E2E_PASSWORD);
}

test("reveal, retry and submit once with a local deep link", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/login?next=%2Fbookings");
  await fill(page, "owner");
  await expect(page.locator(".login-card")).toHaveCSS("font-family", /dm.?sans/i);
  await expect(page.locator(".login-card h1")).toHaveCSS("font-family", /dm.?sans/i);
  await expect(page.locator(".login-card")).toHaveCSS("animation-name", "none");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(page.locator("#password")).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  const submit = page.locator("button[type=submit]");
  const size = await submit.boundingBox();
  let calls = 0;
  await page.route("**/api/auth/login", async route => {
    calls++;
    if (calls === 1) return route.abort();
    if (calls === 2) return route.fulfill({ status: 500 });
    if (calls === 3) return route.fulfill({ status: 401 });
    await expect(submit).toBeDisabled();
    await expect(submit).toContainText("Signing in");
    expect(await submit.boundingBox()).toMatchObject({ width: size?.width, height: size?.height });
    await page.locator("form").evaluate(form => (form as HTMLFormElement).requestSubmit());
    await route.continue();
  });
  for (const message of ["connection", "Please try again", "Invalid email"]) {
    await submit.click();
    await expect(page.locator("form").getByRole("alert")).toContainText(message);
    await expect(submit).toBeEnabled();
  }
  await page.locator("#password").press("Enter");
  await expect(page).toHaveURL(/\/bookings$/);
  expect(calls).toBe(4);
});

for (const role of ["owner", "manager", "admin", "rep"] as const) {
  test(role + " lands on their home for an unsafe next", async ({ page }) => {
    await page.goto("/login?next=%2F%2Fexample.invalid");
    await fill(page, role);
    await page.locator("#password").press("Enter");
    const home = role === "rep" ? "/outreach-desk" : role === "admin" ? "/leads" : "/";
    await expect(page).toHaveURL(url => url.pathname === home && url.hostname !== "example.invalid", { timeout: 30000 });
  });
}
