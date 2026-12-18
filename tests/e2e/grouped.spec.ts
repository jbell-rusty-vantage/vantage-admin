import { test, expect, type Page } from "@playwright/test";
import { signIn } from "./helpers";

const stamp = "2026-05-12T19:12:00.000Z";
const range = { start: "2026-05-12", end_exclusive: "2026-05-13", since: "2026-05-12T04:00:00Z", cutoff: stamp, partial: true };
const totals = {
  leads: 72,
  bookings: 6,
  cancellations: 1,
  net: 5,
  binder: 5400,
  deposits: 2300,
  refunds: 0,
  converted: 4,
  eligible: 69,
  unpriced: 1,
  spend: 875,
  badCalls: 0,
  conversion: 5.8,
};
const hourly = (counts:number[]) => counts.map((leads,hour)=>{
  const bookings=Number(hour>=9 && hour<=14), cancellations=Number(hour===10);
  return { day:String(hour).padStart(2,"0")+":00",leads,bookings,cancellations,net:bookings-cancellations };
});
const summary = {
  range,
  totals,
  coverage: "full",
  series: hourly([1,0,1,0,1,2,1,4,6,7,8,10,9,11,8,3]),
  texts: { sent: 17, skipped: 1, failed: 0, deferred: 0 },
  reps: [{ id: "agent1", name: "Sample Agent", bookings: 6, binder: 5400 }],
  sources: [{ id: "co1", slug: "sample", name: "Sample Co", ...totals }],
};
const current = {
  current: summary,
  prior: { ...summary, range:{...range,start:"2026-05-11",end_exclusive:"2026-05-12",cutoff:"2026-05-11T19:12:00.000Z"},
    series: hourly([0,1,0,2,0,1,2,5,4,8,10,7,8,7,8,2]), totals: { ...totals, leads: 65 } },
  observed: stamp,
  unit: "day",
  previous: "2026-05-11",
  next: null,
};
async function fixtures(page: Page) {
  const answer = async (path: string, data: unknown) =>
    page.route("**/api/proxy/api/v1/admin/" + path, (route) => route.fulfill({ json: { ok: true, data } }));
  await page.route("**/admin/insights/window**", (route) => {
    const unit = new URL(route.request().url()).searchParams.get("unit");
    return route.fulfill({ json: { ok: true, data: { ...current, unit, revision: "c".repeat(64) } } });
  });
  await answer("source-granularities**", []);
  await answer("source-companies**", []);
  await answer("insights/websites**", {
    range,
    rows: [{ site: "example.test", visits: 210, pageviews: 324, forms: 12, speed_url: "https://vercel.com/" }],
  });
  await answer("operations-registry/overview", {
    generated_at: stamp,
    counts: {
      agents_active: 4,
      source_companies_active: 6,
      source_granularities_active: 10,
      merchants_active: 2,
      ringcentral_routes_active: 4,
    },
  });
  await answer("booking-lead-reconciliations/pending-count", { total: 2, items: [] });
  await answer("operations-registry/lead-sources", { items: [] });
  await answer("operations-registry/identities", {
    items: [
      { id: "agent1", kind: "agent", name: "Sample Agent", ref: null },
      { id: "co1", kind: "source_company", slug: "sample", name: "Sample Company", ref: null },
    ],
  });
  await answer("granot-crm-sources**", []);
  await answer("agents**", []);
  await answer("extension-users**", []);
  await answer("ringcentral/inbound-routes**", []);
  await page.route("**/api/mongo-health/**", (route) => route.fulfill({ status: 503, json: { ok: false } }));
}

