import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LandingPagesView } from "../components/setup/lead-sources/landing-pages-view";
import { findOwnerMarkupLeaks } from "../lib/operations-registry/ownerLanguageDeck";

const markup = renderToStaticMarkup(createElement(LandingPagesView));

test("each landing page shows its full address as a link beside the phone number on that page", () => {
  const rows = [...markup.matchAll(/<li[^>]*>(.*?)<\/li>/g)].map(([, row]) => [
    row!.match(/<strong[^>]*>([^<]+)/)?.[1],
    row!.match(/href="([^"]+)"/)?.[1],
    row!.match(/<a[^>]*>([^<]+)/)?.[1],
    row!.match(/\(\d{3}\) \d{3}-\d{4}/)?.[0],
  ]);
  assert.deepEqual(rows, [
    ["Main landing page", "https://vantagemoves.com/", "https://vantagemoves.com/", "(888) 477-9232"],
    ["Top 10", "https://vantagemoves.com/top10", "https://vantagemoves.com/top10", "(888) 724-0625"],
    ["TBM", "https://vantagemoves.com/tbm", "https://vantagemoves.com/tbm", "(888) 316-4387"],
    ["TBM Prime", "https://vantagemoves.com/tbm-primes", "https://vantagemoves.com/tbm-primes", "(888) 308-3612"],
  ]);
});

test("the landing pages list is read-only and says inbound numbers are separate", () => {
  assert.doesNotMatch(markup, /<(input|button|select|textarea)/);
  assert.match(markup, /cannot be changed here/);
  assert.match(markup, /Inbound numbers is a separate setting/);
  assert.deepEqual(findOwnerMarkupLeaks(markup), []);
  assert.equal(markup.includes("—"), false);
});
