import { expect, test, type Page, type Locator } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { signIn, DESK_API } from "./helpers";
import { SYNTHETIC_AGENTS, syntheticDetail, syntheticSubjectId } from "../outreach-desk/fixtures/synthetic";

const evidence = process.env.E2E_DESK_PROOF ?? "test-results/desk-v2";
const rows = "tr[data-subject]";
const panel = ".od-panel-scroll";
const top = (node: Locator) => node.evaluate((el) => el.scrollTop);
const remaining = (node: Locator) => node.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop);

async function measure(page: Page, name: string) {
  const metrics = await page.evaluate(() => {
    const result: Record<string, { top: number; bottom: number; left: number; right: number; y: number; max: number; xOverflow: number }> = {};
    for (const selector of ["html","body",".od-viewport",".od-root",".od-sidebar",".od-mobilebar",".od-main",".od-scroll",".od-page",".od-workspace__intro",".od-workspace__main",".od-panel-scroll","dialog","footer.od-panel-tools"]) {
      const el = document.querySelector(selector);
      if (!el) continue;
      const { top, bottom, left, right } = el.getBoundingClientRect();
      result[selector] = { top, bottom, left, right, y: el.scrollTop, max: el.scrollHeight - el.clientHeight, xOverflow: el.scrollWidth - el.clientWidth };
    }
    return { height: window.visualViewport!.height, width: window.visualViewport!.width, result };
  });
  mkdirSync(evidence, { recursive: true });
  writeFileSync(path.join(evidence, name + ".json"), JSON.stringify(metrics, null, 2));
  await page.screenshot({ path: path.join(evidence, name + ".png") });
  const r = metrics.result;
  for (const key of ["html","body",".od-viewport",".od-root",".od-main",".od-scroll"]) {
    expect(Math.abs(r[key]!.bottom - metrics.height), key).toBeLessThanOrEqual(1);
    expect(r[key]!.y, key).toBe(0);
    expect(r[key]!.xOverflow, key).toBeLessThanOrEqual(1);
  }
  expect(r.html!.max).toBe(0);
  if (r.dialog) {
    expect(r.dialog.bottom).toBeLessThanOrEqual(metrics.height + 1);
    expect(r["footer.od-panel-tools"]!.bottom).toBeLessThanOrEqual(metrics.height + 1);
    expect(r[panel]!.xOverflow).toBeLessThanOrEqual(1);
  }
}

async function longData(page: Page) {
  await page.route(DESK_API + "/queue**", async route => {
    const response = await route.fetch();
    const body = await response.json();
    const cursor = new URL(route.request().url()).searchParams.has("cursor");
    const template = body.data.rows[0];
    body.data.rows = Array.from({ length: cursor ? 2 : 24 }, (_, i) =>
      ({ ...template, subject_id: syntheticSubjectId(i + (cursor ? 25 : 1)), name: "Sample lead " + (i + (cursor ? 25 : 1)) }));
    body.data.next_cursor = cursor ? null : "mock:1";
    body.data.has_more = !cursor;
    await route.fulfill({ json: body });
  });
  await page.route(DESK_API + "/outreach/*", async route => {
    const id = new URL(route.request().url()).pathname.split("/").at(-1)!;
    const detail = syntheticDetail({ subjectId: syntheticSubjectId(1), role: "rep" })!;
    detail.subject.subject_id = id;
    detail.history.contact_events = Array.from({ length: id === syntheticSubjectId(2) ? 0 : 72 }, (_, i) =>
      ({ ...detail.history.contact_events[0]!, event_id: syntheticSubjectId(500 + i) }));
    detail.restrictions = [{ reason: "Synthetic restriction", origin: "owner", channels: ["sms"], confirmed: true, until: null }];
    await route.fulfill({ json: { ok: true, data: detail } });
  });
}

