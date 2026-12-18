import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { signIn, waitForDesk } from "./helpers";

const EVIDENCE = path.join(process.cwd(), "test-results", "desk-screenshots");
class PerformancePage {
  constructor(readonly page: Page) {}
  get card() { return this.page.getByTestId("rep-performance"); }
  async open() {
    await signIn(this.page, "manager");
    await this.page.goto("/outreach-desk?view=team");
    await waitForDesk(this.page);
    await this.page.getByRole("button", { name: "Performance", exact: true }).click();
    await expect(this.card).toContainText("486");
    await this.card.scrollIntoViewIfNeeded();
  }
  async capture(file: string) {
    const viewport = this.page.viewportSize()!;
    const height = Math.ceil((await this.card.boundingBox())!.height) + 260;
    await this.page.setViewportSize({ width: viewport.width, height: Math.max(viewport.height, height) });
    await this.card.scrollIntoViewIfNeeded();
    await this.card.screenshot({ path: path.join(EVIDENCE, file) });
    await this.page.setViewportSize(viewport);
  }
}
test.beforeAll(() => mkdirSync(EVIDENCE, { recursive: true }));
test("Manager performance preserves daily expansion across channels, ranks independently and browses history", async ({ page }) => {
  const view = new PerformancePage(page); await view.open();
  await expect(view.card.getByRole("columnheader", { name: "Today", exact: true })).toBeVisible();
  await expect(view.card.getByRole("button", { name: "Next", exact: true })).toBeDisabled();
  await view.card.getByRole("button", { name: "Show daily performance for Alex Morgan" }).click();
  await expect(view.card.getByRole("table", { name: "Alex Morgan daily calls" })).toBeVisible();
  await view.capture("performance-desktop-calls.png");
  await view.card.getByRole("tab", { name: "Texts", exact: true }).click();
  await expect(view.card.getByRole("table", { name: "Alex Morgan daily texts" })).toBeVisible();
  await expect(view.card).toContainText("18/20 required");
  await view.capture("performance-desktop-texts.png");
  await view.card.getByRole("tab", { name: "Texts", exact: true }).press("ArrowLeft");
  await expect(view.card.getByRole("tab", { name: "Calls", exact: true })).toBeFocused();
  await view.card.getByRole("button", { name: "Previous", exact: true }).click();
  await expect(view.card.getByRole("columnheader", { name: "Today", exact: true })).toHaveCount(0);
  await expect(view.card).toContainText("Sep 21");
  await view.capture("performance-desktop-history.png");
  await view.card.getByRole("button", { name: "This week", exact: true }).click();
  await expect(view.card.getByRole("columnheader", { name: "Today", exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await view.card.scrollIntoViewIfNeeded();
  await view.capture("performance-narrow-calls.png");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await view.card.getByRole("tab", { name: "Texts", exact: true }).click();
  await view.capture("performance-narrow-texts.png");
  const tableScroll = view.card.locator(".od-table-wrap");
  expect(await tableScroll.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  await expect(view.card.getByRole("button", { name: /daily performance for Alex Morgan/ })).toBeInViewport();
});