test("workspace overviews fit supported widths and preserve keyboard focus", async ({ page }) => {
  test.setTimeout(240000);
  await signIn(page, "owner");
  await fixtures(page);
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  for (const route of ["systems", "setup", "insights", "systems?tab=sheets", "bookings"]) {
    await page.goto("/" + route);
    await expect(page.locator("#dashboard-main")).toBeVisible();
    await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
    await expect(
      page
        .getByText(
          (
            {
              systems: "Service checks",
              setup: "Matching and access",
              insights: "Net bookings",
              "systems?tab=sheets": "Workbook tabs",
              bookings: "All bookings",
            } as Record<string, string>
          )[route],
          { exact: false },
        )
        .first(),
    ).toBeVisible();
    if (route === "bookings")
      await expect(page.locator("#dashboard-main").getByText(/^(Reconciliation|Sheet queue)$/)).toHaveCount(0);
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 920 });
      const main = page.locator("#dashboard-main");
      await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light" });
      await page.waitForTimeout(200);
      const extra = await main.evaluate((el) => el.scrollWidth - el.clientWidth);
      if (extra > 1) problems.push(route + " " + width + " overflow " + extra);
      if (process.env.E2E_WORKSPACE_EVIDENCE && [1440, 390, 320].includes(width))
        await page.screenshot({
          path: process.env.E2E_WORKSPACE_EVIDENCE + "/" + route.replace("?tab=", "-") + "-" + width + ".png",
        });
    }
    const control = page.locator("#dashboard-main a,#dashboard-main button").first();
    await control.focus();
    await expect(control).toBeFocused();
    await page.keyboard.press("Tab");
  }
  expect(problems).toEqual([]);
});

test("Owner checks fields once and navigates from queue to linked record", async ({ page }) => {
  await signIn(page, "owner");
  await fixtures(page);
  let reads = 0;
  await page.route("**/admin/sheet-sync/verify", (route) => {
    reads++;
    const targets = [
      ["CancelledLead", "mock-cancel-1", "Cancelled Deals", 4],
      ["BookedLead", "mock-booking-2", "Booked Deals", 23],
      ["FormLead", "mock-form-5", "Forms", 221],
    ].map(([model, id, tab, row]) => ({
      model,
      id,
      tab,
      rows: [row],
      workbook: model === "FormLead" ? "Master Leads" : "Master Booked",
      status: "Verified",
      fields: [],
    }));
    return route.fulfill({
      json: {
        ok: true,
        data: {
          checked_at: stamp,
          items: [{ entity_model: "CancelledLead", id: "mock-cancel-1", outcome: "Verified", targets }],
        },
      },
    });
  });
  await page.goto("/systems?tab=sheets");
  const job = page.getByTestId("sheet-queue-row").filter({ hasText: "CancelledLead" });
  await expect(job).toBeVisible();
  expect(reads).toBe(0);
  await job.getByRole("button", { name: "Verify fields" }).click();
  await expect(job).toContainText("Row 221");
  await job.locator("a").first().click();
  await expect(page.locator("#dashboard-main")).toContainText("Row 4");
  await page.locator("#dashboard-main a[href*='mock-booking-2']").first().click();
  await expect(page.locator(".field-proof").first()).toContainText("Row 23");
  await expect(page.locator(".field-proof").first()).toContainText("Row 4");
  expect(reads).toBe(1);
});

for (const role of ["admin", "manager", "rep"] as const)
  test(role + " direct access stays scoped", async ({ page }) => {
    await signIn(page, role);
    await page.goto("/systems");
    await expect(page).not.toHaveURL(/\/systems(\?|$)/);
    const check = await page.request.post("/api/proxy/api/v1/admin/sheet-sync/verify", {
      data: { ids: ["a".repeat(24)], entity_model: "FormLead" },
    });
    expect(check.status()).toBe(403);
    if (role === "admin") {
      await page.goto("/bookings/sheet-queue");
      await expect(page.getByTestId("sheet-queue-page")).toBeVisible();
      await expect(page.getByText("Verify fields")).toHaveCount(0);
    }
  });

