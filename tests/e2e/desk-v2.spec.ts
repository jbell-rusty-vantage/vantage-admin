import { expect, test, type Page, type Locator } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { signIn, DESK_API } from "./helpers";
import { reportedGoalDay, SYNTHETIC_AGENTS, syntheticDetail, syntheticQueueRows, syntheticSubjectId } from "../outreach-desk/fixtures/synthetic";

const evidence = process.env.E2E_DESK_PROOF ?? "test-results/desk-v2";
const rows = "tr[data-subject]";
const panel = ".od-panel-scroll";
const top = (node: Locator) => node.evaluate((el) => el.scrollTop);
const remaining = (node: Locator) => node.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop);

async function measure(page: Page, name: string) {
  const metrics = await page.evaluate(async () => {
    await document.fonts.ready;
    const result: Record<string, Record<string, number>> = {};
    for (const selector of [
      "html", "body", ".od-viewport", ".od-root", ".od-sidebar", ".od-mobilebar", ".od-main", ".od-scroll", ".od-page",
      ".od-workspace__lane", ".od-workspace__intro", ".od-topbar", ".od-header", ".od-goal", ".od-goal__main",
      ".od-queue-controls", ".od-filterbar", ".od-workspace__main", ".od-queue", ".od-panel-scroll", "dialog", "footer.od-panel-tools",
    ]) {
      const el = document.querySelector(selector);
      if (!el) continue;
      const { top, bottom, left, right } = el.getBoundingClientRect();
      const { clientWidth, clientHeight, scrollWidth, scrollHeight } = el;
      result[selector] = { top, bottom, left, right, clientWidth, clientHeight, scrollWidth, scrollHeight,
        y: el.scrollTop, max: scrollHeight - clientHeight, xOverflow: scrollWidth - clientWidth };
    }
    return { height: window.visualViewport!.height, width: window.visualViewport!.width, dpr: devicePixelRatio, result };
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
  for (const key of [".od-workspace__intro", ".od-topbar", ".od-header", ".od-goal", ".od-goal__main", ".od-queue-controls", ".od-filterbar"]) {
    if (!r[key]) continue;
    expect(r[key].max, key + " inner vertical overflow").toBe(0);
    expect(r[key].xOverflow, key + " inner horizontal overflow").toBe(0);
  }
  if (r.dialog) {
    expect(r.dialog.bottom).toBeLessThanOrEqual(metrics.height + 1);
    expect(r["footer.od-panel-tools"]!.bottom).toBeLessThanOrEqual(metrics.height + 1);
    expect(r[panel]!.xOverflow).toBeLessThanOrEqual(1);
  }
}

async function longData(page: Page, role: "owner" | "manager" | "rep") {
  const template = syntheticQueueRows().find(row => row.subject_id === syntheticSubjectId(1))!;
  const leads = Array.from({ length: 26 }, (_, i) => ({
    ...template, subject_id: syntheticSubjectId(i + 1), name: "Sample lead " + (i + 1),
    job_no: "P" + (5550101 + i), phone: "(201) 555-" + String(101 + i).padStart(4, "0"),
  }));
  await page.route(DESK_API + "/rep-days**", async route => {
    const response = await route.fetch({ maxRetries: 1 });
    const body = await response.json();
    body.data.reps = [reportedGoalDay()];
    await route.fulfill({ json: body });
  });
  await page.route(DESK_API + "/queue**", async route => {
    const response = await route.fetch({ maxRetries: 1 });
    const body = await response.json();
    const cursor = new URL(route.request().url()).searchParams.has("cursor");
    body.data.rows = cursor ? leads.slice(24) : leads.slice(0, 24);
    body.data.next_cursor = cursor ? null : "mock:1";
    body.data.has_more = !cursor;
    await route.fulfill({ json: body });
  });
  await page.route(DESK_API + "/outreach/*", async route => {
    const id = new URL(route.request().url()).pathname.split("/").at(-1)!;
    const detail = syntheticDetail({ subjectId: template.subject_id, role })!;
    const { subject_id, name, job_no, phone } = leads.find(row => row.subject_id === id)!;
    Object.assign(detail.subject, { subject_id, name, job_no, phone });
    detail.history.contact_events = Array.from({ length: id === syntheticSubjectId(2) ? 0 : 72 }, (_, i) =>
      ({ ...detail.history.contact_events[0]!, event_id: syntheticSubjectId(500 + i) }));
    detail.restrictions = [{ reason: "Synthetic restriction", origin: "owner", channels: ["sms"], confirmed: true, until: null }];
    await route.fulfill({ json: { ok: true, data: detail } });
  });
}

async function exercise(page: Page, node: Locator) {
  await node.focus();
  await expect(node).toBeFocused();
  await node.press("End");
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
  ["rep","my",960,533,1.5], ["owner","my",960,360,1], ["rep","my",1024,384,1], ["rep","my",736,360,1],
] as const) {
  test.describe(role + view + width, () => {
    test.use({ viewport: { width, height }, deviceScaleFactor: scale, hasTouch: true });
    test("list, detail and navigation have isolated scroll ranges", async ({ page }) => {
      await signIn(page, role);
      await longData(page, role);
      const prefix = "after-" + role + "-" + view + "-" + width;
      const narrow = width <= 920;
      const list = page.locator(narrow ? ".od-workspace" : ".od-workspace__main");
      const body = page.locator(panel);
      await page.goto("/outreach-desk?view=" + view + (role !== "rep" && view === "my" ? "&agent=" + SYNTHETIC_AGENTS.alex.id : ""));
      await page.addStyleTag({ content: "nextjs-portal { display:none!important }" });
      await expect(page.locator(rows)).toHaveCount(24);
      if (view === "my") {
        const goal = page.getByTestId("goal-card");
        await expect(goal.locator(".od-goal__main strong")).toHaveText("0 / 100");
        await expect(goal.locator(".od-goal__metric strong, .od-goal__metric-value")).toHaveText(["100", "147", "102", "28"]);
        await expect(page.locator(".od-binder-trigger")).toHaveAccessibleName("Booked binder Today · $501.01");
        await expect(page.getByTestId("binder-card")).toBeHidden();
        await expect(page.getByLabel("Work filter")).toBeInViewport();
        if (!narrow) expect(await list.evaluate(el => el.clientHeight)).toBeGreaterThan(height * .4);
      }
      if (!narrow && view === "my") await expect(page.locator(".od-lead__job")).toBeVisible();
      await measure(page, prefix + "-top");
      await exercise(page, list);
      await expect(page.getByRole("button", { name: "Load more" })).toBeInViewport();
      await measure(page, prefix + "-list-end");
      const original = await top(list);
      // locator.click would first scroll the whole cell into view, moving a tall last row
      // by the height of Load more. Click the visible portion of the non-action cell.
      const cell = (await page.locator(rows).last().locator("td").nth(1).boundingBox())!;
      const viewport = (await list.boundingBox())!;
      const start = Math.max(cell.y, viewport.y);
      const end = Math.min(cell.y + cell.height, viewport.y + viewport.height);
      expect(end).toBeGreaterThan(start);
      await page.mouse.click(cell.x + cell.width / 2, (start + end) / 2);
      await expect(page.locator(rows).last()).toHaveAttribute("aria-selected", "true");
      await expect(body.locator(".od-lead__name")).toHaveText("Sample lead 24");
      await expect(body.locator(".od-priority")).toHaveText("Priority 0");
      if (view === "my") {
        await expect(body.getByText(/Synthetic restriction/)).toBeVisible();
        await body.getByRole("button", { name: "Activity" }).click();
      }
      await expect(body.locator(".od-timeline__item")).toHaveCount(72);
      const position = await top(list);
      if (view === "my" || narrow) expect(Math.abs(position - original)).toBeLessThanOrEqual(2);
      await expect(page.locator(rows).last()).toBeInViewport();
      if (view === "activity" && !narrow) {
        // The first docked detail changes the list width. A few pixels of the row are not enough.
        await expect(page.locator(rows).last().locator(".od-lead-identity")).toBeInViewport({ ratio: .95 });
      }
      await exercise(page, body);
      expect(Math.abs(await top(list) - position)).toBeLessThanOrEqual(2);
      await measure(page, prefix + "-end");
      if (!narrow) {
        await body.evaluate(el => { el.scrollTop = 130; });
        await page.getByRole("button", { name: "Expand panel" }).click();
        if (width === 1440 && role === "rep") await measure(page, prefix + "-wide");
        await page.getByRole("button", { name: "Full screen" }).click();
        await expect(page.locator("dialog:modal")).toBeVisible();
        if (width === 1440 && role === "rep") await measure(page, prefix + "-full");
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
  await longData(page, "owner");
  await page.setViewportSize({ width: 1024, height: 420 });
  await page.goto("/outreach-desk?view=my");
  await page.addStyleTag({ content: "nextjs-portal { display:none!important }" });
  await expect(page.locator(rows)).toHaveCount(24);
  await page.locator(".od-sidebar").evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect(page.locator(".od-identity__button")).toBeInViewport();
  await page.locator(".od-identity__button").click();
  await expect(page.getByRole("menuitem")).toBeInViewport();
  await page.keyboard.press("Escape");
  await page.locator(rows).nth(1).locator(".od-lead-identity").click();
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

test("job and phone copy keep independent feedback, payloads, focus, selection and scroll", async ({ page }) => {
  mkdirSync(evidence, { recursive: true });
  // Capture writes in memory so the test never replaces the operator's clipboard.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text: string) => {
        const data = document.documentElement.dataset;
        if (data.denyCopy) throw new Error("Clipboard unavailable");
        data.copied = text;
      } },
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
    const row = page.locator(rows).filter({ has: page.locator('[data-copy="job"]:enabled') })
      .filter({ has: page.locator('[data-copy="phone"]:enabled') }).nth(1);
    await expect(row).toBeVisible();
    const number = await row.locator(".od-job").innerText();
    const phone = await row.locator(".od-row-phone").innerText();
    const position = () => page.evaluate(() => ({
      url: location.href,
      selected: document.querySelector<HTMLElement>('tr[aria-selected="true"]')?.dataset.subject,
      scroll: Array.from(document.querySelectorAll(".od-scroll,.od-workspace,.od-workspace__lane,.od-workspace__main,.od-panel-scroll"), el => el.scrollTop),
    }));
    const check = async (scope: Locator) => {
      const job = scope.getByRole("button", { name: "Copy job # " + number, exact: true });
      const tel = scope.getByRole("button", { name: "Copy phone " + phone, exact: true });
      for (const [button, label] of [[job, "Copy job #"], [tel, "Copy phone"]] as const) {
        await expect(button).toBeEnabled();
        await expect(button.locator("span")).toHaveText(label);
        expect(await button.locator("span").evaluate(el => el.clientWidth > 35 && getComputedStyle(el).clipPath === "none")).toBe(true);
        await button.scrollIntoViewIfNeeded();
        await expect(button).toBeInViewport();
      }
      await page.evaluate(() => { delete document.documentElement.dataset.copied; });
      const before = await position();
      await job.click();
      await expect(job).toHaveText("Copied");
      await expect(page.locator("html")).toHaveAttribute("data-copied", number);
      await expect(tel).toHaveText("Copy phone");
      await page.evaluate(() => { document.documentElement.dataset.denyCopy = "1"; });
      await tel.press("Enter");
      await expect(tel).toBeFocused();
      await expect(tel).toHaveText("Copy failed");
      await expect(job).toHaveText("Copied");
      await expect(page.locator("html")).toHaveAttribute("data-copied", number);
      await page.evaluate(() => { delete document.documentElement.dataset.denyCopy; });
      await tel.press("Space");
      await expect(tel).toHaveText("Copied");
      await expect(page.locator("html")).toHaveAttribute("data-copied", phone);
      expect(await position()).toEqual(before);
      await page.screenshot({ path: path.join(evidence, `copy-${role}-${view}-${scope === row ? "row" : "card"}.png`) });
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

test("no inferred priority or placeholder copies for a pending job, a missing phone or an uncertain code", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text: string) => { document.documentElement.dataset.copied = text; } },
    });
  });
  const cases = [
    { job_no: "P5550100", job_pending: true, phone: "(201) 555-0123", priority_raw: null },
    { job_no: "P5550101", job_pending: false, phone: null, priority_raw: "0" },
    { job_no: null, job_pending: true, phone: null, priority_raw: "3" },
  ];
  await page.route(DESK_API + "/queue**", async route => {
    const body = await (await route.fetch()).json();
    body.data.rows = cases.map((item, i) => ({ ...body.data.rows[0], ...item, subject_id: syntheticSubjectId(i + 1) }));
    await route.fulfill({ json: body });
  });
  await page.route(DESK_API + "/outreach/*", async route => {
    const subjectId = new URL(route.request().url()).pathname.split("/").at(-1)!;
    const detail = syntheticDetail({ subjectId: syntheticSubjectId(1), role: "rep" })!;
    const index = cases.findIndex((_, i) => syntheticSubjectId(i + 1) === subjectId);
    const { job_no, job_pending, phone, priority_raw } = cases[index]!;
    Object.assign(detail.subject, { subject_id: subjectId, job_no, job_pending, phone });
    detail.priority = { ...detail.priority, raw: priority_raw, uncertain: index === 1 };
    await route.fulfill({ json: { ok: true, data: detail } });
  });
  await signIn(page, "rep");
  await page.goto("/outreach-desk?view=my");
  await expect(page.locator(rows)).toHaveCount(3);
  for (const [i, item] of cases.entries()) {
    const row = page.locator(rows).nth(i);
    await row.press("Enter");
    await expect(page.locator("footer.od-panel-tools")).toContainText(`${i + 1} of 3`);
    for (const scope of [row, page.locator(panel)]) {
      const priority = item.priority_raw === null ? "Priority unknown" : "Priority " + item.priority_raw;
      await expect(scope.locator(".od-priority")).toHaveText(priority + (i === 1 && scope !== row ? " · Unconfirmed" : ""));
      const job = scope.locator('[data-copy="job"]');
      if (item.job_pending) await expect(job).toBeDisabled();
      else await expect(job).toBeEnabled();
      await expect(scope.locator('[data-copy="phone"]')).toHaveCount(item.phone ? 1 : 0);
      await expect(scope).not.toContainText("P5550100");
      await page.evaluate(() => { delete document.documentElement.dataset.copied; });
      if (item.job_pending) await job.evaluate(button => (button as HTMLButtonElement).click());
      expect(await page.locator("html").getAttribute("data-copied")).toBeNull();
      const value = item.phone ?? (!item.job_pending ? item.job_no : null);
      if (value) {
        await scope.locator("[data-copy]:enabled").click();
        await expect(page.locator("html")).toHaveAttribute("data-copied", value);
      }
    }
  }
});

test("short My work keeps incomplete counts, binder warnings and failed refreshes reachable", async ({ page }) => {
  let mode: "partial" | "failed" | "pending" | "missing" = "partial";
  const unavailable = { status: 503, json: { ok: false, code: "UNAVAILABLE", error: "Unavailable" } };
  await page.route(DESK_API + "/rep-days**", async route => {
    if (mode === "failed") return route.fulfill(unavailable);
    const body = await (await route.fetch()).json();
    const rep = reportedGoalDay();
    rep.coverage.state = mode === "partial" ? "partial" : "unknown";
    rep.actual_awaiting_confirmation = 3;
    rep.calls_due_today = { value: null, unknown_reason: "coverage_incomplete" };
    if (mode === "pending") Object.assign(rep, { actual_confirmed: null, progress: null, remaining: null, goal_reached: null, actual_basis: "pending" });
    body.data.reps = [rep];
    await route.fulfill({ json: body });
  });
  await page.route(DESK_API + "/rep-metrics**", async route => {
    if (mode === "failed") return route.fulfill(unavailable);
    const body = await (await route.fetch()).json();
    const amounts = body.data.official_binder;
    amounts.missing_amount_count = 1;
    amounts.missing_book_date_count = 2;
    if (mode === "missing") amounts.today = null;
    await route.fulfill({ json: body });
  });
  await page.setViewportSize({ width: 1024, height: 360 });
  await signIn(page, "rep");
  await page.goto("/outreach-desk?view=my");
  await page.addStyleTag({ content: "nextjs-portal { display:none!important }" });
  const goal = page.getByTestId("goal-card");
  const trigger = page.locator(".od-binder-trigger");
  const binder = page.getByTestId("binder-card");
  await expect(goal).toContainText("Call capture catching up");
  await expect(goal).toContainText("3 unconfirmed");
  await expect(goal.locator(".od-goal__metric-value")).toHaveText(["147", "—", "28"]);
  await expect(trigger).toHaveAccessibleName("Booked binder Today · $501.01 Known subtotal");
  await expect(page.locator(".od-lead__job")).toBeVisible();
  await measure(page, "partial-compact");
  await trigger.click();
  await expect(binder.getByTestId("binder-today")).toHaveText("$501.01");
  await expect(binder.getByTestId("binder-week_to_date")).toHaveText("$2,100.50");
  await expect(binder).toContainText("This week · Known subtotal");
  await expect(binder).toContainText("1 unknown binder amount");
  await expect(binder).toContainText("2 Bookings with unknown booking dates");
  await binder.evaluate(el => el.scrollTop = el.scrollHeight);
  await page.screenshot({ path: path.join(evidence, "booked-binder-partial.png") });
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  const refresh = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  mode = "failed";
  await refresh();
  await expect(page.getByTestId("goal-read-error")).toHaveAttribute("role", "status");
  await expect(trigger).toContainText("Unavailable");
  await trigger.click();
  await expect(page.getByTestId("binder-read-error")).toBeVisible();
  await expect(binder).toContainText("Known subtotal");
  await page.keyboard.press("Escape");
  const lane = page.locator(".od-workspace[data-flow] .od-workspace__lane");
  await expect(lane).toBeVisible();
  await measure(page, "stale-compact");
  const body = page.locator(panel);
  await exercise(page, lane);
  await expect(page.locator(rows).last()).toBeInViewport();
  expect(await top(body)).toBe(0);
  const atEnd = await top(lane);
  await exercise(page, body);
  expect(await top(lane)).toBe(atEnd);
  await measure(page, "stale-compact-end");
  await page.setViewportSize({ width: 1440, height: 960 });
  await expect(page.locator(".od-workspace[data-flow]")).toHaveCount(0);
  mode = "pending";
  await refresh();
  await expect(goal).toContainText("Call capture not reported yet");
  await expect(goal.locator(".od-goal__main strong")).toHaveText("Pending / 100");
  await expect(trigger).toContainText("$501.01");
  await measure(page, "pending-goal");
  mode = "missing";
  await page.reload();
  await expect(trigger).toContainText("Unavailable");
  await trigger.click();
  await expect(binder.getByTestId("binder-today")).toHaveText("Unavailable");
  await expect(binder).not.toContainText("$0.00");
  await page.keyboard.press("Escape");
  mode = "failed";
  await page.reload();
  await expect(page.getByTestId("goal-read-error")).toHaveAttribute("role", "alert");
  await expect(trigger).toContainText("Unavailable");
  await measure(page, "failed-goal");
});

test("a failed retry cannot restore revoked contact actions, goal data or binder amounts", async ({ page }) => {
  let status = 200;
  await page.route(/\/sales-outreach\/(queue|rep-metrics|rep-days)(\?|$)/, route => {
    if (status === 200) return route.continue();
    return route.fulfill({ status, json: { ok: false, code: status === 403 ? "FORBIDDEN" : "INTERNAL", error: "Read failed" } });
  });
  await signIn(page, "rep");
  await page.goto("/outreach-desk?view=my");
  const binder = page.getByTestId("binder-card");
  await expect(page.locator(".od-lead__job")).toBeVisible();
  await expect(binder).toContainText("$501.01");
  const refresh = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  for (status of [403, 500]) {
    await refresh();
    for (const read of ["queue", "goal", "binder"]) {
      const failure = page.getByTestId(read + "-read-error");
      await expect(failure).toContainText(status === 403 ? "Your account can't open" : "Check your connection");
      await expect(failure).toHaveAttribute("role", "alert");
    }
    await expect(page.locator("[data-copy]")).toHaveCount(0);
    await expect(binder).not.toContainText("$501.01");
    await expect(page).not.toHaveURL(/lead=/);
  }
  status = 200;
  await refresh();
  await expect(page.locator(rows).first().getByRole("button", { name: /Copy phone/ })).toBeEnabled();
  await expect(binder).toContainText("$501.01");
});

test("a generic Admin cannot load Desk controls, queue contacts or booked binder", async ({ page }) => {
  await signIn(page, "admin");
  const response = await page.request.get("/outreach-desk?view=my", { maxRedirects: 0 });
  expect([307, 308]).toContain(response.status());
  for (const path of ["queue", "rep-days", "rep-metrics", "outreach/" + syntheticSubjectId(1), "configuration"]) {
    expect((await page.request.get("/api/proxy/api/v1/admin/sales-outreach/" + path)).status(), path).toBe(403);
  }
});

test.describe("Work filter", () => {
  test.use({ hasTouch: true });
  test("keyboard and touch keep the work state, URL and server query aligned in My work and Needs attention", async ({ page }) => {
    mkdirSync(evidence, { recursive: true });
    for (const [role, view, width] of [
      ["rep", "my", 320], ["manager", "my", 1024], ["owner", "team", 390], ["manager", "team", 1440],
    ] as const) {
      await signIn(page, role);
      await page.setViewportSize({ width, height: 740 });
      await page.goto(`/outreach-desk?view=${view}&priority=0&sort=move_date`);
      await page.addStyleTag({ content: "nextjs-portal { display:none!important }" });
      const field = page.getByLabel("Work filter");
      await expect(field).toHaveValue("needs_contact");
      await expect(page.locator(rows).first()).toBeVisible();
      if (view === "my" && width > 920) await expect(page.locator(".od-lead__job")).toBeVisible();
      await field.evaluate(el => el.scrollIntoView({ block: "center" }));
      await field.focus();
      await expect(field).toBeFocused();
      const box = await field.evaluate(el => {
        const wrapper = el.closest("label")!;
        const center = (n: Element) => n.getBoundingClientRect().top + n.getBoundingClientRect().height / 2;
        return {
          delta: Math.abs(center(el) - center(el.nextElementSibling!)), width: el.clientWidth,
          inner: getComputedStyle(el).boxShadow, outer: getComputedStyle(wrapper).boxShadow,
          outline: getComputedStyle(el).outlineStyle, radius: parseFloat(getComputedStyle(wrapper).borderRadius),
          space: parseFloat(getComputedStyle(el).paddingRight) - el.nextElementSibling!.getBoundingClientRect().width,
        };
      });
      expect(box.delta).toBeLessThanOrEqual(1);
      expect(box.inner).toBe("none");
      expect(box.outline).toBe("none");
      expect(box.outer).not.toBe("none");
      expect(box.radius).toBeGreaterThan(0);
      expect(box.space).toBeGreaterThan(0);
      const capture = async (name: string) => page.screenshot({ path: path.join(evidence, `filter-${role}-${view}-${name}.png`) });
      await capture("needs");
      const request = page.waitForRequest(req => req.url().includes("sales-outreach/queue?") && new URL(req.url()).searchParams.get("state") === "all_active");
      await field.press("Space");
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await expect(field).toHaveValue("all_active");
      expect(await field.evaluate(el => el.clientWidth)).toBe(box.width);
      const params = new URL((await request).url()).searchParams;
      for (const query of [params, new URL(page.url()).searchParams]) {
        expect(query.get("priority")).toBe("0");
        expect(query.get("sort")).toBe("move_date");
        expect(query.get("state")).toBe("all_active");
      }
      await capture("all");
      await field.tap();
      const option = field.locator('option[value="needs_contact"]');
      await expect(option).toBeInViewport();
      await capture("picker");
      await option.tap();
      await expect(field).toHaveValue("needs_contact");
      await expect.poll(() => new URL(page.url()).searchParams.has("state")).toBe(false);
      expect(new URL(page.url()).searchParams.get("priority")).toBe("0");
      await page.goBack();
      await expect(field).toHaveValue("all_active");
      await page.context().clearCookies();
    }
  });
});
