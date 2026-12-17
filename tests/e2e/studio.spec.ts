import { test, expect } from "@playwright/test";
import sharp from "sharp";
import { signIn } from "./helpers";

test.use({ channel: process.env.STUDIO_BROWSER || undefined });

test("Owner edits a local replica with research, saves a scoped revision and restores it", async ({
  page,
  baseURL,
}) => {
  test.skip(
    !baseURL || !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(baseURL),
    "Local Studio test database only",
  );
  await signIn(page, "owner");
  await page.goto("/studio");
  const frame = page.frameLocator("iframe");
  const copy = page.getByLabel("Selected copy");
  const pick = page.getByLabel("Website and page");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await expect(copy).toBeVisible({ timeout: 60000 });
  if (process.env.STUDIO_SCREENSHOT) await page.screenshot({ path: "test-results/studio.png" });
  await expect(frame.locator("h1 [data-field]").first()).toBeVisible();
  await expect(frame.locator("script,a[href],form[action],input:enabled")).toHaveCount(0);
  await frame.locator("h1 [data-field]").first().click();
  const original = await copy.inputValue();
  await copy.fill("A test for the English homepage");
  await expect(frame.locator("h1")).toContainText("A test for the English homepage");
  await button("Phone").click();
  await button("Undo").click();
  await expect(copy).toHaveValue(original);
  await button("Desktop").click();
  await page.getByLabel("Language").selectOption("main-es");
  await expect(copy).toHaveValue(/Prepare su mudanza/);
  await pick.selectOption("landing-top10");
  const first = await copy.inputValue();
  const unique = "Sample query " + Date.now();
  await button("Add note").click();
  await page.getByLabel("Search query").fill(unique);
  await page.getByLabel("Wording to try").fill(unique);
  await button("Save note").click();
  const note = page.locator(".ws-note").filter({ hasText: unique });
  await note.getByText("Pin", { exact: true }).click();
  await note.getByText("Try wording").click();
  await expect(copy).toHaveValue(unique);
  await pick.selectOption("landing-tbm");
  await expect(copy).toHaveValue("Quality Moving.");
  await expect(note).toBeVisible();
  await pick.selectOption("landing-top10");
  await expect(copy).toHaveValue(unique);
  await button("Media").click();
  await page.getByLabel("Photo placement").selectOption({ index: 1 });
  const buffer = await sharp({
    create: { width: 100, height: 100, channels: 3, background: "#" + Date.now().toString(16).slice(-6) },
  })
    .png()
    .toBuffer();
  await page.locator("input[type=file]").setInputFiles({ buffer, name: "test.png", mimeType: "image/png" });
  await expect(page.locator(".ws-current")).toHaveAttribute("src", /api\/studio\/media/);
  await page.getByText(/Review changes · 2/).click();
  await button("Save preview").click();
  await expect(page.getByText(/Verified revision/)).toBeVisible();
  const savedPage = await page.context().newPage();
  await savedPage.goto((await page.getByText("Open saved ↗").getAttribute("href"))!);
  await expect(savedPage.frameLocator("iframe").locator("h1")).toContainText(unique);
  await savedPage.close();
  await page.reload();
  await expect(copy).toBeVisible();
  await pick.selectOption("landing-top10");
  await expect(copy).toHaveValue(unique);
  await button("History").click();
  await button("Restore as draft").first().click();
  await button("Save preview").click();
  await expect(copy).toHaveValue(first);
  await button("Research").click();
  await note.getByText("Edit note").click();
  page.once("dialog", (d) => d.accept());
  await button("Remove").click();
  await expect(note).toHaveCount(0);
});

test("Concurrent saves produce one winner and one conflict without changing a sibling", async ({
  page,
  baseURL,
}) => {
  test.skip(!baseURL || !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(baseURL), "Local database only");
  await signIn(page, "owner");
  const path = "/api/studio/page/landing-getmovers";
  const { page: info, current } = (await (await page.request.get(path)).json()).data;
  const submit = (values: Record<string, string>, expected: number) =>
    page.request.put(path, { headers: { origin: baseURL! }, data: { version: info.version, expected, values } });
  const results = await Promise.all(
    ["First", "Second"].map((title) => submit({ ...current.values, title }, current.revision)),
  );
  expect(results.map((r) => r.status()).sort()).toEqual([200, 409]);
  expect((await submit(current.values, current.revision + 1)).status()).toEqual(200);
  await signIn(page, "admin");
  expect((await page.request.get(path)).status()).toBe(403);
});