test("RingCentral finding opens the exact number and a successful fixture check clears it", async ({ page }) => {
  await signIn(page, "owner");
  await fixtures(page);
  const number = {
    id: "route1",
    phone_number: "+12025550113",
    provider: "ringcentral",
    active: true,
    display_label: "Sample route",
    observed_target_names: [],
    validation_status: "invalid",
    current_assignment: {
      id: "assignment1",
      active: true,
      lead_source_name: "Sample Company",
      feed_display_name: "Inbound",
      source_granularity_id: "feed1",
      source_company_id: "co1",
      effective_from: "2026-01-01",
    },
  };
  await page.route("**/admin/source-companies**", (route) => route.fulfill({ json: { ok: true, data: [] } }));
  await page.route("**/admin/source-granularities**", (route) => route.fulfill({ json: { ok: true, data: [] } }));
  await page.route("**/admin/ringcentral/inbound-routes**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/validate")) number.validation_status = "valid";
    return route.fulfill({ json: { ok: true, data: url.pathname.endsWith("inbound-routes") ? [number] : number } });
  });
  await page.goto("/systems");
  await page.getByRole("link", { name: /RingCentral verification/ }).click();
  await expect(page).toHaveURL(/number=route1/);
  await page.getByRole("button", { name: "Check against RingCentral" }).click();
  await expect(page.getByText(/Validation succeeded/)).toBeVisible();
  await page.getByRole("link", { name: "Return to Systems" }).click();
  await expect(page.getByText("No outstanding feed or number issues.")).toBeVisible();
});

test("reports use the selected period and both website tabs show the same metrics", async ({ page }) => {
  await signIn(page, "owner");
  await fixtures(page);
  await page.route("**/admin/insights/reports", (route) => {
    expect(route.request().postDataJSON().unit).toBe("week");
    return route.fulfill({ json: { ok: true, data: { report_id: "c".repeat(64) } } });
  });
  await page.route("**/api/insights/reports/**", (route) => route.fulfill({ body: "Fixture PDF response" }));
  await page.goto("/insights");
  await page.getByRole("link", { name: "Week", exact: true }).click();
  await expect(page).toHaveURL(/unit=week/);
  await page.getByRole("button", { name: "Create report" }).click();
  await expect(page.getByRole("link", { name: "Download PDF" })).toHaveAttribute("href", /download=1/);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  for (const tab of ["sales", "reps", "texts", "sources", "websites"]) {
    await page.goto("/insights?tab=" + tab);
    await expect(page.locator(".ws-scroll tbody").first()).toBeVisible();
  }
  const metrics = await page.locator(".ws-scroll tbody").first().innerText();
  expect(metrics).toContain("210");
  await page.goto("/systems?tab=websites");
  await expect(page.locator(".ws-scroll tbody").first()).toHaveText(/example.test/);
  expect(await page.locator(".ws-scroll tbody").first().innerText()).toBe(metrics);
});

test("image edits preserve drafts on failure, cancel without saving, replace and clear", async ({ page }) => {
  await signIn(page, "owner");
  await fixtures(page);
  let ref: string | null = null,
    jpeg: string | null = null,
    writes = 0;
  await page.route("**/admin/operations-registry/identities**", (route) => {
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON();
      writes++;
      if (writes === 1) return route.fulfill({ status: 409, json: { ok: false, error: "Revision conflict" } });
      expect(body.previous).toBe(ref);
      jpeg = body.jpeg;
      ref = jpeg ? "image" + writes : null;
      return route.fulfill({ json: { ok: true, data: { ref } } });
    }
    return route.fulfill({
      json: {
        ok: true,
        data: route.request().url().includes("?")
          ? { jpeg }
          : { items: [{ id: "co1", name: "Sample Company", kind: "source_company", ref }] },
      },
    });
  });
  await page.goto("/setup/lead-sources");
  const choose = page.getByLabel("Choose image");
  await choose.setInputFiles("public/services/sheets.png");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(writes).toBe(0);
  await choose.setInputFiles("public/services/sheets.png");
  const save = page.getByRole("button", { name: "Save change" });
  await save.click();
  await expect(page.getByText(/Your change is still here/)).toBeVisible();
  await save.click();
  await expect(page.getByText("Appearance saved.")).toBeVisible();
  await choose.setInputFiles("public/services/extension.png");
  await save.click();
  await expect(page.getByText("Appearance saved.")).toBeVisible();
  await page.getByRole("button", { name: "Use initials" }).click();
  await save.click();
  await expect(page.getByText("Appearance saved.")).toBeVisible();
  expect(writes).toBe(4);
  expect(ref).toBeNull();
});