async function exercise(page: Page, node: Locator) {
  await node.focus();
  await page.keyboard.press("End");
  await expect.poll(() => remaining(node)).toBeLessThanOrEqual(1);
  await page.keyboard.press("End");
  await node.evaluate(el => { el.scrollTop = 0; });
  const box = (await node.boundingBox())!;
  const x = Math.round(box.x + box.width * .45);
  const y = Math.round(box.y + box.height * .75);
  const session = await page.context().newCDPSession(page);
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let i = 1; i <= 6; i++) await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - Math.round(box.height * i / 12) }] });
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(() => top(node)).toBeGreaterThan(0);
  await page.mouse.move(x, y);
  // Chrome may discard the first wheel event as it stops touch momentum.
  await expect.poll(async () => {
    await page.mouse.wheel(0, 2000);
    return remaining(node);
  }, { timeout: 5000 }).toBeLessThanOrEqual(1);
  await page.mouse.wheel(0, 1000);
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - 50 }] });
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await session.detach();
  await expect.poll(() => remaining(node)).toBeLessThanOrEqual(1);
}

for (const [role, view, width, height, scale] of [
  ["rep","my",1440,960,1], ["owner","my",1024,560,1], ["manager","my",1440,640,1],
  ["rep","activity",1024,640,1], ["rep","my",320,590,1], ["manager","my",390,844,1],
  ["owner","activity",736,360,1], ["rep","my",1152,640,1.25], ["rep","activity",960,533,1.5],
] as const) {
  test.describe(role + view + width, () => {
    test.use({ viewport: { width, height }, deviceScaleFactor: scale, hasTouch: true });
    test("list, detail and navigation have isolated scroll ranges", async ({ page }) => {
      await signIn(page, role);
      await longData(page);
      const prefix = "after-" + role + "-" + view + "-" + width;
      const narrow = width <= 920;
      const list = page.locator(narrow ? ".od-workspace" : ".od-workspace__main");
      const body = page.locator(panel);
      await page.goto("/outreach-desk?view=" + view + (role !== "rep" && view === "my" ? "&agent=" + SYNTHETIC_AGENTS.alex.id : ""));
      await page.addStyleTag({ content: "nextjs-portal { display:none!important }" });
      await expect(page.locator(rows)).toHaveCount(24);
      if (!narrow && view === "my") await expect(page.locator(".od-lead__job")).toBeVisible();
      await measure(page, prefix + "-top");
      await exercise(page, list);
      await expect(page.getByRole("button", { name: "Load more" })).toBeInViewport();
      await measure(page, prefix + "-list-end");
      const original = await top(list);
      await page.locator(rows).last().click();
      if (view === "my") {
        await expect(body.getByText(/Synthetic restriction/)).toBeVisible();
        await body.getByRole("button", { name: "Activity" }).click();
      }
      await expect(body.locator(".od-timeline__item")).toHaveCount(72);
      const position = await top(list);
      if (view === "my" || narrow) expect(Math.abs(position - original)).toBeLessThanOrEqual(2);
      await expect(page.locator(rows).last()).toBeInViewport();
      await exercise(page, body);
      expect(Math.abs(await top(list) - position)).toBeLessThanOrEqual(2);
      await measure(page, prefix + "-end");
      if (!narrow) {
        await body.evaluate(el => { el.scrollTop = 130; });
        await page.getByRole("button", { name: "Expand panel" }).click();
        await page.getByRole("button", { name: "Full screen" }).click();
        await expect(page.locator("dialog:modal")).toBeVisible();
        await page.getByRole("button", { name: "Restore panel" }).click();
        await page.getByRole("button", { name: "Restore panel" }).click();
        await expect.poll(() => top(body)).toBe(130);
        await expect.poll(() => top(list)).toBeCloseTo(position, -1);
      }
      const refresh = page.waitForResponse((response) => response.url().includes("/sales-outreach/queue?"));
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await refresh;
      await expect(page.locator(rows).last()).toHaveAttribute("aria-selected", "true");
      await expect.poll(() => top(list)).toBeCloseTo(position, -1);
      await page.getByRole("button", { name: "Next lead" }).click();
      await expect(page.locator(rows)).toHaveCount(26);
      await expect(page.locator("footer.od-panel-tools")).toContainText("25 of 26");
      await expect.poll(() => top(body)).toBe(0);
      await page.getByRole("button", { name: "Previous lead" }).click();
      await expect(page.locator("footer.od-panel-tools")).toContainText("24 of 26");
      const beforeClose = await top(list);
      if (narrow) await page.locator(".od-return").click();
      else await page.keyboard.press("Escape");
      await expect(body).toHaveCount(0);
      await page.goBack();
      await expect(body).toBeVisible();
      await expect.poll(() => top(list)).toBeCloseTo(beforeClose, -1);
      await page.goForward();
      await expect(body).toHaveCount(0);
      await measure(page, prefix + "-return");
    });
  });
}

