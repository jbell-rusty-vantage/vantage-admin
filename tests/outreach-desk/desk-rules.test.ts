import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DeskRules } from "../../components/outreach-desk/views/desk-rules";
import { syntheticCapabilities, syntheticConfigurationValue } from "./fixtures/synthetic";

test("rules reflect changed priorities and callback windows only in the authorized configuration", () => {
  const cadence = syntheticConfigurationValue().cadence;
  cadence.callback_window_minutes = 27;
  cadence.priority_map!.codes = [{ code: "17", workflow: "daily", closure_reason: null }];
  const summary = syntheticCapabilities("manager").cadence_summary;
  const owner = renderToStaticMarkup(createElement(DeskRules, { cadence, summary }));
  assert.match(owner, /Priority 17.*One call each working day/);
  assert.match(owner, /27 minutes/);
  assert.doesNotMatch(owner, /Priority 3|15 minutes/);
  const manager = renderToStaticMarkup(createElement(DeskRules, { summary }));
  assert.match(manager, /New lead schedule/);
  assert.doesNotMatch(manager, /Priority 17|27 minutes|15 minutes/);
  for (const html of [owner, manager]) {
    assert.match(html, /Calls already credited today/);
    assert.match(html, /Texts continue/);
  }
});