test("all 56 prices are editable, preview is cancellable and a live revision prices a test move", async ({ page }) => {
  await signIn(page, "owner");
  await fixtures(page);
  const { emptyConfiguration } = await import("../../lib/transportation-pricing");
  const configuration = emptyConfiguration();
  for (const row of Object.values(configuration.base_rates)) for (const key of Object.keys(row)) row[key] = "2.5000";
  const rev = "a".repeat(24);
  let publishes = 0;
  await page.route("**/api/operations-pricing/**", (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (path.endsWith("/publish")) publishes++;
    const data = path.endsWith("/configuration")
      ? {
          control: { active_revision_id: rev, calculation_enabled: true, activation_version: 2 },
          revision: { _id: rev, configuration, created_at: stamp, change_note: "Fixture" },
        }
      : path.endsWith("/calculate")
        ? {
            transportation_price: "1250",
            billable_cf: "500",
            base_rate_per_cf: "2.5000",
            surcharge_rate_per_cf: "0",
            revision_id: rev,
          }
        : path.endsWith("/preview")
          ? { activation_version: 2, warnings: [], findings: [] }
          : { _id: rev, draft_version: 1, items: [] };
    return route.fulfill({ json: { ok: true, data } });
  });
  await page.goto("/setup/transportation-pricing");
  await page.getByRole("button", { name: "Edit base rates" }).click();
  const cells = page.locator(".tp-table-scroll input");
  await expect(cells).toHaveCount(56);
  await cells.first().fill("3.25");
  await page.getByRole("button", { name: "Save base rates" }).click();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await expect(cells.first()).toHaveValue("3.25");
  expect(publishes).toBe(0);
  await page.getByText("Test a move with live rates").click();
  for (const [key, value] of Object.entries({ volume_cf: "500", mileage: "90", pickup_zip: "33101", delivery_zip: "33102" }))
    await page.locator("input[name=" + key + "]").fill(value);
  for (const name of ["pickup_state", "delivery_state"]) await page.locator("select[name=" + name + "]").selectOption("FL");
  await page.getByRole("button", { name: "Calculate test move" }).click();
  await expect(page.locator("output")).toContainText("$1,250.00");
});

test("retired public and Owner links remain safe, and mobile cancellation selection checks only on request",async({page})=>{
  await page.goto("/employee-booking");
  await expect(page.getByText(/submissions are closed/)).toBeVisible();
  await expect(page.locator("form")).toHaveCount(0);
  await signIn(page,"owner");
  await fixtures(page);
  await page.goto("/bookings/reconciliation?case=legacy");
  await expect(page.getByText(/workbench is closed/)).toBeVisible();
  await page.goto("/manual?tab=attach");
  await expect(page.getByText("Connect Booking to Lead").first()).toBeVisible();
  await page.goto("/bookings/sheet-queue?view=failed");
  await expect(page).toHaveURL(/systems\?tab=sheets&view=failed/);
  await page.setViewportSize({width:320,height:844});
  let calls=0;
  await page.route("**/admin/sheet-sync/verify",route=>{
    calls++;
    const body=route.request().postDataJSON();
    expect(body).toEqual({ids:["mock-cancel-1"],entity_model:"CancelledLead"});
    return route.fulfill({json:{ok:true,data:{checked_at:stamp,items:[{id:"mock-cancel-1",entity_model:"CancelledLead",outcome:"Issues",
      targets:[{id:"mock-cancel-1",model:"CancelledLead",workbook:"Master Booked",tab:"Cancelled Deals",status:"Mismatch",fields:["Refund Amount"],rows:[4]}]}]}}});
  });
  await page.goto("/bookings/cancellations");
  await expect(page.getByText(/No saved write status/).first()).toBeVisible();
  await page.getByRole("button",{name:"Verify in Master Sheet"}).click();
  await page.getByRole("button",{name:"Select all on this page"}).click();
  expect(calls).toBe(0);
  await page.getByTestId("cancellations-select-bar").getByRole("button",{name:"Verify in Master Sheet"}).click();
  await expect(page.locator(".field-proof")).toContainText("Refund Amount");
  expect(calls).toBe(1);
  await page.keyboard.press("Escape");
  await page.getByText("Cards",{exact:true}).click();
  await expect(page.getByTestId("cancellation-card")).toContainText("Mismatch");
  await expect(page.getByTestId("cancellation-card")).not.toContainText("No saved write status");
  expect(calls).toBe(1);
});