test("team date, independent attention filters, live rules and Owner-only costs", async ({ page }) => {
  for (const user of ["manager", "owner"] as const) {
    const privateReads: string[] = [];
    page.on("request", req => { if (/allocation-cost|sales-outreach\/configuration/.test(req.url())) privateReads.push(req.url()); });
    await signIn(page, user);
    await page.goto("/outreach-desk?view=team");
    const goals = page.getByTestId("daily-call-goals");
    await expect(goals).toContainText("Alex Morgan");
    await page.getByLabel("Business day").selectOption({ label: "Yesterday" });
    await expect(page.getByText(/Goals for .*are live/)).toBeVisible();
    await page.getByLabel("Assignment", { exact: true }).selectOption("unassigned");
    await expect(goals).toContainText("Jamie Park");
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    await page.getByLabel("Priority", { exact: true }).fill("3");
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(page).toHaveURL(/priority=3/);
    await page.getByRole("button", { name: "Performance", exact: true }).click();
    await expect(page.getByTestId("rep-performance")).toContainText("486");
    if (user === "owner") {
      await expect(page.getByTestId("lead-cost-total")).toBeVisible();
      await page.locator(".od-lc-toggle").first().click();
      await expect(page.locator(".od-lc-detail").first()).toBeVisible();
    }
    await page.goto("/outreach-desk?view=settings");
    await expect(page.getByTestId("settings-attendance")).toBeVisible();
    await expect(page.getByText("How the Desk decides")).toBeVisible();
    if (user === "manager") expect(privateReads).toEqual([]);
    else {
      await expect(page.getByTestId("settings-controls")).toBeVisible();
      await page.getByText("What happens during a callback?").click();
      await expect(page.getByText(/lasts 15 minutes/)).toBeVisible();
    }
    await page.context().clearCookies();
  }
});

