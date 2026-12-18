import assert from "node:assert/strict";
import test from "node:test";
import { isMoneyEndpointMissing, MoneyRequestError, moneySpendUrl, MONEY_SPEND_PATH } from "../lib/api/money";
import { canProxyVantagePath } from "../server/auth/authorization";
import { legacyOwnerTodayRedirect, parseTodayTab, TODAY_TABS, todayTabHref, todayTabsFor } from "../components/today/today-url";

test("Today tabs: Owner Pulse · Finance · Systems · Websites; Manager Operations only; Admin none; old Money is Finance", () => {
  assert.deepEqual(todayTabsFor("owner").map((tab) => tab.value), ["pulse", "finance", "systems", "websites"]);
  assert.deepEqual(TODAY_TABS.map((tab) => tab.label), ["Pulse", "Finance", "Systems", "Websites"]);
  assert.deepEqual(todayTabsFor("manager").map((tab) => tab.value), ["operations"]);
  assert.deepEqual(todayTabsFor("admin"), []);
  const owner: Array<[string | null, string]> = [[null, "pulse"], ["x", "pulse"], ["finance", "finance"], ["money", "finance"], ["systems", "systems"], ["websites", "websites"], ["operations", "pulse"], ["team", "pulse"]];
  for (const [value, tab] of owner) assert.equal(parseTodayTab(value, "owner"), tab, String(value));
  for (const value of [null, "pulse", "finance", "money", "operations"]) assert.equal(parseTodayTab(value, "manager"), "operations");
  assert.equal(todayTabHref("pulse"), "/");
  assert.equal(todayTabHref("finance"), "/?tab=finance");
});

test("an Owner's old Today links go to their new home; a Manager's never move", () => {
  const rows: Array<[string, string | null]> = [
    ["tab=money", "/?tab=finance"],
    ["tab=team", "/#sales-reps"],
    ["tab=operations", "/"],
    ["tab=operations&lane=lead", "/leads"],
    ["tab=operations&lane=booking", "/bookings"],
    ["tab=operations&lane=cancellation", "/bookings/cancellations"],
    ["tab=operations&lane=granot", "/intakes"],
    ["tab=operations&lane=sheet_sync", "/bookings/sheet-queue"],
    ["tab=pulse", null],
    ["tab=finance", null],
  ];
  for (const [query, target] of rows) assert.equal(legacyOwnerTodayRedirect(new URLSearchParams(query), "owner"), target, query);
  assert.equal(legacyOwnerTodayRedirect(new URLSearchParams("tab=operations&lane=lead"), "manager"), null);
});

test("the Owner Today summary is proxied for the Owner only (Manager, Admin and Rep are refused)", () => {
  const path = "/api/v1/admin/today/summary";
  assert.equal(canProxyVantagePath({ role: "owner", method: "GET", path }), true);
  for (const role of ["admin", "manager", "rep"] as const) assert.equal(canProxyVantagePath({ role, method: "GET", path }), false, role);
});

test("Money client: path, url and the missing-endpoint check", () => {
  assert.equal(MONEY_SPEND_PATH, "api/v1/admin/money/spend");
  assert.equal(moneySpendUrl("this_week"), "/api/proxy/api/v1/admin/money/spend?range=this_week");
  assert.equal(isMoneyEndpointMissing(new MoneyRequestError("Request failed (404).", 404)), true);
  assert.equal(isMoneyEndpointMissing(new MoneyRequestError("boom", 500)), false);
  assert.equal(isMoneyEndpointMissing(new Error("Request failed (404 Not Found).")), true);
  assert.equal(isMoneyEndpointMissing(new Error("Request failed (500).")), false);
  assert.equal(isMoneyEndpointMissing(null), false);
});
