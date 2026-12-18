import assert from "node:assert/strict";
import test from "node:test";
import { competitorMark } from "@/components/studio/competitor-mark";

test("competitor marks accept known names and exact official domains only", () => {
  assert.equal(competitorMark(" Safe  Ship Moving Services "), "safe-ship");
  assert.equal(competitorMark("Allied Van Lines"), "allied");
  assert.equal(competitorMark("https://www.mayflower.com/quote"), "mayflower");
  assert.equal(competitorMark("safeshipmoving.com"), "safe-ship");
  for (const name of ["Allied Local Movers", "mayflower.com.evil.test", "other.test/allied.com", "evil@allied.com", "fakeallied.com", ""]) {
    assert.equal(competitorMark(name), undefined);
  }
});