test("team drawer returns to the row after assignment and follow-up receipts", async ({ page }) => {
  await signIn(page, "owner");
  await page.goto("/outreach-desk?view=team&workflow=quoted&state=all_active");
  const row = page.locator(rows).first();
  await row.focus();
  await page.keyboard.press("Enter");
  const drawer = page.locator("dialog:modal");
  await expect(drawer.getByText(/Open in Granot/)).toHaveCount(0);
  const rep = drawer.getByLabel("Assigned rep");
  await rep.selectOption(await rep.inputValue() === SYNTHETIC_AGENTS.alex.id ? SYNTHETIC_AGENTS.jamie.id : SYNTHETIC_AGENTS.alex.id);
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer.getByText(/Assignment saved/)).toBeVisible();
  await drawer.locator('[type=date]').fill("2026-10-08");
  await drawer.getByRole("button", { name: "Set date" }).click();
  await expect(drawer.getByText(/Follow-up saved/)).toBeVisible();
  await drawer.getByRole("button", { name: "Schedule a callback" }).click();
  await drawer.locator('[type=datetime-local]').fill("2026-10-07T12:30");
  await drawer.getByRole("button", { name: "Set callback" }).click();
  await expect(drawer.getByText(/Callback saved/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(row).toBeFocused();
});

test("short rail, rotating an expanded panel, callback keyboard and short–long–short history", async ({ page }) => {
  await signIn(page, "owner");
  await longData(page);
  await page.setViewportSize({ width: 1024, height: 420 });
  await page.goto("/outreach-desk?view=my");
  await page.addStyleTag({ content: "nextjs-portal { display:none!important }" });
  await expect(page.locator(rows)).toHaveCount(24);
  await page.locator(".od-sidebar").evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect(page.locator(".od-identity__button")).toBeInViewport();
  await page.locator(".od-identity__button").click();
  await expect(page.getByRole("menuitem")).toBeInViewport();
  await page.keyboard.press("Escape");
  await page.locator(rows).nth(1).click();
  const body = page.locator(panel);
  await body.getByRole("button", { name: "Activity" }).click();
  await expect(body.locator(".od-timeline__item")).toHaveCount(0);
  await page.getByRole("button", { name: "Next lead" }).click();
  await body.getByRole("button", { name: "Activity" }).click();
  await expect(body.locator(".od-timeline__item")).toHaveCount(72);
  await page.getByRole("button", { name: "Expand panel" }).click();
  await page.setViewportSize({ width: 736, height: 360 });
  await expect(page.locator("dialog:modal")).toBeVisible();
  await body.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await page.getByRole("button", { name: "Previous lead" }).click();
  await expect.poll(() => top(body)).toBe(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await body.getByRole("button", { name: "Schedule a callback" }).click();
  const input = body.locator("input[type=datetime-local]");
  await input.focus();
  await page.setViewportSize({ width: 390, height: 374 });
  await input.fill("2026-10-08T15:30");
  const submit = body.getByRole("button", { name: "Set callback" });
  await submit.scrollIntoViewIfNeeded();
  await expect(submit).toBeInViewport();
  await measure(page, "after-callback-compact");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(input).toHaveValue("2026-10-08T15:30");
  await page.locator(".od-return").click();
  await expect(page.locator("dialog")).toHaveCount(0);
});

test("ordinary pages have one vertical scroller and no trailing range", async ({ page }) => {
  await signIn(page, "owner");
  for (const [view, ready] of [["team", "daily-call-goals"],["team&section=performance", "lead-cost-total"],["settings", "settings-admissions"],["numbers", "numbers-list"],["accounts", "accounts-list"]] as const) {
    await page.goto("/outreach-desk?view=" + view);
    await page.addStyleTag({ content: "nextjs-portal { display:none!important }" });
    await expect(page.getByTestId(ready)).toBeVisible();
    await expect(page.locator(".od-main .od-skeleton")).toHaveCount(0);
    for (const [width, height] of [[320,580],[390,844],[736,360],[1024,540],[1440,900]] as const) {
      await page.setViewportSize({ width, height });
      const list = page.locator(".od-scroll");
      for (const end of [false,true]) {
        const dimensions = await list.evaluate((el, bottom) => {
          el.scrollTop = bottom ? el.scrollHeight : 0;
          const page = el.querySelector(".od-page")!;
          const rect = el.getBoundingClientRect();
          return { documentScroll: window.scrollY, bottom: rect.bottom, height: innerHeight,
            excess: el.scrollWidth - el.clientWidth, y: el.scrollTop, max: el.scrollHeight - el.clientHeight,
            end: page.getBoundingClientRect().bottom - rect.bottom, top: rect.top };
        }, end);
        expect(dimensions.documentScroll).toBe(0);
        expect(dimensions.excess).toBeLessThanOrEqual(1);
        expect(dimensions.bottom).toBeCloseTo(dimensions.height, 0);
        if (end && dimensions.max) expect(Math.abs(dimensions.end)).toBeLessThanOrEqual(1);
        const file = path.join(evidence, "after-owner-" + view.replace("&section=", "-") + width + (end ? "-end" : "-top"));
        mkdirSync(evidence, { recursive: true });
        writeFileSync(file + ".json", JSON.stringify(dimensions));
        await page.screenshot({ path: file + ".png" });
      }
    }
  }
});

test("Rep reschedules and cancels the current callback with separate intent keys", async ({ page }) => {
  const id = syntheticSubjectId(1);
  const operations: string[] = [];
  const keys = new Set<string>();
  const detail = syntheticDetail({ subjectId: id, role: "rep" })!;
  detail.plan.active = {
    plan_id: syntheticSubjectId(800), kind: "callback", status: "active", revision: 0,
    selected_date: null, appointment_at: "2026-10-05T18:00:00.000Z", due_at: "2026-10-05T18:15:00.000Z",
    effective_at: detail.as_of, window_minutes: 15, ended_at: null, end_reason: null,
  };
  await page.route(DESK_API + "/outreach/" + id, route => route.fulfill({ json: { ok: true, data: detail } }));
  page.on("request", request => {
    if (request.method() === "PATCH" && request.url().endsWith("/callback")) {
      operations.push(request.postDataJSON().operation);
      keys.add(request.headers()["idempotency-key"] ?? "");
    }
  });
  await signIn(page, "rep");
  await page.goto("/outreach-desk?view=my&lead=" + id);
  const body = page.locator(panel);
  const input = body.locator('[type="datetime-local"]');
  await expect(input).toHaveValue("2026-10-05T14:00");
  await input.fill("2026-10-06T13:25");
  await body.getByRole("button", { name: "Set callback" }).click();
  await expect(body.getByText(/Callback saved/)).toBeVisible();
  await body.getByRole("button", { name: "Cancel callback" }).click();
  await expect(body.getByText("Callback cancelled")).toBeVisible();
  expect(operations).toEqual(["reschedule", "cancel"]);
  expect(keys.has("")).toBe(false);
  expect(keys.size).toBe(2);
});

test("Copy job # stays readable and copies the exact row or card without changing selection", async ({ page }) => {
  // Capture writes in memory so the test never replaces the operator's clipboard.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text: string) => { document.documentElement.dataset.copied = text; } },
    });
  });
  for (const [role, view, width] of [
    ["owner", "team", 320], ["manager", "my", 1024], ["rep", "my", 390], ["rep", "activity", 320],
  ] as const) {
    await signIn(page, role);
    await page.setViewportSize({ width, height: 760 });
    await page.goto("/outreach-desk?view=" + view);
    await page.addStyleTag({ content: "nextjs-portal { display:none!important }" });
    if (width > 920) await expect(page.locator(".od-panel-scroll .od-lead__job")).toBeVisible();
    const row = page.locator(rows).filter({ has: page.locator('[data-copy="job"]:enabled') }).nth(1);
    await expect(row).toBeVisible();
    const number = (await row.locator(".od-job").innerText()).split(" · ")[0]!;
    const check = async (scope: Locator) => {
      const button = scope.getByRole("button", { name: "Copy job # " + number, exact: true });
      await expect(button).toBeEnabled();
      await expect(button.locator("span")).toHaveText("Copy job #");
      expect(await button.locator("span").evaluate(el => el.clientWidth > 35 && getComputedStyle(el).clipPath === "none")).toBe(true);
      await button.scrollIntoViewIfNeeded();
      await expect(button).toBeInViewport();
      const url = page.url();
      await page.evaluate(() => { delete document.documentElement.dataset.copied; });
      await button.click();
      await expect(button).toHaveText("Copied");
      await expect(page.locator("html")).toHaveAttribute("data-copied", number);
      expect(page.url()).toBe(url);
    };
    await check(row);
    await row.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(panel + " .od-lead__job")).toHaveText(number);
    await check(page.locator(panel));
    await expect(page.getByText(/Open in Granot/)).toHaveCount(0);
    await page.context().clearCookies();
  }
});
