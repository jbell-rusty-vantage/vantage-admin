import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test.beforeEach(async ({ page }) => signIn(page, "owner"));

for (const [path, label, param] of [
  ["/leads", "Move size (form leads)", "move_size"],
  ["/bookings", "Booking type", "type"],
]) {
  test(path + " filters are keyboard operable across both densities", async ({ page }) => {
    await page.goto(path);
    await page.getByText("Cards", { exact: true }).click();
    await expect(page.locator(".crm-record").first()).toBeVisible();
    await page.getByText("Rows", { exact: true }).click();
    await expect(page.locator(".crm-rowlist")).toBeVisible();
    await page.getByRole("button", { name: "More filters" }).click();
    const menu = page.getByRole("combobox", { name: label });
    await menu.focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(url => !!url.searchParams.get(param));
    await page.setViewportSize({ width: 320, height: 580 });
    await expect(page.locator(".record-filters--more")).toBeVisible();
    expect(await page.locator("#dashboard-main").evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  });
}

test("collapsed and mobile navigation retain the mark and bookings count", async ({ page }) => {
  await page.goto("/leads");
  await page.getByLabel("Collapse sidebar").click();
  await expect(page.locator(".crm-sidebar .crm-brand__mark")).toBeVisible();
  await expect(page.locator(".crm-sidebar [data-nav=bookings] .crm-nav__badge")).toHaveText("3");
  await page.setViewportSize({ width: 390, height: 780 });
  await expect(page.locator(".crm-mobilebar .crm-nav__badge")).toHaveCount(1);
  await page.getByLabel("Open navigation").click();
  await expect(page.locator(".crm-brand__mark:visible")).toHaveCount(1);
});

test("research keeps competitor names, pins and fallback initials", async ({ page }) => {
  const entries = ["Safe Ship", "Allied", "Mayflower", "North Star", "keyword"].map((topic, id) => ({
    id: String(id), topic, kind: id === 4 ? "Keyword" : "Competitor",
    source: "", notes: "", url: "", market: "", wording: "", date: "2026-12-18", volume: null, rank: null,
  }));
  await page.route("**/api/studio/research", route => route.fulfill({ json: { data: { entries, revision: 1 } } }));
  await page.route("**/vantage/allied.webp", route => route.abort());
  await page.goto("/studio");
  const notes = page.locator(".ws-note");
  await expect(notes).toHaveCount(5);
  await expect(notes.locator(".ws-competitor")).toHaveCount(4);
  await expect(notes.locator(".ws-competitor img")).toHaveCount(2);
  await expect(notes.locator(".ws-competitor")).toHaveText(["", "A", "", "NS"]);
  await page.getByRole("button", { name: "Competitor", exact: true }).click();
  await expect(notes).toHaveCount(4);
  await notes.filter({ hasText: "Mayflower" }).getByText("Pin").click();
  await page.getByLabel("Search research").fill("North");
  await expect(notes).toHaveCount(2);
  await expect(notes.first().locator("h3")).toHaveText("Mayflower");
  await expect(notes.first().locator("img")).toBeVisible();
  await notes.first().getByText("Edit note").click();
  await expect(page.getByLabel("Competitor or domain")).toHaveValue("Mayflower");
});

for (const path of ["/leads/form/mock-form-1", "/bookings/mock-booking-1"]) {
  test(path + " keeps record tabs and previous/next navigation", async ({ page }) => {
    await page.goto(path);
    await page.getByTestId("record-tab-source").click();
    await expect(page.getByTestId("record-tab-source")).toHaveAttribute("aria-selected", "true");
    await page.getByTestId("record-tab-overview").click();
    await page.getByRole("button", { name: "Next record" }).click();
    await expect(page).toHaveURL(url => url.pathname !== path);
    await page.getByRole("button", { name: "Previous record" }).click();
    await expect(page).toHaveURL(url => url.pathname === path);
  });
}
